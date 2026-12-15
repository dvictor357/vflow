# Changelog

## 2.1.0

- Add `vflow-board` for a shared sprint tracker: GitHub Projects, and GitLab issue boards with milestones and labels where Projects does not exist.

## 2.0.0

- Package Agentic Engineering SOP v2 as vflow with six shared skills, an independent reviewer, and Claude Code, Codex, and Grok manifests.
- Provide the vflow CLI, opt-in enforcement writes, and per-repo Git hooks.
- Document OMP configuration and shared-skill use in Cursor.
- Skip non-regular config inputs without blocking, and stop reconciliation when ownership state cannot be read.
- Keep here-documents on non-stdin descriptors from being mistaken for shell programs.
- Generate pre-approval blueprint review briefs without a Git range.
- Restore verified originals on uninstall even if a managed Git hook was moved aside; keep ownership when the backup cannot be verified.
- Warn about invalid Claude guard settings without dropping built-in release and network checks.
