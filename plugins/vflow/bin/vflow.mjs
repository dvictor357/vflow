#!/usr/bin/env node
// Engineering SOP v2 installer/reconciler. Node >= 18, no dependencies.
// Default is DRY RUN: nothing is written unless --apply is given. Never reads credential or model files.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RELEASE, RELEASE_PROMPT, NETWORK } from '../command-policy.mjs';
import { readRegular } from '../read-regular.mjs';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = process.env.VFLOW_HOME || os.homedir();
const STATE_DIR = process.env.VFLOW_STATE_DIR || path.join(HOME, '.local', 'state', 'vflow');
const STATE_FILE = path.join(STATE_DIR, 'state.json');
const USER_CFG = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'vflow', 'config.json');
const VERSION = '2.0.0';

const args = process.argv.slice(2);
const cmd = args[0] && args[0] !== '-h' && !args[0].startsWith('--') ? args.shift() : 'status';
const valueOptions = new Set(['profile', 'repo', 'blueprint', 'range', 'task', 'tier', 'accept', 'out']);
const options = new Map();
const acceptance = [];
const positional = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i] === '-h' ? '--help' : args[i];
  if (!arg.startsWith('--')) {
    positional.push(arg);
    continue;
  }
  const name = arg.slice(2);
  const value = valueOptions.has(name) ? args[++i] : true;
  if (value === undefined) throw new Error(`${arg} requires a value`);
  if (name === 'accept') acceptance.push(value);
  options.set(name, value);
}
const flag = (n) => options.get(n) === true;
const opt = (n, d) => options.get(n) ?? d;
const APPLY = flag('apply'), FORCE = flag('force');
const rd = (p) => { try { return JSON.parse(readText(p)); } catch { return null; } };
const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const sha = (text) => digest(text).slice(0, 16);
const exists = (p) => fs.existsSync(p);
const readText = (p) => readRegular(p)?.bytes.toString('utf8') ?? null;
const merge = (a, b) => { if (!b) return a; const o = { ...a }; for (const k of Object.keys(b)) o[k] = (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) ? merge(a[k], b[k]) : b[k]; return o; };
const isGitHook = (id) => id.startsWith('git:');
const gitRepoFor = (hook) => path.dirname(path.dirname(path.dirname(hook)));

function gitCheckoutProblem(repo) {
  const gitDir = path.join(repo, '.git');
  if (!fs.lstatSync(gitDir, { throwIfNoEntry: false })?.isDirectory()) {
    return 'checkout unavailable: expected a regular .git directory';
  }
  const hooks = fs.lstatSync(path.join(gitDir, 'hooks'), { throwIfNoEntry: false });
  if (hooks && !hooks.isDirectory()) return 'expected a regular .git directory and a local hooks directory';
}

function gitHooksProblem(repo) {
  const why = gitCheckoutProblem(repo);
  if (why) return why;
  try {
    execFileSync('git', ['-C', repo, `--git-dir=${path.join(repo, '.git')}`, 'config', '--includes', '--get', 'core.hooksPath'], { stdio: 'pipe' });
    return "core.hooksPath is configured; vflow requires Git's default hooks directory";
  } catch (error) {
    if (error.status !== 1) return "could not inspect Git's effective core.hooksPath";
  }
}

function config() {
  let c = rd(path.join(PKG, 'vflow.config.json'));
  c = merge(c, rd(USER_CFG));
  c = merge(c, rd(path.join(process.cwd(), 'vflow.config.json')));
  if (opt('profile')) c = merge(c, rd(path.resolve(opt('profile'))));
  return c;
}
function atomicWrite(file, body, mode, temporary = temporaryFor(file)) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(temporary, body, { flag: 'wx', mode: 0o600 });
    if (mode !== undefined) fs.chmodSync(temporary, mode);
    fs.renameSync(temporary, file);
  } finally {
    if (exists(temporary)) fs.unlinkSync(temporary);
  }
}
const temporaryFor = (file) => path.join(path.dirname(file), `.vflow-${crypto.randomUUID()}.tmp`);
const saveState = (st) => atomicWrite(STATE_FILE, JSON.stringify(st, null, 2) + '\n', 0o600);

