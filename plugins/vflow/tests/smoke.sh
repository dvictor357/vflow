#!/bin/sh
# Exercise enforcement writes in a disposable home and Git repo. No network calls.
set -eu
PKG=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d "${TMPDIR:-/tmp}/vflow-smoke.XXXXXXXX")
trap 'rm -rf "$T"' EXIT
export VFLOW_HOME="$T/home" HOME="$T/home" XDG_CONFIG_HOME="$T/home/.config"
export VFLOW_STATE_DIR="$HOME/.local/state/vflow" VFLOW_CONFIG=
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TEMPLATE_DIR=
unset GIT_DIR GIT_WORK_TREE GIT_COMMON_DIR GIT_INDEX_FILE GIT_CONFIG_COUNT
fail() { echo "FAIL: $1" >&2; exit 1; }
vflow() { node "$PKG/bin/vflow.mjs" "$@"; }
expect_incomplete() (
  code=0
  vflow "$@" > "$T/incomplete-output" 2>&1 || code=$?
  if [ "$code" -ne 3 ]; then
    cat "$T/incomplete-output" >&2
    fail "expected exit 3 for $* (got $code)"
  fi
)
run_with_timeout() {
  node -e '
    const { spawnSync } = require("node:child_process");
    const result = spawnSync(process.execPath, process.argv.slice(1), {
      stdio: "inherit", timeout: 5000,
    });
    if (result.error) throw result.error;
    process.exit(result.status ?? 1);
  ' -- "$@"
}
cd "$T"
mkdir -p "$HOME/.claude" "$HOME/.codex/rules" "$HOME/.omp/agent"
printf '%s\n' '{"model":"opus","permissions":{"ask":["Bash(git commit *)"],"deny":[]}}' > "$HOME/.claude/settings.json"
printf '\n# my rules\n\n\n' > "$HOME/.omp/agent/RULES.md"
cp "$HOME/.omp/agent/RULES.md" original-rules
printf '%s\n' '[sandbox_workspace_write]' 'network_access = true' > "$HOME/.codex/config.toml"

G="$T/repo"
git init -q -b main "$G"
mkdir -p "$G/.git/hooks"
git -C "$G" config user.name 'Smoke Test'
git -C "$G" config user.email 'smoke'
printf 'initial\n' > "$G/first.txt"
git -C "$G" add first.txt
git -C "$G" commit -qm initial
printf 'second\n' > "$G/first.txt"
git -C "$G" commit -qam second

snapshot() {
  find "$HOME" "$G/.git/hooks" -type f -exec cksum {} + | sort
  find "$HOME" "$G/.git/hooks" -type d | sort
}
before=$(snapshot)
mkdir "$T/help-state"
printf '%s\n' 'invalid ownership fixture' > "$T/help-state/state.json"
vflow --help > "$T/help"
grep -q '^Usage: vflow ' "$T/help" || fail 'help did not show CLI usage'
for command in help status install apply enable disable uninstall doctor review-brief; do
  grep -Eq "^  $command( <feature>)?[[:space:]]+[^[:space:]]" "$T/help" ||
    fail "help omitted a description for $command"
done
for alias in help -h; do
  vflow "$alias" > "$T/help-alias"
  cmp -s "$T/help" "$T/help-alias" || fail "$alias output differed from --help"
done
VFLOW_STATE_DIR="$T/help-state" vflow install --apply --help > "$T/help-command"
cmp -s "$T/help" "$T/help-command" || fail 'command help entered install instead of printing usage'
grep -qx 'invalid ownership fixture' "$T/help-state/state.json" || fail 'help rewrote ownership state'
[ ! -e "$T/help-state/writers" ] || fail 'help acquired a write lock'
[ "$before" = "$(snapshot)" ] || fail 'help changed home or Git hook fixtures'
for value in --help -h; do
  vflow review-brief --blueprint blueprint.md --accept "$value" > "$T/help-value"
  grep -Fqx -- "- \`$value\`" "$T/help-value" || fail "$value was not preserved as an option value"
done
echo 'PASS CLI help aliases, descriptions, and write boundary'

