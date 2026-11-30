---
name: vflow-qa
description: Run QA gates with real output and enforce the fix-loop cap. Use before declaring work done, and after review fixes.
---
# QA (rule 5)

1. Run build, lint/typecheck, and tests. **Tests must be offline.** Paste real output tails into `templates/qa-report.md`.
2. New behavior has tests. Bug fixes get a failing test first. Prove one new test fails when the change is reverted. Confirm the runner actually collected the new tests.
3. Exercise the real behavior once: run the CLI, walk the UI flow, replay a saved input, read back written data. If you cannot run something, say so; do not claim it.
4. A measured speedup goes through a benchmark checklist before you report it (baseline, same inputs, alternating runs with median and range, did the work run inside the timed region).
5. **Fix loops (max `limits.max_fix_loops` = 3).** Loop 1: fix normally. Loop 2: write the attempt ledger, re-read the original error, change the method. Loop 3: only with new evidence. After loop 3: stop and report what failed, what was tried, and what you think is wrong.
6. Report tested vs untested. Bad news first. Every claim names the command and says it ran after the last edit.
