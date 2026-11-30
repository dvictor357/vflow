---
name: vflow-blueprint
description: Write the blueprint before any code and stop for the Owner's approval. Use when starting a feature, fix, refactor or migration under Engineering SOP v2.
---
# Blueprint

1. Copy `templates/blueprint.md` to `<plans>/<task>/blueprint.md` (or to `docs/` if it is a lasting design record). Fill every section. Set `Status: draft`.
2. Settle forks that a run can decide by prototyping in a throwaway directory or worktree. Real design choices go to the Owner as a short list with your recommendation.
3. T2 and T3: have a fresh reviewer critique the blueprint before approval. Follow the blueprint-only handoff in `vflow-review`: pass `--blueprint <path>` and omit `--range`; provide no implementation diff.
4. **Stop.** Ask the Owner to approve. Record `Status: approved by <name>, <date>`. No code before that line exists.
5. After approval, a change of scope, approach, dependency or API contract goes back to the Owner.
6. Update system/user docs in the same change as the code.