before=$(snapshot)
vflow install | grep -q 'dry run' || fail 'dry-run header'
vflow apply --repo "$G" >/dev/null
vflow disable network_ask >/dev/null
vflow enable network_ask >/dev/null
vflow uninstall >/dev/null
vflow doctor >/dev/null
vflow status >/dev/null
(cd "$G" && vflow review-brief --blueprint blueprint.md --range HEAD~1..HEAD --out "$T/brief.md") > "$T/brief-output"
grep -qx -- '- first.txt' "$T/brief-output" || fail 'review brief diff paths'
[ ! -e "$T/brief.md" ] || fail 'dry-run review-brief --out wrote a file'
vflow review-brief --blueprint docs/blueprint.md --out "$T/blueprint-brief.md" > "$T/blueprint-brief-output"
grep -qx -- '- Blueprint: docs/blueprint.md' "$T/blueprint-brief-output" || fail 'blueprint-only brief omitted the blueprint'
grep -q 'Review scope: blueprint only' "$T/blueprint-brief-output" || fail 'blueprint-only brief omitted its scope'
if grep -Eq 'Change under review|Files in the change|git diff' "$T/blueprint-brief-output"; then fail 'blueprint-only brief contains a diff'; fi
[ ! -e "$T/blueprint-brief.md" ] || fail 'dry-run blueprint-only brief wrote a file'
[ "$before" = "$(snapshot)" ] || fail 'dry run changed fixture files'
(cd "$G" && vflow review-brief --blueprint blueprint.md --range HEAD~1..HEAD --out "$T/brief.md" --apply) >/dev/null
cmp "$T/brief.md" "$T/brief-output" || fail 'explicit apply produced a different brief'
(cd "$G" && vflow review-brief --blueprint blueprint.md --range HEAD~1..HEAD --out "$T/flag-brief.md" --accept --apply) >/dev/null
[ ! -e "$T/flag-brief.md" ] || fail 'option value was mistaken for an apply switch'
echo 'PASS dry-run write boundary and review brief'

RULES="$HOME/.codex/rules/vflow.rules"
CLAUDE="$HOME/.claude/settings.json"
vflow apply --apply >/dev/null
[ -f "$RULES" ] || fail 'Codex rules missing'
for pattern in 'git","push' 'npm","publish' 'vercel","deploy' 'vercel","--prod' 'wrangler","deploy' 'yarn","publish'; do
  grep -F "$pattern" "$RULES" | grep -q 'decision="forbidden"' || fail "Codex forbidden rule missing for $pattern"
done
grep -F '"gh","pr","create"' "$RULES" | grep -q 'decision="prompt"' || fail 'PR creation rule missing'
node "$PKG/tests/command-policy.mjs" "$RULES"
code=0
node "$PKG/tests/command-policy.mjs" > "$T/policy-usage" 2>&1 || code=$?
[ "$code" -eq 2 ] || fail 'missing policy test argument did not exit 2'
grep -q '^usage: .*<generated-codex-rules>' "$T/policy-usage" || fail 'missing policy test argument did not print usage'
grep -q 'Bash(git push \*)' "$CLAUDE" || fail 'Claude approval rule missing'
grep -q 'vflow:begin omp:rules' "$HOME/.omp/agent/RULES.md" || fail 'OMP block missing'
grep -q 'network_access = true' "$HOME/.codex/config.toml" || fail 'network configuration changed by default'
before=$(snapshot)
vflow apply --apply >/dev/null
[ "$before" = "$(snapshot)" ] || fail 'apply is not idempotent'
vflow disable network_ask --apply >/dev/null
if grep -q 'Bash(curl \*)' "$CLAUDE"; then fail 'network entry not removed'; fi
grep -q 'Bash(git push \*)' "$CLAUDE" || fail 'release entry wrongly removed'
vflow enable network_ask --apply >/dev/null
grep -q 'Bash(curl \*)' "$CLAUDE" || fail 'network entry not restored'
vflow enable options.codex_sandbox_network_off --apply >/dev/null
grep -q 'network_access = false' "$HOME/.codex/config.toml" || fail 'network option not applied'
vflow disable options.codex_sandbox_network_off --apply >/dev/null
grep -q 'network_access = true' "$HOME/.codex/config.toml" || fail 'network option not restored'

TOML="$HOME/.codex/config.toml"
cp "$TOML" simple-toml
cat > "$TOML" <<'TOML_FIXTURE'
developer_instructions = """
Example with an escaped quote: \"""
[sandbox_workspace_write]
network_access = false
"""
notes = '''
[sandbox_workspace_write]
network_access = false
'''
[sandbox_workspace_write] # actual table
extra = [
  "[another_table]", # nested data, not a header
]
  network_access = true # actual assignment
