# vflow plugin blueprint

Approved design for vflow 2.0.0.

**Goal.** Turn the Agentic Engineering SOP v2 package into a public, installable plugin named **vflow**, laid out like pstack (marketplace at the repo root, plugin in `plugins/vflow/`), for Claude Code, Codex, OMP, Cursor, and Grok Bot. The local build and any later release are separate tasks.

**Roles.** The **Owner** approves blueprints and every release action. The **Engineer** builds. The **Reviewer** is a separate fresh agent.

**Sources.** Source: the supplied SOP v2 package. The separate SOP and design documents were optional inputs. pstack format checked against [ericlitman/open-pstack](https://github.com/ericlitman/open-pstack) v1.21.0 raw manifests and `docs/reference.md`, plus the Cursor plugins README install line. Official `cursor/plugins` tree and live Grok/Cursor install paths were not cloned or tested. Unverified items are marked **(unverified)**.

## 1. Naming

| Thing | Name |
|---|---|
| Public GitHub repo | `vflow` (see the README for the distribution path) |
| Marketplace id (Claude + Codex) | `vflow` (repo and marketplace share the name) |
| Plugin id | `vflow` |
| Display name | vflow |
| Entry skill | `vflow-mode` (invoked as `/vflow:vflow-mode`, `vflow:vflow-mode`, or `$vflow:vflow-mode`) |
| Other skills | `vflow-blueprint`, `vflow-review`, `vflow-qa`, `vflow-deploy`, `vflow-retro` |
| Reviewer agent | `vflow-reviewer` (Claude namespace likely `vflow:vflow-reviewer`, **unverified**) |
| CLI | `vflow` (`plugins/vflow/bin/vflow.mjs`). Do not keep a `sop` alias unless the Owner asks later. |
| Config | `vflow.config.json` (renamed same schema and toggles as the source package) |
| License | MIT, copyright holder `Lux Veritas Aeternum` |
| First version | `2.0.0` (SOP v2, drop the `-draft.1` suffix) |

Keep prose generic. The README install commands and Claude manifest URLs identify the intended distribution repository. No personal emails, home paths, tokens, or private project names. `profiles/example-profile.json` stays an obvious example and is never applied unless `--profile` is passed.

## 2. Plugin layout (pstack-style)

Target repository tree:

```
.
├── .claude-plugin/marketplace.json    # Claude Code marketplace; plugins[].source = "./plugins/vflow"
├── .agents/plugins/marketplace.json   # Codex marketplace; source = {source:"local", path:"./plugins/vflow"}
├── plugins/vflow/                     # the plugin itself
│   ├── .claude-plugin/plugin.json
│   ├── .codex-plugin/plugin.json
│   ├── .grok-plugin/plugin.json
│   ├── vflow.config.json
│   ├── core/SOP-core.md
│   ├── skills/
│   │   ├── vflow-mode/SKILL.md
│   │   ├── vflow-blueprint/SKILL.md
│   │   ├── vflow-review/SKILL.md
│   │   ├── vflow-qa/SKILL.md
│   │   ├── vflow-deploy/SKILL.md
│   │   └── vflow-retro/SKILL.md
│   ├── agents/vflow-reviewer.md
│   ├── grok-agents/vflow-reviewer.md  # directory of agent files, not a file list
│   ├── hooks/hooks.json
│   ├── hooks/guard.mjs
│   ├── command-policy.mjs
│   ├── rules/{codex,claude,omp,git}/
│   ├── templates/
│   ├── profiles/example-profile.json
│   ├── bin/vflow.mjs
│   └── tests/smoke.sh
├── docs/blueprint.md                  # this design (version-controlled)
├── docs/sop-v2.md                     # include if present next to the package
├── docs/plugin-design.md              # include if present; mark as the pre-rename design
├── tests/                             # optional repo-level invariant checks (layout, name sync)
├── LICENSE
├── CHANGELOG.md
├── .gitignore                         # .claude/, node_modules/, .env*, *.log
└── README.md
```

### Manifest fields (verified from open-pstack v1.21.0)

**Repo-root `.claude-plugin/marketplace.json`:** `name` (marketplace id), `owner.name`, `description`, `plugins[]` with `name`, `source` (string path `./plugins/vflow`), `description`, `version`, `author`, `homepage`, `license`, `keywords`.

**Repo-root `.agents/plugins/marketplace.json`:** `name`, optional `interface.displayName`, `plugins[]` with `name`, `source: { "source": "local", "path": "./plugins/vflow" }`, `policy.installation: "AVAILABLE"`, `policy.authentication: "ON_INSTALL"`, `policy.products: ["CODEX"]`, `category: "Developer Tools"`.

**`plugins/vflow/.claude-plugin/plugin.json`:** pstack ships `name`, `displayName`, `version`, `description`, `author`, `homepage`, `repository`, `license`, `keywords` and does **not** list `skills` / `agents` / `hooks` (convention: `skills/`, `agents/`, `hooks/hooks.json` beside the manifest). vflow should keep those conventional paths **and** also declare `skills`, `agents`, and `hooks` explicitly, as the SOP package already does, so loaders that need the fields still work. If a validator rejects the extra fields, drop them and note it. **(unverified** whether Claude Code auto-discovers without the fields on the Owner's version.)

**`plugins/vflow/.codex-plugin/plugin.json`:** pstack requires `skills: "./skills/"` plus an `interface` block (`displayName`, `shortDescription`, `longDescription`, `category`, `capabilities`, `defaultPrompt`, optional `websiteURL`, `developerName`, `brandColor`, `logo`). vflow should include the same required fields. Skip `logo` / `brandColor` unless a simple asset is added. `defaultPrompt` examples: "Start a vflow blueprint for this task.", "Run the independent vflow review for this diff.", "Run the vflow QA gates."

**`plugins/vflow/.grok-plugin/plugin.json`:** pstack uses `skills: "./skills/"` and `agents: "./grok-agents/"` (a **directory**). open-pstack release notes for 1.21.0 say Grok 1.0.77 treats each `agents` list entry as a directory, so a list of file paths loaded no agents. Ship `grok-agents/` as a directory containing `vflow-reviewer.md` (a Grok-safe copy of the reviewer; do not invent a generation pipeline). Do not point `agents` at a file list.

Keep all version strings in lockstep: both marketplaces, all three plugin manifests, README, CHANGELOG.

## 3. Skill and agent mapping (from SOP package)

One shared `skills/` tree. Each skill is `skills/<name>/SKILL.md` with YAML frontmatter `name` + `description`. Use vflow names consistently in the shipped package. Keep the SOP rules and gates intact.

| Source component | vflow | Role |
|---|---|---|
| entry skill | `skills/vflow-mode` | Entry point: classify work, ask which coding agent to use, assign risk tier, route the rest |
| blueprint skill | `skills/vflow-blueprint` | Blueprint first, stop for Owner approval before code |
| review skill | `skills/vflow-review` | Independent fresh-context review, artifacts only |
| QA skill | `skills/vflow-qa` | QA with real output, offline tests, max 3 fix loops |
| deploy skill | `skills/vflow-deploy` | Controlled-deploy gate: prepares and waits; never performs the release |
| retro skill | `skills/vflow-retro` | Short retro after a task |
| reviewer agent | `agents/vflow-reviewer.md` and `grok-agents/vflow-reviewer.md` | Reviewer: default model `opus`, effort `high`, read-only tools, never a fast model |
| CLI | `bin/vflow.mjs` | CLI: `status`, `install`, `enable`, `disable`, `uninstall`, `doctor`, `review-brief`. Dry run by default; `--apply` writes |
| `hooks/guard.mjs` + `hooks.json` | same paths, PreToolUse guard | Keep the existing SOP guard (reads `vflow.config.json` at run time). Do **not** add pstack's SessionStart auto-mandate |
| `core/SOP-core.md`, `templates/`, `rules/`, `tests/smoke.sh` | keep, rename strings as needed | Same behavior |

Route in `vflow-mode`: `vflow-blueprint` → build → `vflow-review` → `vflow-qa` → `vflow-deploy` (only if the Owner asks) → `vflow-retro`.

`vflow-board` was added after this 2.0.0 design. It is not one of the six skills above. Use it when several agents share a sprint, on GitHub Projects or a GitLab issue board.

## 4. Keep vs drop

**Keep (rebrand, do not redesign):** the 9-rule SOP core; all six skills' behavior; reviewer contract (artifacts only, fresh session, not weaker than the Engineer, effort at least high); QA 3-loop cap; deploy skill that only prepares; toggleable enforcement; dry-run CLI; per-repo git hooks (never global); Codex rules (deploy / publish / `git push` = `forbidden`; `gh pr create` = `prompt`); all `enforce.*` toggles ON and `options.codex_sandbox_network_off` OFF; model rank `haiku < sonnet < opus` plus a separate GPT-6.2 family list (Sol, Astra) for OMP; backup-on-apply and uninstall symmetry, with explicitly selected hook repos remembered until uninstall; sandboxed `tests/smoke.sh` (temp HOME); secret/network guard; OMP snippet that is never auto-written into OMP's config; example profile only.

**Drop / do not copy:** the previous public package and skill names; pstack's 65 skills, principles, runner, playbooks, or SessionStart mandate; Fable / Ponytail / pstack as hard dependencies (mention them only as optional companions, as the old design did); any personal profile applied by default; global installs; writing `~/.claude`, `~/.codex`, `~/.omp`, or global git config as part of *publishing* this repo; credential or model files; a logo unless a simple new asset is added; auto-publish to any plugin marketplace.

**Adapt:** hook and CLI path strings (`CLAUDE_PLUGIN_ROOT`, the backup directory uses `vflow`); reviewer launch table in `vflow-review` (Claude agent id, `codex exec -s read-only`, OMP `vflow-reviewer` / `@review`, Cursor `/interrogate`); README install commands.

## 5. Multi-harness support

| Harness | How vflow reaches it | Install (after the public repo exists) |
|---|---|---|
| Claude Code | Root marketplace + `plugins/vflow/.claude-plugin/plugin.json`; shared skills; `agents/`; PreToolUse hook | `/plugin marketplace add dvictor357/vflow` then `/plugin install vflow@vflow` (pattern verified from open-pstack; marketplace name equals repo name here) |
| Codex | Root `.agents/plugins/marketplace.json` + `.codex-plugin/plugin.json` with `skills: "./skills/"` | `codex plugin marketplace add dvictor357/vflow --ref main` then `codex plugin add vflow@vflow` (pattern verified from open-pstack) |
| OMP | Same Claude marketplace format plus `rules/omp/` snippet and reviewer agent; CLI can write sticky instruction text when `--apply` is used on a later install task | Document the snippet merge; this package must not auto-edit OMP config. Whether OMP actually reads Claude `marketplace.json` is **unverified** (carried from the SOP design). |
| Cursor | Shared skills; review path `/interrogate` as already in the SOP review skill | Official pstack uses `/add-plugin pstack` from `cursor/plugins`. Whether a third-party repo can use `/add-plugin`, or only a PR into `cursor/plugins`, is **unverified**. Document Cursor as "shared skills; install path unverified" until proven. |
| Grok Bot | `.grok-plugin/plugin.json` + shared skills + `grok-agents/` directory | open-pstack ships this manifest and notes that pstack's SessionStart hook does not fire on Grok (users invoke the entry skill by name). The exact Grok Bot install command or catalog submission path for a third-party GitHub repo is **unverified**. Do not submit to any Grok/Cursor marketplace without Owner approval. |

Enforcement (rules, permissions, git hooks) is still installed only by `vflow` CLI with `--apply`. Merely adding the plugin or cloning the repo must write nothing.

## 6. Versioning

- Semver, starting at `2.0.0`.
- One version in: both marketplace files, all three `plugin.json` files, README, CHANGELOG.
- Git tag `v2.0.0` only after the Owner types `push` (the Engineer may mention the intended tag; do not `git push --tags` until that word).
- Later changes bump the patch/minor in all of those places in the same commit.

## 7. README outline

1. One-paragraph what it is (blueprint-first SOP as an installable plugin; gates beat autonomy).
2. Layout (short tree).
3. Install per harness (Claude Code, Codex, OMP snippet, Cursor **unverified**, Grok Bot **unverified**). State that plugin install does not write enforcement files.
4. CLI: `node plugins/vflow/bin/vflow.mjs status|install|disable|uninstall|doctor|review-brief`, default dry run, `--apply` writes, uninstall removes only what the tool added, backups under a `vflow` state dir.

   `review-brief --blueprint <path>` produces a pre-approval brief without an implementation diff. Pass `--range <base..head>` for implementation review.

   Optional config layers are read only from regular files; unreadable or non-regular ownership state stops reconciliation rather than resetting ownership.

   Applying commands serialize by state directory. Each artifact change records its before and after byte hashes and modes in `state.json` before changing the artifact. The next apply reconciles the pending record from the file on disk. Dry runs inspect the pending record without saving. Files with a verifiable backup restore their original bytes and mode. A missing or invalid backup digest prevents restoration. Hook setup refuses any effective `core.hooksPath` setting.

   An unavailable checkout or an effective `core.hooksPath` override on a known checkout preserves hook ownership and backup references. Managed files must be regular files when present. The optional Codex sandbox toggle edits or restores only an unambiguous boolean in the actual sandbox table; otherwise it leaves the file and any ownership record untouched. Applying commands report unresolved conflicts and manual steps with exit status `3` and complete independent changes. A journal that cannot be recovered pauses subsequent changes until the recorded checkout is available again or the file can be reconciled.
5. Toggle list, including the default exception `codex_sandbox_network_off=false`.
6. Skills and the happy-path route, plus the reviewer default (`opus` / `high`) and model ranks (Claude family + GPT-6.2 Sol/Astra for OMP).
7. Safety: no secrets, no global git hooks, no push/deploy/publish without the Owner, tests offline, ask before network downloads.
8. License (MIT, Lux Veritas Aeternum) and generic authorship.

## 8. Publish steps (human-gated)

1. Build locally from this blueprint and the SOP package.
2. Offline tests + genericity/secret scan + independent `codex exec -s read-only` review.
3. Final gate: tree, test output, `gh auth status`. Stop.
4. Only when the Owner types `push`: `gh repo create vflow --public --source . --push` after verifying the authenticated account matches the distribution path in the README. If the name is taken, propose another and wait.
5. **Stop again.** Do not run `/plugin marketplace add` against a public catalog, do not PR into `cursor/plugins`, and do not submit to any Claude / Codex / Grok / Cursor marketplace, until the Owner approves that exact action. The public GitHub repo is the distribution source; users can add it as a marketplace themselves.

## 9. Unverified pstack / harness details

Mark these in README and in the build report if they remain untested:

1. Official `cursor/plugins` pstack layout and `plugin.json` fields (this pass used open-pstack, not a clone of `cursor/plugins`).
2. Whether third-party Cursor install works via `/add-plugin` or only via the official Cursor plugin repo.
3. Grok Bot install command / UI / catalog path for a custom `.grok-plugin` from GitHub.
4. Whether Grok Bot loads skills from convention alone if `.grok-plugin/plugin.json` is missing.
5. Whether OMP reads Claude `marketplace.json`.
6. Whether Claude Code auto-discovers `skills/`, `agents/`, and `hooks/` when `plugin.json` omits those fields (pstack omits them; the SOP package declares them).
7. Exact Claude agent namespace (`vflow:vflow-reviewer` vs other).
8. `claude plugin validate` and `codex plugin marketplace add <local-path>` on the Owner's versions.
9. Codex hook-trust flow (`/hooks`) for the SOP PreToolUse guard (pstack documents this for its own SessionStart hook, not for this guard).
10. Carried forward from the SOP design: agent TTY for `pre-push`, `/code-review high` vs plugin command of the same name, Claude permissions in auto mode, `codex execpolicy check` on a real install.

## 10. Out of scope for the first publish

Installing vflow onto the Owner's machine; editing `~/.claude`, `~/.codex`, `~/.omp`, or global git config; marketplace submissions; redesigning SOP rules; adding pstack-like auto-routing or a multi-model runner.
