# vflow adoption tune

Status: approved by Dimas Victor, 2026-12-04
Risk tier: T2 (public CLI surface and more than 50 changed lines)
Blueprint review: independent and artifact-only, confirmed by the Owner.

## Goal and success criteria

Make Victor's Flow legible and usable by a developer whose coding agents already write code but need explicit approval, independent review, and evidence. Keep the promise: **gates beat autonomy**.

- In the first 30 seconds of the README, a reader can identify who vflow is for, which decisions remain human-owned, and the first action to take.
- With Claude Code, Node 18+, and Git already available, the first-five-minutes path shows two Claude Code marketplace commands, invokes `vflow-mode`, and gets to a read-only CLI enforcement preview. Applying enforcement is a separate, explicit decision. These are onboarding targets, not measured timings or a claim that live installs pass.
- A reader can inspect one complete fictional T2 walkthrough and reproduce actual offline proof with `bash plugins/vflow/tests/smoke.sh`. The README distinguishes the smoke evidence from the walkthrough and from unverified live harness behavior.

## Scope and non-goals

- Rewrite `README.md`; add a short `docs/user-guide.md` with the FAQ and compatibility appendix. Put Dimas Victor / Victor's Flow in the README owner credit. Leave `LICENSE` and manifest attribution alone.
- Put the two Codex commands immediately after Claude Code in the quickstart, keep a short "Work with me" link to `https://x.com/dvictor3579`, and use the completed walkthrough instead of screenshot or demo placeholders.
- Add CLI help, a local npm bin entry, and offline smoke coverage. No dependency, lockfile, lifecycle script, global install step, published npm package, new enforcement default, or version bump.
- Fill the shipped templates and add one clearly fictional T2 walkthrough under `examples/`, with an approved blueprint, independent review report, QA report, and deploy-prep note. The example does not certify a real review, QA run, or release.
- Do not change the nine SOP rules, skill behavior, reviewer definitions, enforcement policy, real home configuration, or global Git config. Do not inspect credentials or environment files, download anything, add remotes, push, tag, release, publish, submit to a marketplace, or post on X.
- `docs/blueprint.md` only names `docs/sop-v2.md` as a conditional artifact. The standalone source was not found in the checkout, and restricted dotfiles were not searched. Do not reconstruct a new SOP document from summaries. Link `SOP-core.md` instead; include `docs/sop-v2.md` only if the Owner supplies an existing copy through an authorized path.

## Approach

1. Lead with the owner approval loop and link directly to the example and offline proof. Keep the two Claude Code commands first. Separate plugin loading from CLI reconciliation: the manifest declares skills, a reviewer, and a PreToolUse guard, but marketplace install does not write CLI-managed instructions, permissions, rules, or repository hooks. Live guard loading is unverified. Do not add an auto-apply hook or promise a single installer.
2. Give readers an explicit source-checkout step for the CLI and start with `node plugins/vflow/bin/vflow.mjs install` from that checkout. Document `status` and `doctor` as inspection commands, and label `install --apply` and `uninstall --apply` as writes. Defaults reach Claude, Codex, and OMP; explain how to inspect the preview and narrow it with a profile before applying. Git hooks require an explicitly selected checkout or a configured repo. Do not imply that npm, the plugin, or the preview enables those files.
3. Move the long reference out of the hero, not out of the product: keep config precedence, conflict and rollback behavior, and guard limitations in the user guide. The compatibility appendix lists Claude Code and Codex with their live checks unverified, OMP as supported with manual setup (marketplace and model-role loading unverified), and Cursor and Grok Bot as unverified for third-party installation. The FAQ distinguishes vflow from pstack without claiming feature parity, explains why plugin loading is not full enforcement, and describes reviewer token cost as a second model pass over artifacts with no invented percentage.
4. Use a single CLI help screen with one description per command, including the `apply` alias. Keep CLI packaging beside the plugin so repo-root marketplace layouts stay untouched. Fill template guidance with prompts for decisions and evidence, preserving the review request placeholders and the decision log's tab-separated header. The example uses a small public CLI behavior change to make T2 concrete and demonstrates that release preparation stops at Owner approval.
   Use the existing argument loop for help flags instead of adding a parser or a separate scan.

## Interface, data, and config changes

- Additive CLI surface: `vflow help`, `vflow --help`, and `vflow -h` print the same guide to stdout and exit successfully. Support help flags with a command as well, including `install --apply --help`, without reading configuration or state or performing a write. A token consumed as an option value is not a help switch. Keep no-argument `status`, unknown-command behavior, existing command output and exit codes, and explicit apply semantics unchanged.
- Add `plugins/vflow/package.json` with the existing version, `private: true`, Node `>=18`, MIT metadata, and `bin.vflow` pointing at the existing executable. Verify a local npm/npx invocation offline; retain direct `node` invocation as the onboarding path. No config or persisted-state format changes, migration, or network registry contract.

## Risks and rollback

- Setup risk: the phrase "plugin installed" can sound like all enforcement is active. Show three separate states: plugin loaded, preview inspected, CLI changes explicitly applied. Avoid `--force` in the quickstart. Explain that uninstall restores only CLI-managed changes when ownership and backups can be verified; plugin removal is separate.
- CLI risk: help can accidentally fall through into status/apply or steal a value such as `--accept --help`. Exercise the parser with those cases and require the write boundary to hold.
- Evidence risk: offline guard, hook, and CLI tests do not establish live harness integration. Keep that distinction in the FAQ, proof block, review brief, and final report.
- No deploy. To undo the code and docs on the local branch, revert the adoption commit(s) on that branch if asked. No broad restore, global change, or release rollback is planned.

## Test and handoff plan

- Run `node --check plugins/vflow/bin/vflow.mjs`, `bash -n plugins/vflow/tests/smoke.sh`, and `bash plugins/vflow/tests/smoke.sh` after the last edit. There is no build or typecheck pipeline in the current plugin tree; syntax checks are the static gate. Paste actual smoke output and distinguish tested from untested.
- Add smoke cases for all help spellings, command descriptions, alias consistency, help with `--apply` leaving fixtures untouched, and help-looking option values remaining values. Exercise help when ownership state is unusable to prove it does not enter reconciliation. Verify the new assertion goes red with the pre-change CLI in isolation.
- Exercise `npx --offline --yes --package=./plugins/vflow vflow --help` with temporary HOME, npm cache, and user/global npm config paths. Compare the result with the direct Node invocation. Exercise CLI snippets from the guide under the same isolation and validate relative Markdown links and absence of em dashes in changed documentation. No live Claude, Codex, OMP, Cursor, or Grok loads, interactive Git approval, network installs, or production checks.
- Limit a failing check to three fix loops: change method and log attempts on the second, require new evidence on the third, then stop and report.
- The Owner confirmed completion of T2 blueprint-only review before approval. Use the exact local commit range for a separate, fresh implementation reviewer and provide only artifacts, not chat history. The reviewer must be non-fast, at least high effort, match or exceed the Engineer in both model and effort, and exceed it in at least one. If none is available, leave the gate open and ask the Owner to arrange one. Fix findings or record Owner acceptance. Rerun QA after changes and send behavior-changing fixes for fresh review.