[projects."workspace with spaces"]
network_access = true
TOML_FIXTURE
cp "$TOML" real-toml-original
sed 's/^  network_access = true # actual/  network_access = false # actual/' "$TOML" > real-toml-managed
printf '%s\n' '{"options":{"codex_sandbox_network_off":true}}' > network-profile.json
vflow apply --profile network-profile.json > "$T/toml-plan"
grep -q 'update *codex:network-off' "$T/toml-plan" || fail 'TOML plan matched multiline string content'
cmp "$TOML" real-toml-original || fail 'TOML dry run changed the file'
vflow enable options.codex_sandbox_network_off --apply > "$T/toml-plan"
cmp "$TOML" real-toml-managed || fail 'TOML apply changed more than the real assignment'
vflow status > "$T/toml-plan"
grep -q 'noop *codex:network-off' "$T/toml-plan" || fail 'managed TOML assignment did not plan as a noop'
printf '\n[sandbox_workspace_write]\nnetwork_access = false\n' >> "$TOML"
cp "$TOML" ambiguous-toml
expect_incomplete apply --apply
grep -q 'manual *codex:network-off' "$T/incomplete-output" || fail 'ambiguous TOML did not block apply'
expect_incomplete disable options.codex_sandbox_network_off --apply
grep -q 'manual *codex:network-off' "$T/incomplete-output" || fail 'ambiguous TOML did not block restoration'
cmp "$TOML" ambiguous-toml || fail 'ambiguous TOML was changed'
cp real-toml-managed "$TOML"
vflow apply --apply >/dev/null
cmp "$TOML" real-toml-original || fail 'TOML removal did not restore only the real assignment'
mv simple-toml "$TOML"
echo 'PASS TOML plan, update, and restore ignore multiline text and preserve ambiguous files'

cp "$RULES" preexisting.rules
vflow uninstall --apply >/dev/null
node -e 'const a = require(process.argv[1]); require("node:assert/strict").deepEqual(a, {model:"opus",permissions:{ask:["Bash(git commit *)"],deny:[]}})' "$CLAUDE"
cmp "$HOME/.omp/agent/RULES.md" original-rules || fail 'OMP original bytes changed'
[ ! -e "$RULES" ] || fail 'rules file left'
[ ! -e "$HOME/.omp/agent/agents/vflow-reviewer.md" ] || fail 'OMP agent left'
cp preexisting.rules "$RULES"
vflow apply --apply >/dev/null
vflow uninstall --apply >/dev/null
cmp "$RULES" preexisting.rules || fail 'preexisting identical rule file was changed'
rm "$CLAUDE"
vflow apply --apply >/dev/null
vflow uninstall --apply >/dev/null
[ ! -e "$CLAUDE" ] || fail 'created settings file left'
for invalid in '[]' '{"permissions":{"ask":[false]}}' '{"permissions":{"deny":[null]}}' '{"permissions":{"allow":[12]}}'; do
  printf '%s\n' "$invalid" > "$CLAUDE"
  expect_incomplete apply --apply
  grep -q 'expected a JSON object with permission lists' "$T/incomplete-output" || fail 'invalid Claude settings were accepted'
  grep -qxF "$invalid" "$CLAUDE" || fail 'invalid Claude settings were overwritten'
  [ -f "$HOME/.codex/AGENTS.md" ] || fail 'apply skipped independent instructions'
done
vflow uninstall --apply >/dev/null
rm "$CLAUDE"
vflow apply --apply >/dev/null
cp "$CLAUDE" valid-settings
printf '%s\n' '{"permissions":{"ask":[false]}}' > "$CLAUDE"
expect_incomplete uninstall --apply
grep -q 'expected a JSON object with permission lists' "$T/incomplete-output" || fail 'uninstall accepted invalid settings entries'
grep -qxF '{"permissions":{"ask":[false]}}' "$CLAUDE" || fail 'uninstall touched invalid settings'
[ ! -e "$HOME/.codex/AGENTS.md" ] || fail 'uninstall skipped independent instructions'
mv valid-settings "$CLAUDE"
vflow uninstall --apply >/dev/null
[ ! -e "$CLAUDE" ] || fail 'uninstall lost ownership of invalid settings'
echo 'PASS enforcement decisions, idempotence, toggles, and uninstall symmetry'

