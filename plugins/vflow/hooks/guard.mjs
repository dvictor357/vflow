#!/usr/bin/env node
// Engineering SOP v2: Claude Code PreToolUse guard. Node >= 18, no dependencies.
// Contract (Claude Code hooks docs): JSON on stdin; print hookSpecificOutput JSON and exit 0 to deny/ask.
// Config precedence per setting: plugin default < user < project < $VFLOW_CONFIG.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RELEASE, RELEASE_PROMPT, NETWORK } from '../command-policy.mjs';
import { readRegular } from '../read-regular.mjs';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isBoolean = (value) => typeof value === 'boolean';
const guardConfig = {
  enforce: {
    claude_guard_hook: ['a boolean', isBoolean],
    secret_guard: ['a boolean', isBoolean],
    network_ask: ['a boolean', isBoolean],
  },
  options: {
    extra_release_commands: ['an array of strings', (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string')],
    release_decision_claude: ['"ask" or "deny"', (value) => value === 'ask' || value === 'deny'],
    guard_fail_mode: ['"open" or "closed"', (value) => value === 'open' || value === 'closed'],
  },
};

function applyConfigLayer(cfg, file, layerName) {
  let layer;
  try {
    const saved = readRegular(file);
    if (!saved) return;
    layer = JSON.parse(saved.bytes.toString('utf8'));
  } catch { return; }
  const warn = (key, expected) => console.error(`vflow guard warning: ignoring ${layerName} ${key}; expected ${expected}.`);
  if (!isObject(layer)) return warn('config', 'a JSON object');
  for (const [group, rules] of Object.entries(guardConfig)) {
    if (!Object.hasOwn(layer, group)) continue;
    if (!isObject(layer[group])) {
      warn(group, 'a JSON object');
      continue;
    }
    for (const [key, [expected, valid]] of Object.entries(rules)) {
      if (!Object.hasOwn(layer[group], key)) continue;
      const value = layer[group][key];
      if (valid(value)) cfg[group][key] = value;
      else warn(`${group}.${key}`, expected);
    }
  }
}

export function loadConfig(cwd, env = process.env, home = os.homedir()) {
  const root = env.CLAUDE_PLUGIN_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cfg = { enforce: {}, options: {} };
  applyConfigLayer(cfg, path.join(root, 'vflow.config.json'), 'plugin');
  applyConfigLayer(cfg, path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'vflow', 'config.json'), 'user');
  applyConfigLayer(cfg, path.join(cwd || '.', 'vflow.config.json'), 'project');
  if (env.VFLOW_CONFIG) applyConfigLayer(cfg, env.VFLOW_CONFIG, 'VFLOW_CONFIG');
  return cfg;
}

const SECRET_PATH = /(^|\/)(\.env(\.[\w.-]+)?|\.dev\.vars|id_rsa[\w.-]*|id_ed25519[\w.-]*|auth\.json|credentials[\w.-]*|\.npmrc|[\w.-]+\.(pem|key))$|(^|\/)\.ssh\/|(^|\/)\.aws\//;
const SECRET_OK = /\.(example|sample|template)$/;
const READERS = new Set('cat less more head tail bat grep rg ag sed awk cp mv scp base64 xxd strings open source .'.split(' '));
const WRAPPERS = new Set(['sudo', 'env', 'command', 'time']);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z_0-9]*=/;
const GIT_VALUE_OPTIONS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env']);
const GIT_FLAGS = new Set(['--bare', '--no-pager', '--paginate', '-p', '-P', '--no-optional-locks', '--no-replace-objects', '--literal-pathspecs']);

function unwrap(words) {
  let i = 0;
  while (i < words.length && (ASSIGNMENT.test(words[i]) || WRAPPERS.has(path.posix.basename(words[i])))) i++;
  words = words.slice(i);
  if (!words.length) return words;
  words[0] = path.posix.basename(words[0]);
  if (words[0] === 'git') {
    let subcommand = 1;
    while (subcommand < words.length) {
      const option = words[subcommand];
      if (GIT_VALUE_OPTIONS.has(option)) subcommand += 2;
      else if (GIT_FLAGS.has(option) || GIT_VALUE_OPTIONS.has(option.split('=')[0]) || /^-[cC]./.test(option)) subcommand++;
      else break;
    }
    words.splice(1, subcommand - 1);
  }
  return words;
}