function fingerprint(file) {
  const saved = readRegular(file);
  return saved && { hash: digest(saved.bytes), mode: saved.mode };
}

function finishOperation(st, persist = true) {
  const { id, file, before, after, record, temporary } = st.pending;
  const gitProblem = isGitHook(id) && gitCheckoutProblem(gitRepoFor(file));
  if (gitProblem) throw new Error(`Cannot recover interrupted change to ${file}: ${gitProblem}`);
  const current = fingerprint(file);
  const matches = (expected) => current?.hash === expected?.hash && current?.mode === expected?.mode;
  if (matches(after)) {
    if (record) st.artifacts[id] = record;
    else delete st.artifacts[id];
  } else if (!matches(before)) {
    throw new Error(`Cannot recover interrupted change to ${file}: current file differs from both journaled versions`);
  }
  if (persist && temporary && exists(temporary)) fs.unlinkSync(temporary);
  delete st.pending;
  if (persist) saveState(st);
}

function state(recover = false) {
  let st;
  try {
    const text = readText(STATE_FILE);
    if (text === null) return { version: VERSION, artifacts: {} };
    st = JSON.parse(text);
  } catch {
    throw new Error(`Cannot read ownership records from ${STATE_FILE}: expected a readable regular JSON file`);
  }
  if (!isObject(st?.artifacts)) throw new Error(`Cannot read ownership records from ${STATE_FILE}: missing artifacts object`);
  if (st.pending) finishOperation(st, recover);
  return st;
}

function change(st, id, file, record, body, mode) {
  const before = fingerprint(file);
  const after = body === null ? null : { hash: digest(body), mode: mode ?? before?.mode ?? (0o666 & ~process.umask()) };
  const temporary = after ? temporaryFor(file) : null;
  st.pending = { id, file, before, after, record, temporary };
  saveState(st);
  if (after) atomicWrite(file, body, after.mode, temporary);
  else fs.unlinkSync(file);
  finishOperation(st);
}

function withApplyLock(run) {
  const dir = path.join(STATE_DIR, 'writers');
  fs.mkdirSync(dir, { recursive: true });
  // Publish the writer's PID atomically before checking for other live writers.
  const ticket = fs.mkdtempSync(path.join(dir, `${process.pid}-`));
  try {
    for (const entry of fs.readdirSync(dir)) {
      const pid = Number(/^(\d+)-/.exec(entry)?.[1]);
      if (!pid || path.join(dir, entry) === ticket) continue;
      try {
        process.kill(pid, 0);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
        try { fs.rmdirSync(path.join(dir, entry)); }
        catch (cleanupError) { if (cleanupError.code !== 'ENOENT') throw cleanupError; }
        continue;
      }
      throw new Error('Another vflow process is updating this state directory; retry when it exits');
    }
    return run();
  } finally {
    fs.rmdirSync(ticket);
  }
}

function backup(p) {
  const original = readRegular(p);
  if (!original) return;
  const root = path.join(STATE_DIR, 'backups');
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(fs.mkdtempSync(path.join(root, 'change-')), path.basename(p));
  const { bytes, mode } = original;
  fs.writeFileSync(file, bytes, { mode: 0o600 });
  return { file, hash: digest(bytes), mode };
}
const write = (p, s, mode) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
  if (mode) fs.chmodSync(p, mode);
};

// ---------- desired artifacts ----------
const tmplLines = (arr, dec) => arr.map((a) => { const t = a.split(/\s+/); return `prefix_rule(pattern=${JSON.stringify(t)}, decision="${dec}", justification="Engineering SOP v2: needs the Owner's explicit approval.")`; }).join('\n');