INSTRUCTIONS="$HOME/.claude/CLAUDE.md"
TOML="$HOME/.codex/config.toml"
vflow enable options.codex_sandbox_network_off --apply >/dev/null
mv "$INSTRUCTIONS" managed-instructions
mv "$TOML" managed-toml
printf '%s\n' 'synthetic symlink target' > target-content
ln -s "$T/target-content" "$INSTRUCTIONS"
ln -s "$T/target-content" "$TOML"
type_backups() { find "$VFLOW_STATE_DIR/backups" \( -name CLAUDE.md -o -name config.toml \) -type f | sort; }
before=$(type_backups)
vflow apply > "$T/type-plan"
grep -q 'conflict instr:claude.*expected a regular file' "$T/type-plan" || fail 'dry run accepted symlinked instructions'
grep -q 'conflict codex:network-off.*expected a regular file' "$T/type-plan" || fail 'dry run accepted symlinked TOML'
expect_incomplete apply --apply --force
[ -L "$INSTRUCTIONS" ] && [ -L "$TOML" ] || fail 'apply changed a managed symlink'
expect_incomplete uninstall --apply
[ -L "$INSTRUCTIONS" ] && [ -L "$TOML" ] || fail 'uninstall changed a managed symlink'
[ "$before" = "$(type_backups)" ] || fail 'managed symlink was backed up'
grep -qx 'synthetic symlink target' target-content || fail 'managed symlink target changed'
rm "$INSTRUCTIONS" "$TOML"
mkfifo "$INSTRUCTIONS" "$TOML"
USER_CONFIG="$XDG_CONFIG_HOME/vflow/config.json"
status_with_timeout() (
  expected_network_off=$1
  shift
  run_with_timeout "$PKG/bin/vflow.mjs" status "$@" > "$T/timed-status" || fail 'timed status failed'
  grep -q 'conflict instr:claude.*expected a regular file' "$T/timed-status" || fail 'missing timed instruction conflict'
  grep -q 'conflict codex:network-off.*expected a regular file' "$T/timed-status" || fail 'missing timed TOML conflict'
  grep -Fq "options.codex_sandbox_network_off = $expected_network_off" "$T/timed-status" || fail 'timed status did not use expected config'
)
status_with_timeout true
mv "$USER_CONFIG" checked-user-config
mkfifo "$USER_CONFIG"
status_with_timeout false
PROJECT_CONFIG="$T/vflow.config.json"
PROFILE="$T/profile.json"
mkfifo "$PROJECT_CONFIG" "$PROFILE"
status_with_timeout false --profile "$PROFILE"
[ -p "$USER_CONFIG" ] && [ -p "$PROJECT_CONFIG" ] && [ -p "$PROFILE" ] || fail 'status changed a config FIFO'
rm "$PROJECT_CONFIG" "$PROFILE"
mv checked-user-config "$USER_CONFIG"
STATE="$VFLOW_STATE_DIR/state.json"
mv "$STATE" checked-state.json
mkfifo "$STATE"
before=$(snapshot)
for command in status apply; do
  set -- "$command"
  if [ "$command" = apply ]; then set -- "$@" --apply; fi
  if run_with_timeout "$PKG/bin/vflow.mjs" "$@" > "$T/timed-state" 2>&1; then fail "$command accepted an ownership FIFO"; fi
  grep -q 'Cannot read ownership records' "$T/timed-state" || fail "$command did not reject the ownership FIFO before timeout"
done
[ -p "$STATE" ] && [ "$before" = "$(snapshot)" ] || fail 'failed state read changed fixtures'
rm "$STATE"
ln -s absent-state.json "$STATE"
if run_with_timeout "$PKG/bin/vflow.mjs" status > "$T/timed-state" 2>&1; then fail 'status treated a dangling state symlink as empty'; fi
grep -q 'Cannot read ownership records' "$T/timed-state" || fail 'status did not reject the dangling state symlink'
mv checked-state.json "$STATE"
echo 'PASS timed CLI config fallback and ownership refusal'
rm "$INSTRUCTIONS" "$TOML"
mv managed-instructions "$INSTRUCTIONS"
mv managed-toml "$TOML"
vflow uninstall --apply >/dev/null
[ ! -e "$INSTRUCTIONS" ] || fail 'uninstall lost ownership of symlinked instructions'
grep -qx 'network_access = true' "$TOML" || fail 'uninstall lost ownership of symlinked TOML'
mv "$TOML" original-toml
expect_incomplete apply --apply
grep -q 'manual.*codex:network-off' "$T/incomplete-output" || fail 'missing TOML key did not require manual setup'
vflow uninstall --apply >/dev/null
mv original-toml "$TOML"
vflow disable options.codex_sandbox_network_off --apply >/dev/null
vflow uninstall --apply >/dev/null
echo 'PASS managed path types, retained ownership, and incomplete apply and uninstall status'

