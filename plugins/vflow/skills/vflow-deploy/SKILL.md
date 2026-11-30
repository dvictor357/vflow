---
name: vflow-deploy
description: Prepare a production deploy, publish or merge for the Owner's approval. Use only when the Owner asks to ship. This skill prepares and verifies; it never performs the release.
---
# Deploy / release (rule 6)

Nothing here runs without the Owner's explicit approval for that action. Approval for one action does not carry to the next.

Checklist (present it to the Owner, then wait):
- [ ] Only reviewed, committed code; working tree clean and equal to what was reviewed (re-check if anything changed after review).
- [ ] Review verdict and accepted findings attached; QA report attached.
- [ ] Staging or preview deployed first; URL or output shown.
- [ ] Rollback plan in one line: exact command, what it undoes, how long.
- [ ] Data: expand -> migrate -> contract across separate releases; backfills idempotent with a dry run and counts. Agents never run migrations against shared or production stores.
- [ ] Post-deploy verification defined: smoke check against the real URL, logs, one key metric.
- [ ] If it breaks: mitigate reversibly first (roll back, flag off), then diagnose.
The Owner runs, or explicitly approves, each of: push, merge, publish, deploy, external message.
