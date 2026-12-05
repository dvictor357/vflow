# <task title>

Status: draft
Risk tier: <T1, T2, or T3; name the trigger>

## Goal and success criteria
<Who needs what outcome? List observable acceptance checks and the exact command or action for each.>

## Scope and non-goals
<List affected surfaces and explicit exclusions.>

## Approach
<Describe the smallest coherent change. Name the main alternative and why it was not chosen.>

## Interface, data, and config changes
<List contract changes, existing callers, defaults, and data compatibility. If data changes, describe expand, migrate, contract. If nothing changes, say so.>

## Docs to update
<List affected user and system docs, or explain why none need changing.>

## Risks and blast radius
<Name affected users or components, realistic failure paths, and how each is contained.>

## Test plan
<List offline build, lint/typecheck, tests, and a real behavior check. Name anything not testable here and why.>

## Reviewer plan
<Record Engineer and Reviewer models and effort, launch harness, artifacts, and report path. For T2/T3, include the blueprint-only review before approval.>

## Rollback and deploy
<State no deploy, or give the rollback command, effect, preview and verification plan. Release actions require separate Owner approval.>

## Open questions for the Owner
<List decisions or say none. Stop before code. Once reviewed as required and approved, set Status to "approved by <Owner name>, <date>".>