cp "$USER_CONFIG" valid-config
printf 'invalid fixture JSON\n' > "$USER_CONFIG"
if vflow enable network_ask --apply > "$T/toggle-output" 2>&1; then fail 'invalid user config was accepted'; fi
grep -qx 'invalid fixture JSON' "$USER_CONFIG" || fail 'invalid user config was overwritten'
mv valid-config "$USER_CONFIG"
cat > interrupt.cjs <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const rename = fs.renameSync;
let targetChanged = false;
fs.renameSync = (src, dest) => {
  if (process.env.INTERRUPT === 'before' && dest === path.join(process.env.VFLOW_HOME, '.codex', 'AGENTS.md')) {
    throw new Error('injected failure before replacement');
  }
  if (targetChanged && dest === path.join(process.env.VFLOW_STATE_DIR, 'state.json')) {
    throw new Error('injected failure saving completed state');
  }
  rename(src, dest);
  if (process.env.INTERRUPT === 'save' && dest === path.join(process.env.VFLOW_HOME, '.claude', 'CLAUDE.md')) targetChanged = true;
  if (process.env.INTERRUPT === 'kill' && dest === process.env.RESTORED_HOOK) process.kill(process.pid, 'SIGKILL');
};
JS
if INTERRUPT=before node --require "$T/interrupt.cjs" "$PKG/bin/vflow.mjs" apply --apply > "$T/failure-output" 2>&1; then fail 'fixture apply did not fail'; fi
grep -q 'injected failure before replacement' "$T/failure-output" || fail 'unexpected fixture error'
[ -f "$HOME/.claude/CLAUDE.md" ] || fail 'fixture did not apply its first planned operation'
[ ! -e "$HOME/.codex/AGENTS.md" ] || fail 'fixture changed its second target'
vflow uninstall --apply >/dev/null
[ ! -e "$HOME/.claude/CLAUDE.md" ] || fail 'partial apply lost its first ownership record'
if INTERRUPT=save node --require "$T/interrupt.cjs" "$PKG/bin/vflow.mjs" apply --apply > "$T/failure-output" 2>&1; then fail 'fixture state save did not fail'; fi
grep -q 'injected failure saving completed state' "$T/failure-output" || fail 'unexpected state save fixture error'
[ -f "$HOME/.claude/CLAUDE.md" ] || fail 'fixture did not change the journaled target'
before=$(snapshot)
vflow status --apply >/dev/null
[ "$before" = "$(snapshot)" ] || fail 'status rewrote a pending journal'
cp "$HOME/.claude/CLAUDE.md" journaled-claude
printf 'external fixture edit\n' >> "$HOME/.claude/CLAUDE.md"
if vflow apply --apply > "$T/failure-output" 2>&1; then fail 'recovery accepted a file changed outside vflow'; fi
grep -q 'current file differs from both journaled versions' "$T/failure-output" || fail 'unexpected recovery conflict'
mv journaled-claude "$HOME/.claude/CLAUDE.md"
vflow apply --apply >/dev/null
vflow uninstall --apply >/dev/null
[ ! -e "$HOME/.claude/CLAUDE.md" ] || fail 'interrupted apply lost its latest ownership record'
mkdir "$VFLOW_STATE_DIR/writers/$$-live-fixture"
if vflow apply --apply > "$T/failure-output" 2>&1; then fail 'apply accepted a concurrent writer'; fi
grep -q 'Another vflow process is updating' "$T/failure-output" || fail 'unexpected writer conflict'
rmdir "$VFLOW_STATE_DIR/writers/$$-live-fixture"
echo 'PASS malformed config preservation and interrupted apply recovery'

printf '%s\n' '{"options":{"git_hooks_scope":"global"}}' > "$T/global.json"
if vflow apply --apply --profile "$T/global.json" > "$T/global-output" 2>&1; then fail 'global hook scope was accepted'; fi
grep -q 'git_hooks_scope must be "repo"' "$T/global-output" || fail 'unexpected global scope error'
git -C "$G" config core.hooksPath custom-hooks
if vflow apply --apply --repo "$G" > "$T/hook-output" 2>&1; then fail 'custom hook path was accepted'; fi
grep -q 'core.hooksPath is configured' "$T/hook-output" || fail 'unexpected custom hook path error'
[ ! -e "$G/custom-hooks" ] && [ ! -e "$G/.git/hooks/pre-push" ] || fail 'hook written with custom path'
git -C "$G" config --unset core.hooksPath
if GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=custom-hooks vflow apply --repo "$G" > "$T/hook-output" 2>&1; then
  fail 'effective Git hook override was accepted'