function desired(cfg, st) {
  const A = [], e = cfg.enforce || {}, o = cfg.options || {}, t = cfg.targets || {}, ins = cfg.instructions || {};
  const core = fs.readFileSync(path.join(PKG, 'core', 'SOP-core.md'), 'utf8').trim();
  const blk = (id, p) => A.push({ id, kind: 'block', path: p, body: core, feature: `instructions.${id.split(':')[1]}` });
  if (t.claude && ins.claude) blk('instr:claude', path.join(HOME, '.claude', 'CLAUDE.md'));
  if (t.codex && ins.codex) blk('instr:codex', path.join(HOME, '.codex', 'AGENTS.md'));
  if (t.omp && ins.omp && e.omp_sticky_rules) A.push({ id: 'omp:rules', kind: 'block', path: path.join(HOME, '.omp', 'agent', 'RULES.md'), body: core, feature: 'enforce.omp_sticky_rules' });
  if (t.omp) A.push({ id: 'omp:reviewer-agent', kind: 'file', path: path.join(HOME, '.omp', 'agent', 'agents', 'vflow-reviewer.md'), body: fs.readFileSync(path.join(PKG, 'rules/omp/agents/vflow-reviewer.md'), 'utf8'), feature: 'targets.omp' });

  if (t.claude && e.claude_permissions) {
    const P = rd(path.join(PKG, 'rules/claude/permissions.json'));
    const ask = [...P.release_ask, ...(e.network_ask ? P.network_ask : [])];
    const deny = e.secret_guard ? P.secret_deny : [];
    A.push({ id: 'claude:permissions', kind: 'json-entries', path: path.join(HOME, '.claude', 'settings.json'), entries: { ask, deny }, feature: 'enforce.claude_permissions' });
  }
  if (t.codex && e.codex_forbidden_rules) {
    if (o.release_decision_codex !== 'forbidden') throw new Error('options.release_decision_codex must be "forbidden"');
    const extra = (o.extra_release_commands || []);
    const relRules = tmplLines([...RELEASE, ...extra], 'forbidden') + '\n' + tmplLines(RELEASE_PROMPT, 'prompt');
    const net = e.network_ask ? tmplLines(NETWORK, 'prompt') : '# (disabled: enforce.network_ask = false)';
    const body = fs.readFileSync(path.join(PKG, 'rules/codex/vflow.rules.tmpl'), 'utf8').replace('@@RELEASE@@', relRules).replace('@@NETWORK@@', net);
    A.push({ id: 'codex:rules', kind: 'file', path: path.join(HOME, '.codex', 'rules', 'vflow.rules'), body, feature: 'enforce.codex_forbidden_rules' });
  }
  if (t.codex && o.codex_sandbox_network_off) A.push({ id: 'codex:network-off', kind: 'toml-key', path: path.join(HOME, '.codex', 'config.toml'), section: 'sandbox_workspace_write', key: 'network_access', value: 'false', feature: 'options.codex_sandbox_network_off' });
  if (t.git && (e.git_pre_push || e.secret_guard)) {
    const hooks = []; if (e.git_pre_push) hooks.push('pre-push'); if (e.secret_guard) hooks.push('pre-commit');
    if (o.git_hooks_scope !== 'repo') throw new Error('options.git_hooks_scope must be "repo"');
    const remembered = new Set(st.gitRepos || []);
    const ownedRepos = new Set(Object.entries(st.artifacts)
      .filter(([id]) => isGitHook(id)).map(([, rec]) => gitRepoFor(rec.path)));
    const repos = new Set([...remembered, ...(o.git_repos || []), ...(opt('repo') ? [opt('repo')] : [])].map((repo) => path.resolve(repo)));
    for (const repo of repos) {
      const dir = path.join(repo, '.git', 'hooks');
      const why = gitHooksProblem(repo);
      if (why && !remembered.has(repo) && !ownedRepos.has(repo)) {
        throw new Error(`Cannot install hooks in ${repo}: ${why}`);
      }
      for (const h of hooks) {
        A.push({ id: `git:${h}:${dir}`, kind: 'file', mode: 0o755, path: path.join(dir, h),
          body: fs.readFileSync(path.join(PKG, 'rules/git', h), 'utf8'), feature: h === 'pre-push' ? 'enforce.git_pre_push' : 'enforce.secret_guard', why });
      }
    }
  }
  return A;
}

// ---------- reconcile ----------
const BEGIN = (id) => `<!-- vflow:begin ${id} v${VERSION} -->`, END = (id) => `<!-- vflow:end ${id} -->`;
const blockRe = (id) => new RegExp(`<!-- vflow:begin ${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} [^>]*-->[\\s\\S]*?<!-- vflow:end ${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} -->\\n?`);
const regularFile = (file) => fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ?? true;
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

