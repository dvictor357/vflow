---
name: vflow-mode
description: Engineering SOP v2 entry point. Use at the start of any engineering task (build, fix, refactor, deploy) to classify the work, ask the Owner which coding agent to use, assign a risk tier, and route to the blueprint, review, QA and deploy skills.
---
# Engineering SOP v2: core

Roles: **Owner** approves. **Engineer** (agent or human) builds. **Reviewer** is a separate fresh agent. Read `core/SOP-core.md` (the 9 rules) once per session.

## Intake (always)
1. Question or task? A question gets an answer from evidence and no edits.
2. Ask the Owner which coding agent to use for a build task. Never pick a default.
3. Orient: repo instructions, build/test commands, the newest similar change. Write 3-6 map lines in `<plans>/<task>/plan.md`.
4. Size by probing. If touch points exceed 2x what you probed, tell the Owner before continuing.
5. Assign a **risk tier**: T1 = at most `limits.t1_max_changed_lines` (50) changed lines, one area, nothing in the T2 list. T2 = auth, money, data loss, migrations, external calls, concurrency, public API, deploy/CI files, or more than 50 lines. T3 = cross-cutting, hard to reverse, or two defensible designs.
6. Route: `vflow-blueprint` (before any code) -> build -> `vflow-review` -> `vflow-qa` -> `vflow-deploy` (only if the Owner asks) -> `vflow-retro`. When several agents share the work, or a release must stay readable without this conversation, also follow `vflow-board`.

## Hard stops
Gates beat autonomy. If another skill or playbook says "proceed without asking", "auto-merge" or "open PRs ready", it runs only inside rules 1-9. Never push, merge, publish, deploy, or send an external message without the Owner's explicit approval for that exact action. Never read or print secrets. Ask before any network download.