fi
grep -q 'core.hooksPath is configured' "$T/hook-output" || fail 'unexpected effective hook path error'
cp "$PKG/rules/git/pre-commit" "$G/.git/hooks/pre-commit"
chmod 644 "$G/.git/hooks/pre-commit"
vflow apply --repo "$G" > "$T/hook-plan"
grep -F 'conflict git:pre-commit:' "$T/hook-plan" >/dev/null || fail 'non-executable hook treated as installed'
# The symmetry fixture intentionally left a preexisting, unowned rules file.
rm "$RULES"
vflow apply --apply --force --repo "$G" >/dev/null
git -C "$G" config core.hooksPath custom-hooks
expect_incomplete disable network_ask --apply
for hook in pre-commit pre-push; do
  grep -q "conflict git:$hook:.*core.hooksPath is configured" "$T/incomplete-output" || fail "missing remembered override conflict: $hook"
  [ -x "$G/.git/hooks/$hook" ] || fail "remembered override changed $hook"
done
if grep -q 'Bash(curl \*)' "$CLAUDE"; then fail 'hook override blocked independent Claude changes'; fi
grep -q 'disabled: enforce.network_ask = false' "$RULES" || fail 'hook override blocked independent Codex changes'
grep -F '"git","push"' "$RULES" | grep -q 'decision="forbidden"' || fail 'hook override removed the Codex release rule'
expect_incomplete uninstall --apply
grep -q 'conflict git:pre-push:.*core.hooksPath is configured' "$T/incomplete-output" || fail 'uninstall did not report the remembered override'
[ ! -e "$RULES" ] || fail 'hook override blocked independent uninstall'
[ -x "$G/.git/hooks/pre-push" ] && [ ! -e "$G/custom-hooks" ] || fail 'uninstall touched the overridden hooks'
git -C "$G" config --unset core.hooksPath
vflow enable network_ask --apply >/dev/null
echo 'PASS remembered hook override conflicts retain ownership and do not block other enforcement'
mv "$G" "$T/offline-repo"
expect_incomplete disable network_ask --apply
grep -q 'checkout unavailable' "$T/incomplete-output" || fail 'unavailable checkout was not reported'
if grep -q 'Bash(curl \*)' "$CLAUDE"; then fail 'unavailable checkout blocked independent apply'; fi
expect_incomplete uninstall --apply
grep -q 'checkout unavailable' "$T/incomplete-output" || fail 'uninstall did not report unavailable checkout'
[ ! -e "$G" ] || fail 'vflow recreated the unavailable checkout'
mv "$T/offline-repo" "$G"
[ -x "$G/.git/hooks/pre-push" ] || fail 'unrelated toggle removed a remembered repo hook'
[ -x "$G/.git/hooks/pre-commit" ] || fail 'replaced hook is not executable'
[ ! -e "$HOME/.gitconfig" ] || fail 'global git config was written'
printf 'safe\n' > "$G/safe.txt"
git -C "$G" add safe.txt
git -C "$G" commit -qm benign
printf '%s%s\n' 'AKIA' 'ABCDEFGHIJKLMNOP' > "$G/fixture.txt"
git -C "$G" add fixture.txt
if git -C "$G" commit -qm fixture 2> "$T/hook-output"; then fail 'secret-like fixture was committed'; fi
grep -q 'staged diff contains something' "$T/hook-output" || fail 'wrong pre-commit rejection'
git -C "$G" reset -q
EMPTY_BLOB=$(git -C "$G" hash-object -w --stdin </dev/null)
git -C "$G" update-index --add --cacheinfo "100644,$EMPTY_BLOB,.env"
if git -C "$G" commit -qm fixture 2> "$T/hook-output"; then fail 'environment file was committed'; fi
grep -q 'staged file(s) look like secrets' "$T/hook-output" || fail 'wrong filename rejection'
node - "$G/.git/hooks/pre-push" <<'JS'
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const result = spawnSync('/bin/sh', [process.argv[2], 'remote-sentinel', 'address-sentinel'], { detached: true, input: '', encoding: 'utf8', timeout: 5000 });
assert.equal(result.status, 1, result.error?.message);
assert.match(result.stderr, /Refusing \(no terminal\)/);
assert.doesNotMatch(result.stderr, /sentinel/);
JS
vflow uninstall --apply >/dev/null
cmp "$PKG/rules/git/pre-commit" "$G/.git/hooks/pre-commit" || fail 'preexisting hook was not restored'
[ ! -x "$G/.git/hooks/pre-commit" ] || fail 'preexisting hook mode was not restored'
[ ! -e "$G/.git/hooks/pre-push" ] || fail 'created pre-push hook left'
echo 'PASS per-repo hooks, unavailable checkout recovery, staged-secret guard, and pre-push without a terminal'

