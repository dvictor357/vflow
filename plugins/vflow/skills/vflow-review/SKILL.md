---
name: vflow-review
description: Launch the independent Reviewer for a draft blueprint, implemented change, or behavior-changing fix under Engineering SOP v2. The Reviewer is a fresh background subagent that gets artifacts only, never the conversation.
---
# Independent review (rule 4)

## Hard contract
1. **Fresh background subagent or process.** Not a fork, not the same session, not a continuation of an earlier reviewer.
2. **Artifacts only.** Give the Reviewer the blueprint path, acceptance criteria/commands, risk tier, and output path. Include a diff or `base..head` range only for implementation review. No chat history, author's explanation, or earlier review output.
   - Blueprint-only (pre-approval): `node <package>/bin/vflow.mjs review-brief --blueprint <path> --tier T2 --task <name> --apply`. Omit `--range` and provide no implementation diff.
   - Implementation: add `--range <base..head>` and any `--accept "<cmd>"` acceptance checks to that command.
3. **Reviewer strength.** Match or exceed the Engineer in both model and effort and exceed the Engineer in at least one. Use at least `high` effort and a non-fast model. If no available agent meets that threshold, ask the Owner to arrange a qualified independent review before treating the review gate as passed.
   Examples: Engineer opus/medium -> Reviewer opus/high. Engineer sonnet/medium -> Reviewer opus/high. Engineer opus/high -> Reviewer opus/xhigh.
4. **Read-only.** The Reviewer may read the repo and run read-only commands and the acceptance commands. It may not edit, commit, push, or contact anyone.
5. The Reviewer returns Markdown using `templates/review-report.md`. The Engineer saves it as `<reviews>/<task>/review-<n>.md`.

## Depth by tier (never whether review happens)
T1: one fresh Reviewer. T2: one fresh Reviewer using the risk checklists (security, edge cases, concurrency, data/migration, API surface). T3: two independent fresh Reviewers (different models if possible) and findings must be reproduced by a run.

## Launch, per harness
| Harness | Command | Notes |
|---|---|---|
| Claude Code | `Agent` call with `subagent_type: "vflow:vflow-reviewer"`, `model` and `effort` set per rule 3, brief = the request file path, run in background | Built-in alternative: `/code-review high` (alias `/review high`). Docs say it runs as a background subagent with its own context window; it reviews the branch diff, a PR, a path, or a commit range. Unverified: whether it passes any parent conversation, and which model it uses (it follows the session model). The `vflow-reviewer` path is the one that guarantees artifacts-only. |
| Codex (+ Ponytail) | Fresh process: `codex exec -s read-only -m <model> -c model_reasoning_effort="high" - < <request file>` | Optional lens inside that fresh session: `$ponytail:ponytail-review`. Flags unverified for your Codex version. |
| OMP | Task with agent `vflow-reviewer` (model role `@review`) | Task subagents keep `RULES.md` but not `AGENTS.md`. Set `modelRoles.review` yourself; see `rules/omp/config.fragment.yml`. |
| Cursor / pstack | `/interrogate` (fresh adversaries that must reproduce findings) with the review role in the model rule set to a model >= the worker at high effort | Give it file pointers, not pasted context. pstack autonomy rules do not override SOP gates. |

## After the review
Verify each finding against the real file and line before acting (file exists, line exists, quote verbatim, symbol exists, "missing X" confirmed by search, security finding has an exploit path). Fix, or ask the Owner to accept in writing in `<reviews>/<task>/accepted.md`. A fix that changes behavior gets a new fresh Reviewer and counts toward the fix-loop cap.