function pathConflict(a, gitProblem = isGitHook(a.id) && gitHooksProblem(gitRepoFor(a.path))) {
  return gitProblem || (!regularFile(a.path) && 'expected a regular file');
}

function removalOp(id, rec) {
  const a = { id, ...rec };
  const why = pathConflict(a);
  if (!why && a.kind === 'toml-key' && !tomlTarget(readText(a.path), a)) {
    return { a, op: 'manual', why: tomlManual(a, a.orig) };
  }
  return why ? { a, op: 'conflict', why } : { a, op: 'remove' };
}

function readSettings(file) {
  let settings;
  try {
    const text = readText(file);
    if (text === null) return {};
    settings = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(settings)) return null;
  if (!Object.hasOwn(settings, 'permissions')) return settings;
  const permissions = settings.permissions;
  if (!isObject(permissions)) return null;
  for (const key of ['allow', 'ask', 'deny']) {
    if (!Object.hasOwn(permissions, key)) continue;
    if (!Array.isArray(permissions[key]) || permissions[key].some((entry) => typeof entry !== 'string')) return null;
  }
  return settings;
}

const tomlManual = ({ section, key }, value) =>
  `expected one unambiguous boolean ${key} in [${section}]; review the file and set ${key} = ${value} manually`;

// Only edit a plain table and boolean assignment. Skip TOML strings, comments
// and nested values before interpreting any apparent headers or assignments.
function tomlTarget(text, { section, key }) {
  if (!text) return null;
  const stack = [];
  let start = 0, quote = '', multiline = false, inSection = false, seen = false, target = null;

  function statement(end) {
    const raw = text.slice(start, end);
    const line = raw.trim();
    if (!line) return true;
    if (line.startsWith('[')) {
      const header = /^(\[\[?)[ \t]*([\w-]+(?:[ \t]*\.[ \t]*(?:[\w-]+|"(?:[^"\\\r\n]|\\[^\r\n])*"|'[^'\r\n]*'))*)[ \t]*(\]\]?)$/.exec(line);
      if (!header || header[1].length !== header[3].length) return false;
      inSection = header[2] === section;
      if (inSection && (seen || header[1] !== '[')) return false;
      seen ||= inSection;
    } else if (inSection) {
      const assignment = /^([ \t]*)([\w-]+)([ \t]*=[ \t]*)/.exec(raw);
      if (!assignment) return false;
      if (assignment[2] === key) {
        const value = /^(true|false)[ \t\r]*$/.exec(raw.slice(assignment[0].length))?.[1];
        if (!value || target) return false;
        target = { offset: start + assignment[0].length, value };
      }
    }
    return true;
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\n' && !multiline) return null;
      if (quote === '"' && ch === '\\') {
        if (!multiline && /[\r\n]/.test(text[i + 1] ?? '')) return null;
        i++;
      } else if (ch === quote) {
        if (multiline) {
          if (!text.startsWith(quote.repeat(3), i)) continue;
          let end = i + 3;
          while (text[end] === quote) end++;
          if (end - i > 5) return null;
          i = end - 1;
        }
        quote = '';
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      multiline = text[i + 1] === ch && text[i + 2] === ch;
      if (multiline) i += 2;
    } else if (ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (ch === ']' || ch === '}') {
      if (stack.pop() !== (ch === ']' ? '[' : '{')) return null;
    } else if (ch === '#' || ch === '\n') {
      if (stack.length === 0 && !statement(i)) return null;
      if (ch === '#') {
        const next = text.indexOf('\n', i + 1);
        i = next === -1 ? text.length : next;
      }
      if (stack.length === 0) start = i + 1;
    }
  }
  return !quote && !stack.length && (start >= text.length || statement(text.length)) ? target : null;
}

function replaceTomlValue(text, { offset, value }, replacement) {
  return text.slice(0, offset) + replacement + text.slice(offset + value.length);
}

function plan(cfg, st) {
  const want = desired(cfg, st), ops = [], ids = new Set(want.map((a) => a.id));
  for (const a of want) {
    const rec = st.artifacts[a.id];
    const why = pathConflict(a, a.why ?? false);
    if (why) {
      ops.push({ a, op: 'conflict', why });
      continue;
    }
    if (a.kind === 'file') {
      const current = readRegular(a.path);
      const cur = current?.bytes.toString('utf8') ?? null;
      const matches = cur === a.body && (!a.mode || (current.mode & 0o100));
      if (matches) ops.push({ a, op: 'noop' });
      else if (cur !== null && !(rec && rec.sha === sha(cur)) && !FORCE) ops.push({ a, op: 'conflict', why: 'file exists and was not written by this tool (use --force to overwrite; a backup is kept)' });
      else ops.push({ a, op: cur === null ? 'create' : 'update' });
    } else if (a.kind === 'block') {
      const cur = readText(a.path) || '', has = blockRe(a.id).exec(cur);
      if (has && has[0].includes(a.body)) ops.push({ a, op: 'noop' });
      else if (has && !rec) ops.push({ a, op: 'conflict', why: 'found a managed block without a matching state record' });
      else ops.push({ a, op: has ? 'update' : 'create' });
    } else if (a.kind === 'json-entries') {
      const j = readSettings(a.path);
      if (!j) {
        ops.push({ a, op: 'conflict', why: 'expected a JSON object with permission lists; refusing to change the file' });
        continue;
      }
      const p = j.permissions || {}; const missing = {};
      for (const k of ['ask', 'deny']) missing[k] = a.entries[k].filter((x) => !(p[k] || []).includes(x));
      const prevAdded = rec?.added || { ask: [], deny: [] }; const stale = {}; for (const k of ['ask', 'deny']) stale[k] = prevAdded[k].filter((x) => !a.entries[k].includes(x));
      const n = missing.ask.length + missing.deny.length + stale.ask.length + stale.deny.length;
      ops.push({ a, op: n ? (rec ? 'update' : 'create') : 'noop', missing, stale });
    } else if (a.kind === 'toml-key') {
      const target = tomlTarget(readText(a.path), a);
      ops.push(!target ? { a, op: 'manual', why: tomlManual(a, a.value) } : { a, op: target.value === a.value ? 'noop' : 'update' });
    }
  }
  for (const [id, rec] of Object.entries(st.artifacts)) if (!ids.has(id)) ops.push(removalOp(id, rec));
  return ops;
}

function left(file, why) {
  console.error(`  ! left ${file}: ${why}`);
  return false;
}

function execute(o, st) {
  const { a, op } = o;
  const why = pathConflict(a);
  if (why) return left(a.path, why);
  if (op === 'remove') return remove(a, st);
  if (a.kind === 'file') {
    const previous = st.artifacts[a.id];
    const saved = backup(a.path);
    const restore = previous ? previous.restore : saved?.file;
    const restoreSha = previous ? previous.restoreSha : saved?.hash;
    const mode = previous ? previous.mode : saved?.mode;
    const record = { kind: 'file', path: a.path, sha: sha(a.body), restore, restoreSha, mode, feature: a.feature };
    change(st, a.id, a.path, record, a.body, a.mode);
  }
  else if (a.kind === 'block') {
    const cur = readText(a.path); const text = `${BEGIN(a.id)}\n${a.body}\n${END(a.id)}\n`;
    const previous = st.artifacts[a.id];
    const match = blockRe(a.id).exec(cur ?? '');
    const separator = match ? previous?.separator || '' : cur ? '\n' : '';
    const next = match ? cur.replace(blockRe(a.id), () => text) : (cur ?? '') + separator + text;
    backup(a.path);
    const record = { kind: 'block', path: a.path, created: previous?.created ?? (cur === null), separator, feature: a.feature };
    change(st, a.id, a.path, record, next);
  } else if (a.kind === 'json-entries') {
    const previous = st.artifacts[a.id];
    const j = readSettings(a.path);
    if (!j) return left(a.path, 'expected a JSON object with permission lists');
    const saved = backup(a.path);
    const created = previous?.created ?? !saved;
    const hadPermissions = previous?.hadPermissions ?? !!j.permissions;
    j.permissions ||= {};
    const existingLists = previous?.existingLists ?? ['ask', 'deny'].filter((k) => k in j.permissions);
    const prev = previous?.added || { ask: [], deny: [] };
    const added = { ask: [...prev.ask], deny: [...prev.deny] };
    for (const k of ['ask', 'deny']) {
      j.permissions[k] = (j.permissions[k] || []).filter((x) => !o.stale[k].includes(x)).concat(o.missing[k]);
      added[k] = added[k].filter((x) => !o.stale[k].includes(x)).concat(o.missing[k]);
      if (!j.permissions[k].length && !existingLists.includes(k)) delete j.permissions[k];
    }
    const record = { kind: 'json-entries', path: a.path, added, created, hadPermissions, existingLists, feature: a.feature };
    change(st, a.id, a.path, record, JSON.stringify(j, null, 2) + '\n');
  } else if (a.kind === 'toml-key') {
    const cur = readText(a.path);
    const target = tomlTarget(cur, a);
    if (!target) return left(a.path, tomlManual(a, a.value));
    if (target.value === a.value) return;
    backup(a.path);
    const next = replaceTomlValue(cur, target, a.value);
    const record = { kind: 'toml-key', path: a.path, section: a.section, key: a.key, orig: st.artifacts[a.id]?.orig ?? target.value, value: a.value, feature: a.feature };
    change(st, a.id, a.path, record, next);
  }
}
function remove(a, st) {
  const rec = st.artifacts[a.id]; if (!rec) return;
  if (rec.kind === 'file') {
    const cur = readText(rec.path);
    if (cur !== null && sha(cur) !== rec.sha) return left(rec.path, 'modified since install');
    if (rec.restore !== undefined || rec.restoreSha !== undefined || rec.mode !== undefined) {
      const unverified = () => left(rec.path, `no verifiable backup and original mode at ${rec.restore ?? '(no backup path recorded)'}`);
      if (!rec.restore || !rec.restoreSha || !Number.isInteger(rec.mode) || rec.mode < 0 || rec.mode > 0o777) return unverified();
      let saved;
      try { saved = readRegular(rec.restore); } catch { return unverified(); }
      if (!saved) return unverified();
      const { bytes } = saved;
      if (digest(bytes) !== rec.restoreSha) return left(rec.path, `backup integrity check failed at ${rec.restore}`);
      return change(st, a.id, rec.path, null, bytes, rec.mode);
    }
    if (cur !== null) return change(st, a.id, rec.path, null, null);
  } else if (rec.kind === 'block') {
    const cur = readText(rec.path);
    const match = cur === null ? null : blockRe(a.id).exec(cur);
    if (match) {
      const separator = rec.separator && cur[match.index - 1] === '\n' ? 1 : 0;
      const next = cur.slice(0, match.index - separator) + cur.slice(match.index + match[0].length);
      backup(rec.path);
      return change(st, a.id, rec.path, null, rec.created && !next ? null : next);
    }
  } else if (rec.kind === 'json-entries') {
    const j = readSettings(rec.path);
    if (!j) return left(rec.path, 'expected a JSON object with permission lists');
    if (j?.permissions) {
      backup(rec.path);
      for (const k of ['ask', 'deny']) {
        if (j.permissions[k]) j.permissions[k] = j.permissions[k].filter((x) => !rec.added[k].includes(x));
        if (j.permissions[k]?.length === 0 && !rec.existingLists.includes(k)) delete j.permissions[k];
      }
      if (!Object.keys(j.permissions).length && !rec.hadPermissions) delete j.permissions;
      const next = !Object.keys(j).length && rec.created ? null : JSON.stringify(j, null, 2) + '\n';
      return change(st, a.id, rec.path, null, next);
    }
  } else if (rec.kind === 'toml-key') {
    const cur = readText(rec.path);
    const target = tomlTarget(cur, rec);
    if (!target) return left(rec.path, tomlManual(rec, rec.orig));
    if (target.value === rec.value) {
      backup(rec.path);
      return change(st, a.id, rec.path, null, replaceTomlValue(cur, target, rec.orig));
    }
  }
  delete st.artifacts[a.id];
}

function show(ops) {
  const sym = { create: '+', update: '~', remove: '-', noop: '=', conflict: '!', manual: '?' };
  for (const o of ops) console.log(`  ${sym[o.op]} ${o.op.padEnd(8)} ${o.a.id}${o.a.path ? '  ' + o.a.path : ''}${o.why ? '  (' + o.why + ')' : ''}${o.missing ? `  [+${o.missing.ask.length} ask, +${o.missing.deny.length} deny, -${o.stale.ask.length + o.stale.deny.length} stale]` : ''}`);
}

// ---------- commands ----------
function setToggle(name, val) {
  const parts = name.includes('.') ? name.split('.') : ['enforce', name];
  const defaults = rd(path.join(PKG, 'vflow.config.json'));
  const [group, key] = parts;
  if (parts.length !== 2 || typeof defaults[group]?.[key] !== 'boolean') {
    throw new Error(`Unknown boolean toggle: ${name}`);
  }
  if (!regularFile(USER_CFG)) throw new Error(`Cannot update ${USER_CFG}: expected a regular file`);
  const cfg = rd(USER_CFG);
  if (exists(USER_CFG) && !isObject(cfg)) {
    throw new Error(`Cannot update ${USER_CFG}: expected a regular JSON object file`);
  }
  if (APPLY) {
    const next = { ...cfg, [group]: { ...cfg?.[group], [key]: val } };
    backup(USER_CFG);
    atomicWrite(USER_CFG, JSON.stringify(next, null, 2) + '\n', fingerprint(USER_CFG)?.mode ?? (0o666 & ~process.umask()));
    console.log(`wrote ${USER_CFG}: ${parts.join('.')} = ${val}`);
  } else console.log(`(dry run) would set ${parts.join('.')} = ${val} in ${USER_CFG}`);
}
function applyOps(ops, st) {
  for (const o of ops) {
    if (o.op === 'noop') continue;
    if (o.op === 'conflict' || o.op === 'manual' || execute(o, st) === false) process.exitCode = 3;
  }
  saveState(st);
}
function reconcile(cfgOverride) {
  const st = state(APPLY), cfg = cfgOverride || config(), ops = plan(cfg, st);
  console.log(APPLY ? 'Applying:' : 'Plan (dry run; add --apply to write):'); show(ops);
  if (APPLY) {
    const repo = opt('repo') && path.resolve(opt('repo'));
    if (repo && ops.some(({ a }) => isGitHook(a.id) && a.body !== undefined && gitRepoFor(a.path) === repo)) {
      st.gitRepos = [...new Set([...(st.gitRepos || []), repo])];
    }
    st.version = VERSION;
    applyOps(ops, st);
  }
  return ops;
}

switch (flag('help') ? 'help' : cmd) {
  case 'help':
    console.log(`Usage: vflow [command] [options]

Commands:
  help                     Show this guide (also --help or -h).
  status                   Show effective toggles and pending changes (default).
  install                  Preview or apply the configured enforcement.
  apply                    Alias for install; still previews unless given --apply.
  enable <feature>         Set a boolean toggle on and reconcile on apply.
  disable <feature>        Set a boolean toggle off and reconcile on apply.
  uninstall                Preview or remove CLI-managed enforcement.
  doctor                   Check Node, plugin registration, and managed files.
  review-brief             Generate an artifact-only request for an independent reviewer.
    --blueprint <path> [--range <base..head>] [--tier T1|T2|T3]
    [--task <name>] [--accept "<command>"]... [--out <file>]
    Omit --range for blueprint-only review. Without --apply, print to stdout.

Options:
  --apply                  Authorize writes for a command that supports them.
  --force                  Allow replacing conflicting regular files on apply.
  --profile <file>         Load an extra config layer.
  --repo <path>            Select a Git checkout for hook setup.`);
    break;
  case 'status': {
    const cfg = config(), st = state(); console.log(`vflow ${VERSION}  home=${HOME}`); console.log('toggles:'); for (const [k, v] of Object.entries(cfg.enforce)) console.log(`  enforce.${k} = ${v}`); for (const [k, v] of Object.entries(cfg.options)) if (typeof v === 'boolean' || typeof v === 'string') console.log(`  options.${k} = ${v}`);
    console.log('state:'); const ops = plan(cfg, st); show(ops); break; }
  case 'install': case 'apply': if (APPLY) withApplyLock(reconcile); else reconcile(); break;
  case 'enable': case 'disable': {
    const n = positional[0];
    if (!n) { console.error(`usage: vflow ${cmd} <feature>`); process.exit(2); }
    if (APPLY) withApplyLock(() => { state(true); setToggle(n, cmd === 'enable'); reconcile(); });
    else setToggle(n, cmd === 'enable');
    break;
  }
  case 'uninstall': {
    const uninstall = () => {
      const st = state(APPLY);
      const ops = Object.entries(st.artifacts).map(([id, rec]) => removalOp(id, rec));
      console.log(APPLY ? 'Removing:' : 'Plan (dry run; add --apply to write):');
      show(ops);
      if (APPLY) {
        applyOps(ops, st);
        if (st.gitRepos && !Object.keys(st.artifacts).some(isGitHook)) {
          delete st.gitRepos;
          saveState(st);
        }
      }
    };
    if (APPLY) withApplyLock(uninstall); else uninstall();
    break;
  }
  case 'review-brief': {
    const bp = opt('blueprint'), range = opt('range'), task = opt('task', 'task'), tier = opt('tier', 'T2');
    if (!bp || (options.has('range') && !range)) { console.error('usage: vflow review-brief --blueprint <path> [--range <base..head>] [--tier T1|T2|T3] [--task name] [--accept "<cmd>"]... [--out file]'); process.exit(2); }
    const cfg = config();
    const outDir = path.join(cfg.paths.reviews, task);
    let scope = '- Review scope: blueprint only (pre-approval; no implementation diff)';
    if (range) {
      let files;
      try { files = execFileSync('git', ['diff', '--no-ext-diff', '--no-textconv', '--name-only', '--end-of-options', range, '--'], { encoding: 'utf8' }); } catch { files = '(could not run git diff)'; }
      const listed = files.trim().split('\n').filter(Boolean).map((f) => `- ${f}`).join('\n');
      scope = `- Change under review: \`${range}\`\n- Files in the change:\n${listed || '- (none)'}`;
    }
    const body = fs.readFileSync(path.join(PKG, 'templates/review-request.md'), 'utf8').replace('{{blueprint}}', () => bp).replace('{{tier}}', () => tier).replace('{{scope}}', () => scope).replace('{{acceptance}}', () => acceptance.length ? acceptance.map((c) => `- \`${c}\``).join('\n') : '- (none given: the Reviewer derives checks from the blueprint test plan)').replace('{{output}}', () => path.join(outDir, 'review-1.md'));
    const out = opt('out', path.join(outDir, 'request.md')); if (APPLY) { write(out, body); console.log(`wrote ${out}`); } else process.stdout.write(body); break; }
  case 'doctor': {
    const cfg = config(), ok = (b, m) => console.log(`${b ? 'PASS' : 'WARN'}  ${m}`);
    ok(Number(process.versions.node.split('.')[0]) >= 18, `node ${process.versions.node} (>=18 needed for guard hook)`);
    const ip = rd(path.join(HOME, '.claude', 'plugins', 'installed_plugins.json')); ok(!!ip && Object.keys(ip.plugins || ip).some((k) => k.startsWith('vflow@')), 'Claude Code plugin vflow is installed (guard hook + skills)');
    const st = plan(cfg, state()); ok(st.every((o) => o.op === 'noop'), 'installed artifacts match config (run `vflow status` for the diff)');
    ok(exists(path.join(HOME, '.codex', 'rules', 'vflow.rules')) === !!(cfg.targets.codex && cfg.enforce.codex_forbidden_rules), 'codex rules file matches toggle');
    console.log('INFO  Codex rule loading and interactive Git hook behavior require manual checks.'); break; }
  default: console.log('commands: status | install|apply | enable <feature> | disable <feature> | uninstall | doctor | review-brief   (flags: --apply --force --profile <file> --repo <path>)');
}
