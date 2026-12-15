# Changelog

## 0.1.0 — 2026-12-15

- Initial public release.
- Native OpenCode 2 agent set: `orchestrator` (primary) + 11 specialists
  (`planner`, `architect`, `explorer`, `implementer`, `tdd-guide`,
  `code-reviewer`, `security-reviewer`, `build-error-resolver`,
  `test-runner`, `refactor-cleaner`, `doc-updater`).
- OpenCode 2 commands (`/orchestrate`, `/plan`, `/tdd`, `/implement`,
  `/code-review`, `/security`, `/verify`, `/build-fix`, `/refactor-clean`,
  `/update-docs`).
- Skills: `deepseek-playbook`, `multi-agent-orchestration`, `tdd-workflow`,
  `verification-loop`, `coding-standards`, `security-review`, `context-budget`.
- OpenCode 2 plugin `ocm.opencode-master` with `ocm_git_summary` tool and
  optional DeepSeek orchestration guidance injection.
- `ocm` CLI installer with global/project scopes, provider presets, safe
  JSONC config merge, doctor, list, models, and uninstall.
