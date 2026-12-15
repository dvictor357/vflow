# vflow user guide

Start with the [quickstart](../README.md#quickstart). The [nine SOP rules](../plugins/vflow/core/SOP-core.md) are the source of truth; this guide explains setup and how to use them.

## Run a task

1. Invoke `vflow-mode`. The Engineer and Owner agree on the coding agent, risk tier, and acceptance checks. Draft a [blueprint](../plugins/vflow/templates/blueprint.md). T2 and T3 drafts get independent review before Owner approval. No code until the Owner approves.
2. After implementation, send the exact diff or commit range, blueprint, and acceptance checks to a fresh, read-only reviewer. No author conversation. Use a non-fast model, at least high effort, with model and effort both at least as strong as the Engineer and one stronger. Fix findings or get the Owner to accept them explicitly. Behavior-changing fixes need fresh review.
3. Run offline QA and capture real output, including checks not run. The cap is three fix loops. Prepare a release only when asked; review and QA are not permission to release. See the [filled T2 walkthrough](../examples/t2-cli-json/README.md) for an example.

Keep lasting designs in `docs/` and working reports under an ignored `.claude/` unless your repo says otherwise. Copy the shipped [templates](../plugins/vflow/templates/). In the decision log, replace the sample row and keep its tab-separated header.

### Shared tracker

For a sprint worked by more than one agent, or a release the next session must see without the chat, follow [vflow-board](../plugins/vflow/skills/vflow-board/SKILL.md). GitHub uses one private Project. GitLab has no Projects equivalent: the same flow is an issue board, milestone, and labels on the repository. Creating or editing either one waits for the Owner. Reading it does not.

## Enforcement setup

Run CLI commands from the source checkout with Node.js 18+. The CLI uses the current directory for project config.

```sh
node plugins/vflow/bin/vflow.mjs --help
node plugins/vflow/bin/vflow.mjs status
node plugins/vflow/bin/vflow.mjs doctor
node plugins/vflow/bin/vflow.mjs install
```

`status` shows effective settings and proposed changes. `doctor` checks for local artifacts; it does not prove a harness loaded them. `install` and its alias `apply` preview by default. Neither plugin installation nor a CLI preview writes CLI-managed enforcement.

The [bundled config](../plugins/vflow/vflow.config.json) enables Claude permissions and the plugin's guard, Codex command rules, OMP sticky rules, and the secret, network, and Git hook safeguards. Claude, Codex, and OMP are all CLI targets by default. The optional Codex workspace network toggle is off by default. Git hooks are per repo; the default repo list is empty.

To preview **only** Claude settings and instructions on a fresh setup, save this as `claude-only.json` in the checkout:

```json
{
  "targets": { "claude": true, "codex": false, "omp": false, "git": false }
}
```

```sh
node plugins/vflow/bin/vflow.mjs install --profile claude-only.json
```

On an existing vflow setup, reducing targets can plan removals of managed files. Inspect the preview first. Once you approve that plan, `--apply` writes the selected files:

```sh
node plugins/vflow/bin/vflow.mjs install --profile claude-only.json --apply
```

Supply the same profile again for later CLI commands that use config. A profile argument does not persist settings or configure the plugin guard separately. To include a repo's Git hooks, leave the Git target on and select the checkout via `--repo <path>` or `options.git_repos`. The checkout needs a real `.git/` directory and no effective `core.hooksPath` override. The CLI remembers explicitly selected repositories until uninstall.

If you already use npm, the local package also supplies a `vflow` bin. From the repo root, this uses the local path, not a published package:

```sh
npx --offline --yes --package=./plugins/vflow vflow --help
```

### Settings and recovery

- Config precedence, lowest first: bundled defaults, `$XDG_CONFIG_HOME/vflow/config.json` (default `~/.config/vflow/config.json`), project `vflow.config.json`, then `--profile`. Unreadable or non-regular optional config files are ignored. `enable` and `disable` preview boolean changes; `--apply` writes the user override and reconciles.
- Claude permissions and the plugin guard can ask about covered release and network commands and deny covered secret access. Generated Codex rules forbid covered release commands such as `git push`, ask about covered network commands, and prompt for PR creation and comments. These are literal command and path policies, not a sandbox. Runtime shell expansions and aliases may change what actually runs. The optional Codex workspace network toggle edits only an unambiguous boolean assignment in the actual sandbox table.
- Conflicting whole files are not overwritten by default. Existing symlinks and other non-regular managed paths are conflicts even with `--force`. Apply can complete independent changes and exit `3` if conflicts or manual steps remain. If a managed checkout is unavailable or its hook path changed, restore the checkout or the default hook path before retrying.
- The CLI stores ownership, a recovery journal, and backups under `~/.local/state/vflow/` by default. Invalid ownership state stops reconciliation. For an interrupted write, rerun the intended command with `--apply`; if recovery reports a file that matches neither recorded version, inspect that file before continuing.
- To undo CLI changes, preview `node plugins/vflow/bin/vflow.mjs uninstall`, then use `node plugins/vflow/bin/vflow.mjs uninstall --apply` if you approve. vflow removes owned artifacts and restores overwritten files only when it can verify the recorded backup and the managed path has not been replaced by an unrelated change. Plugin removal is a separate harness operation.

### Prepare a reviewer request

From the source checkout, print a blueprint-only brief without writing a file:

```sh
node plugins/vflow/bin/vflow.mjs review-brief --blueprint docs/blueprints/adoption-tune.md
```

For implementation review, add `--range <base..head>` with the actual committed range and repeat `--accept '<command>'` for relevant checks. The brief lists paths and scope; it does not launch the Reviewer. `--out` names the request file; writing it requires `--apply`.

## FAQ

**How does this differ from pstack?** vflow borrows the marketplace layout, not the larger playbook or auto-routing. It focuses on the approval, review, QA, and release gates. Use other skill packs alongside it if useful; their autonomy does not override those gates.

**Why isn't the plugin enough for enforcement?** A harness can load the plugin's skills and the declared Claude guard without reconciling files outside its plugin directory. The CLI separately previews and, with approval, manages the persistent instructions, permissions, rules, and hooks. Check both layers before relying on them.

**How much more does the reviewer cost?** Budget a separate model pass over the blueprint, diff, and acceptance checks, plus its tool output and report. T2 and T3 also review the draft, and behavior-changing fixes can require another pass. Cost varies with model and artifact size. Keep diffs focused and omit conversation history; there is no measured percentage for vflow.

## Compatibility

Offline tests cover the guard decision code and generated artifacts, not a live harness install. See the [original verification notes](blueprint.md#9-unverified-pstack--harness-details) for the full boundary.

| Harness | Setup and verification |
| --- | --- |
| Claude Code | [Quickstart](../README.md#quickstart). Ships a marketplace, shared skills, reviewer, and `PreToolUse` declaration. Live plugin loading, exact reviewer namespace, and auto-mode permissions are unverified. |
| Codex | [Quickstart](../README.md#quickstart). Ships a marketplace and skills; the CLI can write command rules. Live loading, policy evaluation, and hook trust are unverified. The shipped guard is declared for Claude Code. |
| OMP | Supported with manual setup. Use the shared skills and [OMP example fragment](../plugins/vflow/rules/omp/config.fragment.yml); set `@review` by hand. CLI management of the sticky instructions and reviewer file is covered offline. Marketplace discovery and live model-role loading are unverified. |
| Cursor | Unverified. Shared skills and the `/interrogate` route are described in the [review skill](../plugins/vflow/skills/vflow-review/SKILL.md), where available. Third-party install and catalog loading are unverified. |
| Grok Bot | Unverified. The shipped manifest points to shared skills and a reviewer directory. Invoke `vflow-mode` explicitly if loaded; third-party install and live agent discovery are unverified. |
