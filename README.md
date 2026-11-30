# vflow 2.0.0

vflow stands for **Victor's Flow**. It packages Agentic Engineering SOP v2 as shared skills, an independent reviewer, and an enforcement CLI. The workflow starts with an Owner-approved blueprint and requires review and QA before a release can be approved.

```text
.claude-plugin/marketplace.json       Claude Code marketplace
.agents/plugins/marketplace.json     Codex marketplace
plugins/vflow/
  .{claude,codex,grok}-plugin/       plugin manifests
  agents/ and grok-agents/           reviewer definitions
  core/ and skills/                  SOP rules and workflow
  bin/ hooks/ rules/ templates/      CLI, enforcement, and templates
  profiles/ tests/                   example profile and offline smoke test
docs/blueprint.md                    design and verification limits
```

## Harness setup

Run these marketplace commands once the distribution repo is public. Adding a plugin loads the skills and any harness-supported agent or hook declarations. The CLI manages enforcement files separately.

**Claude Code**

```text
/plugin marketplace add dvictor357/vflow
/plugin install vflow@vflow
```

Start with `/vflow:vflow-mode`. The reviewer manifest selects Opus at high effort. Claude's exact reviewer namespace, validator behavior, and auto-discovery without explicit fields are unverified.

**Codex**

```sh
codex plugin marketplace add dvictor357/vflow --ref main
codex plugin add vflow@vflow
```

Start with `$vflow:vflow-mode`. The local marketplace loader and the hook-trust workflow are unverified. The shipped PreToolUse guard is declared in the Claude Code manifest.

**OMP** uses the shared skills and the reviewer definition in [rules/omp](plugins/vflow/rules/omp/). Merge the example fragment by hand to set `@review`. The CLI can manage the sticky rule text and reviewer file through explicit apply. OMP marketplace discovery and model-role loading are unverified.

**Cursor** uses the shared skills. The review skill documents the `/interrogate` route where available. The official catalog layout and third-party `/add-plugin` path are unverified.

**Grok Bot** has a plugin manifest pointing at the shared skills and the `grok-agents/` reviewer directory. Invoke `vflow-mode` explicitly. Third-party installation, agent discovery, and discovery without the manifest are unverified.

## CLI

Run with Node.js 18 or newer from the repo root. The bundled CLI uses the Node.js standard library. The smoke test also uses Bash and Git.

```sh
node plugins/vflow/bin/vflow.mjs status
node plugins/vflow/bin/vflow.mjs doctor
node plugins/vflow/bin/vflow.mjs install
node plugins/vflow/bin/vflow.mjs enable secret_guard
node plugins/vflow/bin/vflow.mjs disable network_ask
node plugins/vflow/bin/vflow.mjs uninstall
node plugins/vflow/bin/vflow.mjs review-brief --blueprint docs/blueprint.md
node plugins/vflow/bin/vflow.mjs review-brief --blueprint docs/blueprint.md --range HEAD~1..HEAD --out request.md
bash plugins/vflow/tests/smoke.sh
```

`status` shows effective toggles and pending changes. `doctor` reports missing components on a fresh setup. `install` and its alias `apply` show the plan. `enable` and `disable` preview a user config change. `review-brief` prints a blueprint-only request unless you supply `--range` for an implementation review. Add `--apply` to a write-capable command to authorize local writes. This also applies when `review-brief` has an `--out` path.

For a later, separately authorized setup, use `install --apply --repo <checkout>` to include a repo's hooks. A checkout must have an ordinary `.git/` directory. The CLI refuses hook setup when Git's effective `core.hooksPath` is configured. The CLI remembers explicitly selected checkouts until uninstall. Configured `options.git_repos` also select checkouts.

An unavailable checkout or one that gains a `core.hooksPath` override keeps its hook ownership records and backup references. Restore the checkout at the same path or restore Git's default hooks path, then rerun the command. Managed paths may be absent or regular files. Symlinks and other file types are conflicts, including with `--force`.

Existing whole files surface as conflicts unless they match or you explicitly pass `--force`. `uninstall --apply` removes managed artifacts and restores overwritten files when the current copy still matches and the backup passes SHA-256 verification. Missing, damaged, or older backups without a saved digest leave the managed file and its ownership record in place. Applying commands complete independent changes and return exit status `3` when conflicts or required manual steps leave the operation incomplete.

The optional Codex sandbox toggle changes only an unambiguous boolean `network_access` assignment in the actual `[sandbox_workspace_write]` table. If the CLI cannot identify that assignment safely, it reports a manual step and leaves the TOML file and any existing ownership record untouched.

The CLI keeps its state, interruption journal, and backups under `~/.local/state/vflow/`. If a process stops during a change, rerun the command with `--apply`. The CLI checks the file against the journal before continuing. If the file matches neither recorded version, the CLI reports its path for inspection. Dry runs leave the journal untouched.

Unreadable, invalid, or non-regular `state.json` stops reconciliation instead of starting with empty ownership.

## Enforcement and review

The bundled defaults are in [vflow.config.json](plugins/vflow/vflow.config.json). Overrides load from the user config under `$XDG_CONFIG_HOME/vflow/config.json` (default `~/.config/vflow/config.json`), then from the project `vflow.config.json`, and then from an explicitly supplied CLI `--profile`. The [example profile](plugins/vflow/profiles/example-profile.json) is opt-in.

Unreadable or non-regular optional config files are ignored. The guard also ignores non-regular configs from its explicit `VFLOW_CONFIG` override.

The Claude guard and generated Codex rules share the same literal command prefixes. The Claude guard inspects quoted words, command chains and nested shell commands without running the shell. It treats quoted here-document bodies as data unless it detects a literal shell reading them as commands, then continues inspecting the surrounding command. Runtime expansions and aliases can change what the shell eventually executes.

| Default | Settings |
| --- | --- |
| On | `enforce.secret_guard`, `enforce.network_ask`, `enforce.claude_permissions`, `enforce.claude_guard_hook`, `enforce.codex_forbidden_rules`, `enforce.git_pre_push`, `enforce.omp_sticky_rules` |
| Off | `options.codex_sandbox_network_off` |
| Per repo | `options.git_hooks_scope` is `repo`; `options.git_repos` starts empty |
| Codex release policy | `forbidden` for `git push`, covered deploy/publish commands, PR merges, and release creation; `prompt` for `gh pr create` and `gh pr comment` |

`vflow-mode` routes work through `vflow-blueprint`, implementation, `vflow-review`, `vflow-qa`, and `vflow-retro`. Use `vflow-deploy` to prepare an Owner-requested release. The human runs the release commands. Ask before network downloads and keep secrets out of inputs and commits.

The `vflow-reviewer` receives only the blueprint, diff, acceptance checks, and other review artifacts in a fresh context. Use at least high effort and a non-fast model. Match or exceed the Engineer in both dimensions and exceed the Engineer in at least one. If no available agent meets the threshold, ask the Owner to arrange a qualified independent review. The config ranks the Claude family from Haiku to Sonnet to Opus and separately ranks GPT-6.2 Sol below GPT-6.2 Astra for GPT-based reviewers, including OMP. The ranks guide model selection within each family.

Offline smoke tests use a temporary home and checkout. Real plugin installations, interactive push approval, Codex policy loading, Claude auto-mode permissions, and harness-specific review commands still require verification. See [the blueprint](docs/blueprint.md#9-unverified-pstack--harness-details).

## License

MIT, copyright Lux Veritas Aeternum.
