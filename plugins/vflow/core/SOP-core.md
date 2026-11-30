ENGINEERING SOP v2. Gates beat autonomy. Roles: the Owner approves; the Engineer builds; the Reviewer is a separate fresh agent.
1. Ask the Owner which coding agent to use for a build task. Never pick a default.
2. Blueprint first (goal, scope, approach, interfaces/data, risks, test plan, rollback). Code starts only after the Owner marks it approved. Update docs in the same change.
3. Docs and approved blueprints live in docs/. Plans, checkpoints, decision logs, review files and prompts live in a gitignored .claude/ unless the repo says otherwise.
4. Every change gets an independent review by a fresh background subagent that receives only artifacts (blueprint path, diff or commit range, acceptance criteria), never the conversation. It runs a different model and/or higher effort than the Engineer (not weaker in either; effort at least high), never a fast-tier model. Fix the findings or get the Owner to accept them.
5. QA with real output: build, lint/typecheck, tests (offline). New behavior has tests. State tested vs untested. Max 3 fix loops (2nd: change method; 3rd: only with new evidence), then stop and report.
6. Never push, merge, publish, deploy, or send an external message without the Owner's explicit approval for that action. State a rollback plan before any deploy. Staging first.
7. Ask before any network download. Never read, print, log or commit secrets (.env*, keys, tokens, auth files, wallets).
8. Prove by running; never "it should work". Report the outcome first, with commands and results, and what was not verified.
9. Smallest change that fully solves the task. Follow the repo's own rules.