// undefined: program comes from stdin (or is not statically known).
// null: program comes from a named file.
function shellProgram(args) {
  let command = false, stdin = false, i = 1;
  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--' || arg === '-') { i++; break; }
    if (arg === '--rcfile' || arg === '--init-file' || arg === '-o' || arg === '+o' || arg === '-O' || arg === '+O') {
      i++;
    } else if (/^--(?:login|noprofile|norc|posix|restricted|verbose|debugger|noediting)$/.test(arg)) {
      continue;
    } else if (/^[-+][a-z]+$/i.test(arg) && !/[oO]/.test(arg)) {
      if (arg.startsWith('-') && arg.includes('c')) command = true;
      if (arg.includes('s')) stdin = arg.startsWith('-');
    } else if (/^[-+]/.test(arg)) {
      return;
    } else break;
  }
  const operand = args[i];
  if (command && operand !== undefined) return operand;
  if (!stdin && operand && !/[\0$*?[\]<>]/.test(operand)
      && !/^(?:\/dev\/(?:stdin|fd\/0)|\/proc\/(?:self|thread-self)\/fd\/0)$/.test(operand)) return null;
}

// Inspect literal shell words without executing input or expanding its variables.
export function segments(command) {
  const out = [], bodies = [];

  function scanExpansions(body) {
    for (let i = 0; i < body.length; i++) {
      const ch = body[i], next = body[i + 1];
      if (ch === '\\' && next && "\\$`\n".includes(next)) i++;
      else if (ch === '$' && next === '(') i = scan(body, i + 2, ')');
      else if (ch === '`') i = scan(body, i + 1, '`');
    }
  }

  function consumeHeredocs(input, newline, pending) {
    let end = newline;
    const found = [];
    for (const doc of pending) {
      const { text, quoted, stripTabs } = doc;
      const start = end + 1;
      let line = start;
      for (;;) {
        if (line > input.length) return newline;
        end = input.indexOf('\n', line);
        if (end < 0) end = input.length;
        let value = input.slice(line, end);
        while (!quoted && end < input.length && /(?:^|[^\\])(?:\\\\)*\\$/.test(value)) {
          const continuation = end + 1;
          end = input.indexOf('\n', continuation);
          if (end < 0) end = input.length;
          value = value.slice(0, -1) + input.slice(continuation, end);
        }
        if ((stripTabs ? value.replace(/^\t+/, '') : value) === text) break;
        line = end + 1;
      }
      found.push({ doc, body: input.slice(start, line) });
    }
    bodies.push(...found);
    return end;
  }

  function scan(input, start = 0, end = '', enclosingHeredocs, arithmetic = false) {
    let words = [], word = '', started = false, quote = '';
    let commandDocs = [], pipedDocs = [];
    const heredocs = [];
    const delimiter = /(?:[^ \t\n;&|()<>'"\\]+|'[^']*'|"(?:[^"\\]|\\[\s\S])*"|\\[\s\S])+/y;
    function flushWord() {
      if (started) words.push(word);
      word = '';
      started = false;
    }
    function flushCommand(pipe = false) {
      flushWord();
      const args = unwrap(words);
      words = [];
      if (!args.length) return;
      const docs = commandDocs, incoming = pipedDocs;
      commandDocs = [];
      pipedDocs = pipe && args[0] === 'cat' ? docs.filter((doc) => doc.fd === 0) : [];
      if (['sh', 'bash', 'zsh'].includes(args[0])) {
        const program = shellProgram(args);
        if (typeof program === 'string') {
          scan(program);
          return;
        }
        if (program === undefined) {
          for (const doc of docs) if (doc.fd === 0) doc.shell = true;
          for (const doc of incoming) doc.shell = true;
        }
      }
      out.push(args);
    }

    for (let i = start; i < input.length; i++) {
      const ch = input[i], next = input[i + 1];
      if (ch === quote) {
        quote = '';
      } else if (ch === '\\' && next !== undefined && quote !== "'" && (!quote || /[$`"\\\n]/.test(next))) {
        i++;
        if (next !== '\n') { word += next; started = true; }
      } else if (quote !== "'" && ((ch === '$' && next === '(') || (ch === '`' && (quote || end !== '`')))) {
        const math = ch === '$' && input[i + 2] === '(';
        i = scan(input, i + (math ? 3 : ch === '$' ? 2 : 1), ch === '$' ? ')' : '`', heredocs, math);
        if (math && input[i + 1] === ')') i++;
        word += '\0';
        started = true;
      } else if (quote) {
        word += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        started = true;
      } else if (ch === end) {
        flushCommand();
        enclosingHeredocs?.push(...heredocs);
        return i;
      } else if (ch === '(') {
        flushCommand();
        const math = next === '(';
        i = scan(input, i + (math ? 2 : 1), ')', heredocs, arithmetic || math);
        if (math && input[i + 1] === ')') i++;
      } else if (!arithmetic && ch === '<' && next === '<' && input[i - 1] !== '<' && input[i + 2] !== '<') {
        const stripTabs = input[i + 2] === '-';
        let j = i + (stripTabs ? 3 : 2);
        while (input[j] === ' ' || input[j] === '\t') j++;
        delimiter.lastIndex = j;
        const token = input[j] !== '#' && delimiter.exec(input)?.[0];
        if (!token) {
          word += ch;
          started = true;
          continue;
        }
        // An unquoted descriptor adjacent to << is redirection syntax, not argv.
        const wordStart = i - word.length;
        let fd = 0;
        if (started && /^\d+$/.test(word) && input.startsWith(word, wordStart)
            && (wordStart === 0 || /[ \t\n;&|()]/.test(input[wordStart - 1]))) {
          fd = Number(word);
          word = '';
          started = false;
        }
        flushWord();
        let quoted = false;
        const text = token.replace(/'([^']*)'|"((?:[^"\\]|\\[\s\S])*)"|\\([\s\S])/g,
          (_, single, double, escaped) => {
            if (escaped === '\n') return '';
            quoted = true;
            return single ?? double?.replace(/\\([$"`\\\n])/g, (_, next) => next === '\n' ? '' : next) ?? escaped;
          });
        const doc = { text, quoted, stripTabs, fd };
        heredocs.push(doc);
        commandDocs.push(doc);
        i = delimiter.lastIndex - 1;
      } else if (ch === '#' && !started) {
        i = input.indexOf('\n', i);
        flushCommand();
        if (i === -1) return input.length;
        i = consumeHeredocs(input, i, heredocs.splice(0));
      } else if (ch === '\n') {
        flushCommand();
        i = consumeHeredocs(input, i, heredocs.splice(0));
      } else if (';&|)'.includes(ch)) {
        flushCommand(ch === '|' && next !== '|' && input[i - 1] !== '|');
      } else if (ch === ' ' || ch === '\t') {
        flushWord();
      } else {
        word += ch;
        started = true;
      }
    }
    flushCommand();
    return input.length;
  }

  scan(command);
  for (const { doc, body } of bodies) {
    if (doc.shell) scan(doc.stripTabs ? body.replace(/^\t+/gm, '') : body);
    if (!doc.quoted) scanExpansions(body.replace(/(\\*)\\\n/g, (match, preceding) =>
      preceding.length % 2 === 0 ? preceding : match));
  }
  return out;
}

const matches = (words, prefixes) => prefixes.some((prefix) =>
  prefix.trim().split(/\s+/).every((token, index) => words[index] === token));
const secretTouch = (p) => SECRET_PATH.test(p) && !SECRET_OK.test(p);

export function decide(input, cfg) {
  const enf = cfg.enforce || {}, opt = cfg.options || {};
  if (enf.claude_guard_hook === false) return null;
  const tool = input.tool_name, ti = input.tool_input || {};
  if (tool === 'Bash') {
    let approval = null;
    for (const seg of segments(String(ti.command || ''))) {
      if (enf.secret_guard !== false && READERS.has(seg[0]) && seg.slice(1).some(secretTouch))
        return { d: 'deny', why: 'SOP rule 7: this command touches a secrets file. Do not read, print, copy or log secrets.' };
      if (matches(seg, [...RELEASE, ...RELEASE_PROMPT, ...(opt.extra_release_commands || [])])) {
        const why = 'SOP rule 6: this release command needs the Owner’s explicit approval.';
        if (opt.release_decision_claude === 'deny') return { d: 'deny', why };
        approval = { d: 'ask', why };
      } else if (!approval && enf.network_ask !== false && matches(seg, NETWORK)) {
        approval = { d: 'ask', why: 'SOP rule 7: this command downloads from the network. Ask the Owner first.' };
      }
    }
    return approval;
  }
  if (enf.secret_guard !== false) {
    const p = ti.file_path || ti.path || ti.pattern || '';
    if (p && secretTouch(String(p))) return { d: 'deny', why: 'SOP rule 7: secrets files are off limits.' };
  }
  return null;
}

function main() {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c)).on('end', () => {
    try {
      const input = JSON.parse(raw || '{}');
      const cfg = loadConfig(input.cwd);
      const r = decide(input, cfg);
      if (r) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: r.d, permissionDecisionReason: r.why } }));
      process.exit(0);
    } catch {
      const closed = (loadConfig('.').options || {}).guard_fail_mode === 'closed';
      process.stderr.write('vflow guard error: invalid hook input or configuration.\n');
      process.exit(closed ? 2 : 0);
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
