# Example: JSON output for `checkpoint list`

**Fictional walkthrough.** The repository, people, commits, commands, and results below are illustrative. They are not vflow test evidence. For real vflow evidence, [run the offline smoke test](../../README.md#offline-proof).

An internal task runner, `checkpoint`, lists pending work in a human-readable table. A teammate wants to read that list from an offline automation script without parsing terminal columns.

## Approved blueprint

Status: approved by Riley Chen (example Owner), 2026-11-18 10:20 UTC.
Risk tier: T2 because a public CLI output format is a consumer contract.

- **Scope:** Add `checkpoint list --json`. Output one JSON array to stdout with `id` and `title` on each item, in the existing list order. An empty list emits `[]`. Keep default table output, storage, and error exit codes unchanged. No service, dependency, or config change.
- **Approach:** Read and filter checkpoints as before, then select the table or JSON formatter. Do not add a second read path or change the default format.
- **Acceptance:** `node --test test/list.test.mjs` covers order, quotes in titles, the empty list, clean JSON stdout, and the unchanged default table. Run the built CLI once with `CHECKPOINT_STORE=test/fixtures/ready.json` and parse its output. Update `checkpoint list --help` and the command reference.
- **Risk:** An extra heading on stdout breaks JSON consumers. Assert that the entire stdout parses and that no formatting or diagnostics leak into it.
- **Review and rollback:** Engineer is GPT-6.2 Sol/high. Each Reviewer is a fresh read-only GPT-6.2 Astra/high session. At 10:15 UTC a blueprint-only reviewer checked the acceptance plan and found no blockers; no range or chat was shared. If the committed change needs undoing, revert `example-json`. No data rollback is needed because the change does not write storage.

## Independent implementation review report

- **Reviewer:** GPT-6.2 Astra/high, self-reported in a fresh session. Artifacts: approved blueprint, range `example-baseline..example-json`, acceptance commands. No conversation or earlier review history sent.
- **Verdict:** Approve for the reviewed range, not for release.
- **Scope:** One flag, formatter, command reference, and tests. No persistence change. The table path still runs without the flag.
- **Checks:** `node --test test/list.test.mjs` reported five passing cases. Piping the built command's stdout into a Node JSON parse returned the two fixture IDs in their original order. A title containing quotes survived round-trip parsing.
- **Findings:** None. The empty fixture emitted `[]` and exited 0; JSON stdout had no table header.
- **Not checked:** Interactive terminal rendering outside the fixture. Blueprint risk unchanged; stdout remains the contract to guard.

## QA report

Revision tested: `example-json`, after the last edit. The commands run from the fictional checkout with dependencies already installed; they do not download anything.

| Gate | Command | Illustrative output |
| --- | --- | --- |
| Build | `npm run build` | `tsc -p tsconfig.build.json` exited 0 |
| Lint | `npm run lint` | `eslint src test` exited 0 |
| Offline tests | `node --test test/list.test.mjs` | `# tests 5`, `# pass 5`, `# fail 0` |
| Built CLI | `CHECKPOINT_STORE=test/fixtures/ready.json node dist/cli.mjs list --json` | `[{"id":"C-7","title":"Prepare notes"},{"id":"C-9","title":"Check output"}]` |

The new JSON test failed against the baseline with `Unknown option: --json`. Tests exercised JSON order, escaping, empty input, no extra stdout, and default table output. Windows and interactive terminal rendering were not exercised. Fix loops used: 0 of 3.

## Deploy-prep note

Riley asked for release preparation, not execution. Reviewed and tested revision: `example-json`. Working tree was clean at that revision in this example.

- **Preview first:** Have the Owner run the built CLI from that revision in an isolated preview checkout against the ready and empty fixtures. Preview has not run; no publish request until its output is attached.
- **Rollback:** In the release checkout, `git revert example-json` removes the additive flag and restores the original CLI behavior. Allow a minute for the revert and rerun QA. If already published, restoration of the shipped artifact is a separate Owner-approved action.
- **Post-release check:** On an isolated store, run the published CLI with and without `--json`. Parse stdout and confirm a zero exit code and the expected ordered IDs; the default command must still print a table.
- **State:** Awaiting separate Owner approval. Nothing was pushed, tagged, published, or deployed in this example.
