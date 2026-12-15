# vflow 2.1.0

**Gates beat autonomy.** Victor's Flow is for developers who want coding agents to build without letting them approve their own work. You approve the blueprint. A fresh reviewer checks the diff. The Engineer shows real QA output. Release stays your call.

[See a complete fictional T2 walkthrough](examples/t2-cli-json/README.md) or [run the offline proof](#offline-proof).

## Quickstart

**Claude Code** (in the Claude Code session):

```text
/plugin marketplace add dvictor357/vflow
/plugin install vflow@vflow
```

**Codex** (in your terminal):

```sh
codex plugin marketplace add dvictor357/vflow --ref main
codex plugin add vflow@vflow
```

See [Compatibility](docs/user-guide.md#compatibility) for OMP, Cursor, Grok Bot, and live harness verification limits.

## Claude Code context footprint

**Six skills, one reviewer, and one guard hook add about 354 tokens per session** before you invoke anything. Claude Code loads the rest of each skill or agent when you use it.

| Component | Always-on tokens | Extra tokens per invocation |
|---|---:|---:|
| `vflow-mode` | ~70 | ~350 |
| `vflow-blueprint` | ~40 | ~210 |
| `vflow-review` | ~60 | ~860 |
| `vflow-qa` | ~30 | ~260 |
| `vflow-deploy` | ~50 | ~250 |
| `vflow-retro` | ~50 | ~140 |
| `vflow-reviewer` | ~60 | ~370 |
| `PreToolUse` hook (runs outside the model) | 0 | 0 |
| **Total if each runs once** | **~354** | **~2,440** |

```text
Always on   ███░░░░░░░░░░░░░░░░░░░░  13%
On demand   █████████████████████░░░  87%
```

The split assumes one invocation of each component. It's a breakdown of plugin context, not a measure of token savings or total task usage. Repeated invocations, model responses, tool output, and separate SOP instructions can add more.

Estimates from Claude Code CLI 2.1.346 for vflow 2.0.0. The CLI rounds individual rows separately. To check your installation, run `claude plugin details vflow@vflow`. `vflow-board` was added after that measurement, so this table does not include it.

## First five minutes

1. Start with `/vflow:vflow-mode` in Claude Code or `$vflow:vflow-mode` in Codex. Give it one small task. Ask for a blueprint and stop before code until you approve it.
2. To preview enforcement, use Node.js 18+ and the source checkout. From a terminal, clone the repository if you do not already have it:

   ```sh
   git clone https://github.com/dvictor357/vflow.git
   cd vflow
   node plugins/vflow/bin/vflow.mjs install
   ```

   Already in the checkout? Run just the last command from its root. Look for `Plan (dry run; add --apply to write):`.
3. Read the plan before deciding whether to apply it. Plugin installation loads harness components where supported; it does **not** apply the CLI-managed files. The default CLI plan covers Claude Code, Codex, and OMP. See [enforcement setup](docs/user-guide.md#enforcement-setup) to target just your harness and apply or undo changes explicitly.

## What the CLI enforces

With explicit `--apply`, vflow can install SOP instruction blocks, Claude permissions, Codex command rules, and OMP instructions and a reviewer definition. On selected Git checkouts it can install a staged-secret check and a push confirmation hook. The Claude plugin separately declares a `PreToolUse` guard for covered commands and paths. These guardrails do not approve blueprints, judge reviews, or make release decisions for you.

Run `node plugins/vflow/bin/vflow.mjs --help` from the checkout for commands. The [user guide and FAQ](docs/user-guide.md) explain what is covered, how to narrow the plan, and how to recover from conflicts.

## Offline proof

From the source checkout, with Node.js 18+, Bash, and Git:

```sh
bash plugins/vflow/tests/smoke.sh
```

The suite uses a disposable home and Git checkout with no network calls. It checks the CLI write boundary, policy and hook decisions, and verified rollback. A complete run ends with `PASS smoke`. This proves fixture behavior, not live marketplace loading or interactive approvals.

On macOS, if `TMPDIR` ends in `/`, use `TMPDIR="${TMPDIR%/}" bash plugins/vflow/tests/smoke.sh` to avoid a fixture path mismatch.

## Owner and license

Dimas Victor / Victor's Flow. [Work with me](https://x.com/dvictor3579) if you'd like hands-on help setting up vflow.

[MIT license](LICENSE).
