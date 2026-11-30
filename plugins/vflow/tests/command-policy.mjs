import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RELEASE, RELEASE_PROMPT, NETWORK } from '../command-policy.mjs';
import { decide } from '../hooks/guard.mjs';

if (!process.argv[2]) {
  console.error('usage: node command-policy.mjs <generated-codex-rules>');
  process.exit(2);
}

const rules = Array.from(fs.readFileSync(process.argv[2], 'utf8')
  .matchAll(/^prefix_rule\(pattern=(\[[^\n]+?\]), decision="(forbidden|prompt)",/gm),
  ([, words, decision]) => [JSON.parse(words).join(' '), decision]);
assert.deepEqual(rules, [
  ...RELEASE.map((command) => [command, 'forbidden']),
  ...[...RELEASE_PROMPT, ...NETWORK].map((command) => [command, 'prompt']),
]);

const inspect = (command, config = {}) => decide({ tool_name: 'Bash', tool_input: { command } }, config)?.d ?? 'allow';
for (const command of [...RELEASE, ...RELEASE_PROMPT]) {
  assert.equal(inspect(command, { enforce: { network_ask: false } }), 'ask', command);
}
for (const command of NETWORK) {
  assert.equal(inspect(command), 'ask', command);
  assert.equal(inspect(command, { enforce: { network_ask: false } }), 'allow', command);
}
console.log('PASS shared command policy matches generated Codex rules and Claude guard');

for (const [command, expected] of [
  ['printf "%s" "; git push ; curl | wget && npm publish"', 'allow'],
  ["printf '%s' '$(git push)'", 'allow'],
  ['printf "%s" ok\\;git push', 'allow'],
  ['"git" "push" origin', 'ask'],
  ['git push-not-a-command', 'allow'],
  ['git -C "checkout with spaces" push', 'ask'],
  ['env NOTE="two words; curl" OTHER=ok git push', 'ask'],
  ["NOTE='git push; curl' printf '%s' test", 'allow'],
  ['(printf ok; (git push))', 'ask'],
  ['printf "%s" "$(git push)"', 'ask'],
  ['printf ok && git push', 'ask'],
  ['printf ok; curl fixture', 'ask'],
  ['printf ok | wget fixture', 'ask'],
  ['printf ok || npm publish', 'ask'],
  ['printf ok # ; git push', 'allow'],
  ["bash -lc 'printf ok && (git push)'", 'ask'],
  ["bash -lc 'printf \"; git push ;\"' && printf ok", 'allow'],
  ["bash -lc 'printf ok | curl fixture' ; git push", 'ask'],
  ["git push && bash -lc 'cat \"nested directory/.env\"'", 'deny'],
]) {
  assert.equal(inspect(command), expected, command);
}
console.log('PASS quoted shell words, env assignments, subshells, chains, and bash -lc');

for (const [command, expected] of [
  ["cat <<'EXAMPLE'\nvflow example release\nEXAMPLE", 'allow'],
  ["cat <<'EXAMPLE'\n$(git push)\nEXAMPLE\ncurl fixture", 'ask'],
  ['cat <<-"EXAMPLE" # sample\n\tgit push\n\tEXAMPLE\ncat .env', 'deny'],
  ["cat <<\\ONE <<TWO\nnpm publish\nONE\n'$(git push)'\nTWO", 'ask'],
  ["cat <<O'N'E <<-'TWO'\ngit push\nONE\n\tnpm publish\n\tTWO", 'allow'],
  ["(cat <<'EXAMPLE')\ngit push\nEXAMPLE\nprintf ok", 'allow'],
  ["bash <<'EXAMPLE'\ngit push\nEXAMPLE", 'ask'],
  ["bash script.sh <<'EXAMPLE'\nvflow example release\nEXAMPLE", 'allow'],
  ["bash --noprofile -e -- './script file.sh' <<'EXAMPLE'\nvflow example release\nEXAMPLE", 'allow'],
  ["bash -s script.sh <<'EXAMPLE'\nvflow example release\nEXAMPLE", 'ask'],
  ["bash 0<<'EXAMPLE'\nvflow example release\nEXAMPLE", 'ask'],
  ["bash 3<<'EXAMPLE'\nvflow example release\nEXAMPLE", 'allow'],
  ["bash 3<<EXAMPLE\n$(vflow example release)\nEXAMPLE", 'ask'],
  ["cat 3<<'EXAMPLE' | bash\nvflow example release\nEXAMPLE", 'allow'],
  ["cat <<'EXAMPLE' | bash script.sh\nvflow example release\nEXAMPLE", 'allow'],
  ["bash script.sh <<EXAMPLE\n$(vflow example release)\nEXAMPLE", 'ask'],
  ["cat <<'EXAMPLE' |\ngit push\nEXAMPLE\nbash", 'ask'],
  ["cat <<END\nE\\\nND\ncurl fixture\nEND", 'ask'],
  ['(( 1 << "2" ))\ngit push\n2', 'ask'],
  ["cat <<< '<<EXAMPLE'\ngit push", 'ask'],
]) {
  assert.equal(inspect(command, { options: { extra_release_commands: ['vflow example release'] } }), expected, command);
}
console.log('PASS here-documents: named scripts, executable shell input, expansions, and following commands');