HOOK="$G/.git/hooks/pre-commit"
printf '%s\n' '#!/bin/sh' '# synthetic original' 'exit 0' > "$HOOK"
cp "$HOOK" original-hook
vflow apply --apply --force --repo "$G" >/dev/null
BACKUP=$(node -e 'const s = require(process.argv[1]); console.log(Object.values(s.artifacts).find(r => r.path === process.argv[2]).restore)' "$VFLOW_STATE_DIR/state.json" "$HOOK")
printf '%s\n' 'corrupted fixture' > "$BACKUP"
if vflow uninstall --apply > "$T/hook-output" 2>&1; then fail 'corrupt backup was restored'; fi
grep -q 'backup integrity check failed' "$T/hook-output" || fail 'unexpected backup integrity error'
cmp "$PKG/rules/git/pre-commit" "$HOOK" || fail 'corrupt backup changed the managed hook'
cp original-hook "$BACKUP"
cp "$VFLOW_STATE_DIR/state.json" signed-state.json
node - "$VFLOW_STATE_DIR/state.json" "$HOOK" <<'JS'
const fs = require('node:fs');
const [state, hook] = process.argv.slice(2);
const s = JSON.parse(fs.readFileSync(state));
delete Object.values(s.artifacts).find(r => r.path === hook).restoreSha;
fs.writeFileSync(state, JSON.stringify(s));
JS
if vflow uninstall --apply > "$T/hook-output" 2>&1; then fail 'legacy backup without a digest was restored'; fi
grep -q 'no verifiable backup' "$T/hook-output" || fail 'unexpected legacy backup error'
cmp "$PKG/rules/git/pre-commit" "$HOOK" || fail 'unsigned backup changed the managed hook'
mv signed-state.json "$VFLOW_STATE_DIR/state.json"
node - "$T/interrupt.cjs" "$PKG/bin/vflow.mjs" "$HOOK" <<'JS'
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const [fixture, cli, hook] = process.argv.slice(2);
const result = spawnSync(process.execPath, ['--require', fixture, cli, 'uninstall', '--apply'], {
  env: { ...process.env, INTERRUPT: 'kill', RESTORED_HOOK: hook }, timeout: 5000,
});
assert.equal(result.signal, 'SIGKILL');
JS
cmp original-hook "$HOOK" || fail 'restored bytes did not match the original backup'
[ ! -x "$HOOK" ] || fail 'restored hook lost original mode'
cp "$VFLOW_STATE_DIR/state.json" pending-state.json
mv "$G" "$T/offline-repo"
if vflow uninstall --apply > "$T/hook-output" 2>&1; then fail 'recovered a hook operation while its checkout was offline'; fi
grep -q 'Cannot recover interrupted change.*checkout unavailable' "$T/hook-output" || fail 'unexpected offline recovery error'
cmp pending-state.json "$VFLOW_STATE_DIR/state.json" || fail 'offline recovery changed the hook journal'
mv "$T/offline-repo" "$G"
vflow uninstall --apply >/dev/null
cmp original-hook "$HOOK" || fail 'uninstall retry changed the restored hook'
[ ! -e "$G/.git/hooks/pre-push" ] || fail 'interrupted uninstall left the pre-push hook'
echo 'PASS verified backup restore and interrupted uninstall recovery'

printf '#!/bin/sh\n# original \377\nexit 0\n' > "$HOOK"
chmod 751 "$HOOK"
cp "$HOOK" original-hook
vflow apply --apply --force --repo "$G" >/dev/null
BACKUP=$(node -e 'const s = require(process.argv[1]); console.log(Object.values(s.artifacts).find(r => r.path === process.argv[2]).restore)' "$VFLOW_STATE_DIR/state.json" "$HOOK")
mv "$HOOK" "$T/managed-hook"
printf '%s\n' 'corrupted fixture' > "$BACKUP"
expect_incomplete uninstall --apply
grep -q 'backup integrity check failed' "$T/incomplete-output" || fail 'absent hook did not report its corrupt backup'
[ ! -e "$HOOK" ] || fail 'absent hook was recreated from a corrupt backup'
cp original-hook "$BACKUP"
vflow uninstall --apply >/dev/null
cmp original-hook "$HOOK" || fail 'uninstall retry did not restore the absent hook bytes'
node -e 'require("node:assert/strict").equal(require("node:fs").statSync(process.argv[1]).mode & 0o777, 0o751)' "$HOOK"
echo 'PASS absent managed hook conflict and verified restore on retry'

