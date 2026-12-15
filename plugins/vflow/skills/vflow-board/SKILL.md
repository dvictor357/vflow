---
name: vflow-board
description: Coordinate a sprint or several coding agents on one tracker. Use for GitHub Projects or the GitLab issue-board equivalent, including status, handoff, and a release record the next session can read without the conversation.
---
# Board

Use this when more than one agent shares a sprint, or a release must stay readable after the chat is gone. Skip it for a single-agent change that already has a blueprint.

Reading the tracker is allowed. Creating or editing it, including issues, labels, and board columns, is an external write. Show the plan and wait for the Owner. Rule 6 still applies: no push, merge, or release from this skill.

## One tracker

One private tracker per product, attached to the repository. Title: `<Product> — Product & Engineering`. Do not open a second tracker for the same repo.

| Place | Holds |
|---|---|
| Tracker | Sprint, priority, status |
| Issues | Requirements, acceptance, file ownership, handoff |
| Repository | Code and lasting docs |
| Coordinator | Architecture, integration, review |
| Implementer | One issue, and no other agent's files |
| Owner | Scope, commercial calls, and approval to close a release |

A new session reads the tracker, the active sprint, the coordination issue, and the repo's engineering rules before editing. Do not rebuild status from chat.

## Status

`Backlog` → `Discovery` → `Ready` → `In Progress` → `Review` → `Done`. `Review` may return to `In Progress`.

`Done` means the work finished and the issue cites evidence. It is not proof that a customer wants it. A target date is a checkpoint, not a release promise. Move a card only from evidence written on the issue.

`Review` is the fresh reviewer from `vflow-review`. The implementer does not mark their own work `Done`.

## Issue contract

One coordination issue is the entry point. It names the sprint goal, the dependency order, and, after a release, the record: version, SHAs, what was checked, what was not, environments, and rollback.

One issue per owner. State the base SHA, the files that owner may change, the acceptance checks, and what they must not touch. Report back in the issue, not only in chat:

```text
STATUS:
BASE SHA:
HEAD SHA:
BRANCH:
FILES CHANGED:
IMPLEMENTED:
TEST RESULTS:
KNOWN LIMITATIONS:
BLOCKERS:
NEXT OWNER:
```

Agree the shared contract, and finish an independent design review, before parallel implementation starts. Later owners start from the announced SHA. They do not invent a second contract.

Close a finished issue with the tracker's completed reason and a comment that cites commits and checks. Leave other sprints open. The coordination issue keeps the release record.

No secrets, credentials, or real customer data on the tracker or in issues.

## GitHub Projects

`repo` scope cannot read or edit Projects. Refresh with `gh auth refresh -h github.com -s project`, then confirm the scope with `gh auth status` before any write.

`gh project list --owner OWNER` lists the owner's projects. `repository.projectsV2` stays empty until the project is linked, and the repo `/projects` page 404s until then.

1. `gh project create --owner OWNER --title '<Product> — Product & Engineering'`.
2. `gh project link NUMBER --owner OWNER --repo OWNER/REPO`.
3. Replace the default Status options (`Todo`, `In Progress`, `Done`) with `Backlog`, `Discovery`, `Ready`, `In Progress`, `Review`, `Done`.
4. Add fields: `Sprint`, `Phase`, `Priority` (`P0`, `P1`, `P2`), `Workstream` (`Product`, `Engineering`, `Research`, `QA`, `Commercial`), `Target Date` (date), `Release Version` (text). The first four are single select.
5. Views:
   - `Delivery`: board grouped by Status. Show Title, Priority, Workstream, Target Date.
   - One table per open sprint, filter `sprint:"<name>"`.
   - One table per shipped release, filter `phase:<phase> is:closed`. Those tables also show Status, Sprint, Phase, and Release Version.
6. Add each issue with `addProjectV2ItemById`. Set fields with `updateProjectV2ItemFieldValue`.

`createProjectV2View` does not return a `view` field. Create the view, then read `views` to get its id, then set the filter and columns.

Put the release summary, the active sprint, the coordination issue, this status flow, and the data rule in the project README. The README points at issues. It does not replace them.

Read the project back with `gh project item-list` and a view query before reporting it.

## GitLab

GitLab has no Projects v2. A GitLab project is the repository. Use issue boards on that repository. Use a group board only when the Owner already tracks several repos together. Free has one group board.

`glab` needs the `api` scope. There is no separate project scope.

| GitHub | GitLab, all tiers |
|---|---|
| Status | Labels `status::Backlog` through `status::Done`. On Free these are not exclusive: remove the previous `status::` label in the same update. Dragging between label lists does that. |
| Sprint | A milestone. One open milestone is the active sprint. Iterations are Premium; do not require them. |
| Phase | Label `phase::<name>` |
| Priority `P0`–`P2` | Label `priority::P0` and so on. GitLab's built-in priority widget uses a different scale. Do not use it for this. |
| Workstream | Label `workstream::<name>` |
| Target Date | The issue due date. Same checkpoint rule. |
| Release version | Label `release::<version>` |
| Project README | The coordination issue. Use the repo description only if one already exists. Do not add a wiki for this. |

### Boards

Free can have several project boards and label lists. It cannot scope a board to a milestone, assignee, iteration, or status. Those lists and scopes are Premium or Ultimate.

A label list shows open issues only. Closing an issue removes it from `status::Done` and places it on the built-in Closed list. So:

- `Delivery`: one label list per open status, in order: Backlog, Discovery, Ready, In Progress, Review. Leave Closed visible and treat it as Done.
- Set `status::Done` in the same update that closes the issue, so a later filter still has the step.
- Do not hide Closed. Finished work would disappear.
- Do not add a second unscoped board and call it a sprint or a release. On Free, name the filtered issue list in the coordination issue: the open milestone, and closed issues with `release::<version>`.
- Add a scoped sprint or release board only after a read-back shows the scope. Board scope is Premium.

An issue with two status labels appears in two lists. On Free, clear the old status label. Premium scoped labels (`key::value`) replace the previous value for that key. Creating a `::` title on Free does not make it exclusive.

Premium custom fields and work-item status are a closer copy of Projects v2, and they are optional. Use them only when the group already has them or the Owner asks. Otherwise stay on labels so the next agent sees one convention. Do not map the six statuses onto GitLab's default statuses (`To do`, `In progress`, `Done`, `Won't do`, `Duplicate`): a `Done` status there also closes the item, and the defaults are not this workflow.

Write issues with `glab issue create`, `update`, `note`, and `close`. Create labels and lists through `glab api`: `POST /projects/:id/labels`, `POST /projects/:id/boards`, `POST /projects/:id/boards/:board_id/lists` with `label_id`. Read the board back with `GET /projects/:id/boards/:board_id` before reporting it.