rm "$USER_CONFIG"
guard() { node "$PKG/hooks/guard.mjs"; }
printf '%s\n' '{"tool_name":"Bash","tool_input":{"command":"git push approval-sentinel"}}' | guard > "$T/guard-output"
grep -q '"permissionDecision":"ask"' "$T/guard-output" || fail 'release approval missing'
if grep -q 'approval-sentinel' "$T/guard-output"; then fail 'guard printed a raw command argument'; fi
printf '%s\n' '{"tool_name":"Bash","tool_input":{"command":"git push && cat .env"}}' | guard | grep -q '"permissionDecision":"deny"'
printf '%s\n' '{"tool_name":"Bash","tool_input":{"command":"npm install example"}}' | guard | grep -q '"permissionDecision":"ask"'
printf '%s\n' '{"tool_name":"Read","tool_input":{"file_path":".env"}}' | guard | grep -q '"permissionDecision":"deny"'
mkfifo "$USER_CONFIG" "$T/vflow.config.json" "$T/override.json"
printf '%s\n' '{"cwd":".","tool_name":"Read","tool_input":{"file_path":".env"}}' |
  VFLOW_CONFIG="$T/override.json" run_with_timeout "$PKG/hooks/guard.mjs" > "$T/guard-output"
grep -q '"permissionDecision":"deny"' "$T/guard-output" || fail 'config FIFOs prevented a guard denial'
rm "$USER_CONFIG" "$T/vflow.config.json" "$T/override.json"
echo 'PASS timed guard decision with user, project, and override config FIFOs'
printf '%s\n' '{"options":{"release_decision_claude":"deny"}}' > "$USER_CONFIG"
printf '%s\n' '{"options":{"extra_release_commands":[42]}}' > "$T/vflow.config.json"
printf '%s\n' '{"enforce":{"network_ask":"false"},"options":{"extra_release_commands":42,"release_decision_claude":null}}' > "$T/override.json"
for policy in release network; do
  case "$policy" in
    release) command='git push'; decision=deny; reason='release command' ;;
    network) command='npm install example'; decision=ask; reason='downloads from the network' ;;
  esac
  printf '{"cwd":".","tool_name":"Bash","tool_input":{"command":"%s"}}\n' "$command" |
    VFLOW_CONFIG="$T/override.json" guard > "$T/guard-output" 2> "$T/guard-warnings"
  node -e '
    const [file, decision, reason] = process.argv.slice(1);
    const out = JSON.parse(require("node:fs").readFileSync(file, "utf8")).hookSpecificOutput;
    const assert = require("node:assert/strict");
    assert.equal(out.permissionDecision, decision);
    assert.ok(out.permissionDecisionReason.includes(reason));
  ' "$T/guard-output" "$decision" "$reason"
  grep -q 'warning: ignoring project options.extra_release_commands' "$T/guard-warnings" || fail 'missing project config warning'
  grep -q 'warning: ignoring VFLOW_CONFIG options.extra_release_commands' "$T/guard-warnings" || fail 'missing override config warning'
done
rm "$USER_CONFIG" "$T/vflow.config.json" "$T/override.json"
echo 'PASS invalid guard config retains structured release and network decisions'
mkdir -p 'plugin space/hooks'
cp "$PKG/hooks/guard.mjs" 'plugin space/hooks/guard.mjs'
cp "$PKG/command-policy.mjs" 'plugin space/command-policy.mjs'
cp "$PKG/read-regular.mjs" 'plugin space/read-regular.mjs'
printf '%s\n' '{"enforce":{"network_ask":false}}' > 'plugin space/vflow.config.json'
unset CLAUDE_PLUGIN_ROOT
printf '%s\n' '{"tool_name":"Read","tool_input":{"file_path":".env"}}' | node 'plugin space/hooks/guard.mjs' | grep -q '"permissionDecision":"deny"'
printf '%s\n' '{"tool_name":"Bash","tool_input":{"command":"npm install example"}}' | node 'plugin space/hooks/guard.mjs' > "$T/guard-output"
[ ! -s "$T/guard-output" ] || fail 'guard did not read config from the plugin path with spaces'
echo 'PASS PreToolUse hook decisions'
echo 'PASS smoke'
