# Changelog

## 0.8.0 — 2026-12-15

- Phase 4 runtime completion:
  - **ocm-hooks expanded to 23 hooks:** `post:tool:observation-capture` (redacted tool
    observations in `.ocm/observations.jsonl`), `session:session-end-checkpoint`
    (automatic checkpoints on idle/pre-compaction), `prompt:hookify` and
    `stop:hookify` (Hookify for prompt and stop events), `governance:capture`
    (`OCM_GOVERNANCE_CAPTURE=1` logs blocked decisions to `.ocm/governance.jsonl`),
    alongside the 19 hooks from 0.7.0.
  - **Automatic observation → instincts:** `ocm instincts suggest [--apply] [--json]`
    aggregates repeated test/typecheck/lint/build/git commands and frequently edited
    areas into evidence-backed suggestions; applying is idempotent and marks
    `source: "observations"`.
  - **OpenCode sessions DB introspection:** `ocm sessions inspect [--db] [--limit]`
    `[--query] [--json]` reads the real OpenCode SQLite database read-only via
    `node:sqlite` (sessions, agent/model, cost, tokens, message counts, aggregates).
  - **Native git worktrees + orchestration:** `ocm worktree status|create|remove|plan|cleanup`
    replaces external tmux/dmux scripts with lifecycle states, `git merge-tree`
    conflict prediction, safe cleanup plan, task/handoff/status file materialization and
    per-worker worktree creation (`--write-only` / `--execute`).
  - **MCP presets:** added `jira` (mcp-atlassian), `linear` (official remote OAuth)
    and `notion` (official server) — 17 curated presets total.
  - **Hookify docs/commands:** updated for OCM rule paths (`.ocm/hookify/*.md`,
    `.opencode/hookify/*.md`) and `prompt`/`stop` events; sessions, evolve/learn
    commands and orchestration/GAN/loop skills updated for the new CLI.
  - **OS-backed credential vault (concurrent addition preserved):** `ocm secrets`
    with Windows DPAPI / macOS Keychain / Linux libsecret, `secrets-vault` skill,
    `docs/CREDENTIALS.md` and 336 skills total.
  - Version 0.8.0; tests expanded (hooks, observations/suggestions, sessions DB,
    worktrees/orchestration, MCP presets, secrets).

## 0.7.0 ? 2026-12-15

- Phase 3 runtime port:
  - **ocm-hooks expanded to 19 hooks:** `post:edit:format` (Prettier/Biome local),
    `post:edit:typecheck` (strict, local tsc diagnostics), `context:context-monitor`
    with `OCM_CONTEXT_GATE_MODE=enforce`, `session:session-start-checkpoint`,
    `pre:session:compaction-checkpoint`, `prompt:hookify` (Hookify for user prompts).
  - **Plan Canvas / UI Canvas** ported from ECC (`scripts/plan-canvas.js`,
    `scripts/ui-canvas.js` + libraries) with OCM state dir
    (~/.config/opencode/ocm/plan-canvas), CLI `ocm canvas plan|ui ...` and bins
    `ocm-plan-canvas`/`ocm-ui-canvas`; canvas commands/skills updated.
  - **OCM Memory MCP** (`bin/ocm-memory-mcp.mjs`) + preset `ocm-memory`
    (`memory_save/search/list/read` over the local vault).
  - Added MCP presets `firecrawl`, `exa` (plus concurrent `n8n-mcp` and
    `ffmpeg-media`), now 14 curated presets.
  - OCM/OpenCode notes added to orchestration/worktree/GAN/loop skills
    (`dmux-workflows`, `team-agent-orchestration`, `gan-style-harness`,
    `orch-pipeline`, `continuous-agent-loop`).
  - Preserved concurrent additions: `media-editor`, `automation-engineer`,
    commands `/media`/`/n8n` and skills `media-editing`/`n8n-automation`
    (82 agents, 335 skills, 109 commands total).
  - 67 tests; version 0.7.0.

## 0.6.0 — 2026-12-15

- Phase 2 runtime port:
  - **ocm-hooks expanded (13 hooks):** new advisory hooks
    `pre:edit:doc-file-warning`, `pre:edit:suggest-compact`,
    `post:edit:debug-code-warning`; strict hooks `pre:edit:config-protection`
    and `pre:edit:read-before-edit` (gateguard using session read tracking);
    project-local **Hookify** rules (`project:hookify`) loaded from
    `.opencode/hookify/*.md`, `.ocm/hookify/*.md` and
    `.claude/hookify.*.local.md` with `pattern` or `conditions`
    (`field`, `operator`, `pattern`), `action: warn|block`. Warn/doc/compact/
    hookify-warn notes are injected into the next model context; blocks throw
    before the tool runs.
  - **Memory vault CLI:** `ocm memory save|search|list|show|remove` (project
    `.ocm/memory/`; global `~/.config/opencode/ocm/memory/`).
  - **Session checkpoints CLI:** `ocm sessions save|list|show|resume|remove`
    (`.ocm/sessions/` or global), with `resume latest`.
  - **Instincts CLI:** `ocm instincts add|list|status|reinforce|promote|remove|export|import|evolve`
    (project `.ocm/instincts.json`, global `~/.config/opencode/ocm/instincts.json`).
  - Rewrote commands `/save-session`, `/resume-session`, `/sessions`, `/learn`,
    `/evolve`, `/instinct-status`, `/instinct-export`, `/instinct-import`,
    `/promote`, `/projects` to use the OCM CLI; added OCM notes to ported
    `unified-memory`, `continuous-learning-v2` and `security-scan` skills.
  - **AgentShield adapted to OpenCode:** shared `agentshield.mjs` module, CLI
    `ocm agentshield [path] [--json]` and plugin tool
    `ocm_security_agent_config`; audits agents/commands/skills/plugins/
    AGENTS.md/opencode configs/MCP servers for secrets (redacted), hidden
    Unicode, prompt-injection phrases, missing permissions, legacy V1 fields,
    unpinned npx MCPs, plain http MCPs, literal credentials, broad external
    directory permissions and dynamic code execution. `/security-scan`
    rewritten to use it.
  - 60 tests; version 0.6.0.

## 0.5.0 — 2026-12-15

- New `ocm-hooks` plugin (OpenCode V2 `tool.execute.before` guardrails):
  profiles `minimal` (catastrophic shell guard, git force-push/reset/clean
  guard, `.env`/`.git` write protection), `standard` (+ secret-shell and
  secret-write guards; test paths/fake tokens ignored; values never echoed)
  and `strict` (+ recursive-delete and privilege-escalation guards).
  Configurable with `OCM_HOOK_PROFILE` / `OCM_DISABLED_HOOKS` or plugin options.
- Ported all 22 ECC rules packs into `rules/` with CLI management:
  `ocm rules list|add|remove` appends/removes managed rule blocks in AGENTS.md
  (tracked in the manifest; cleaned by uninstall).
- Skills context budget: imported 323 ECC skills are hidden from auto-invoke
  (`metadata.opencode/autoinvoke: false`) by default while remaining loadable
  via `@skill-id`/skill tool. New `ocm skills list|profile|enable|disable` and
  `ocm install --skills-profile minimal|core|full` (default `core` = the 10 OCM
  skills advertised); manifest hashes stay updated for `ocm doctor`.
- New `cross-reviewer` agent (read-only deep model, point its model at another
  provider for true cross-provider review) + 80 agents total.
- Rewrote `multi-plan`, `multi-execute`, `multi-backend`, `multi-frontend`,
  `multi-workflow` and `astra-review` to native OCM orchestration/subagents —
  no `ccg-workflow`, Codex CLI or Antigravity runtime required.
- `ocm doctor` now shows skills profile, installed rules packs and hook profile,
  and recommends missing MCPs (`context7` for docs-lookup,
  `playwright` for e2e-runner/browser-qa).
- Tests: 50 tests covering hooks guardrails, rules, skills profiles and CLI;
  package version 0.5.0.

## 0.4.0 — 2026-12-15

- Full ECC catalog ported and improved for OpenCode 2 / OCM:
  - **Agents: 79 total** — 64 ECC agents converted to native V2 markdown (V2
    frontmatter, `opus` → deep model, `sonnet`/`haiku` → standard model,
    permissions derived from ECC tool lists, colors mapped to hex, OCM
    execution rules appended) + 15 OCM agents. The 8 overlapping IDs keep the
    improved OCM versions.
  - **Skills: 333 total** — 323 ECC skill directories imported with supporting
    scripts/references and normalized frontmatter (including folded `>-`
    descriptions) + 10 OCM skills. The 5 overlapping IDs keep the OCM versions.
  - **Commands: 107 total** — 94 ECC commands converted to V2 markdown
    (`description`, `agent`, `subagent`; legacy fields removed; argument hints
    folded into descriptions; `/ecc:` references normalized; `ecc:security-reviewer`
    mapped to `security-reviewer`) + 13 OCM commands. The 5 overlapping IDs keep
    the OCM versions.
- Orchestrator now allows delegation to all 78 specialist agents.
- `DEEP_AGENTS` includes imported opus agents (`healthcare-reviewer`,
  `spec-miner`) alongside `planner`, `architect`, `pentester`.
- Parity audit rewritten (`docs/ECC-PARITY.md`): canonical ECC catalog 100%
  present (72/72 agent IDs, 328/328 skill IDs, 99/99 root command IDs) + OCM
  extras; runtime-only ECC features still listed as gaps (full hooks
  enforcement, continuous learning/instincts runtime, memory vault, AgentShield,
  external CCG/plan-canvas runtimes).
- Tests now validate all 79 agents, 107 commands and 333 skills (38 tests).

## 0.3.0 — 2026-12-15

- Project-aware image generation: new `image-designer` agent, `/image`
  command and `image-generation` skill. The agent analyzes the project
  (framework, asset layout, design tokens, target slot), defines placement,
  dimensions, format, palette, prompt and alt text, generates with OpenCode's
  built-in `generate_image` tool, inspects the result with vision (`read`),
  optimizes, places the asset at the exact project path and wires references,
  dimensions, loading and metadata into the code.
- Image model configuration: `experimental.image_generate.model` now managed
  by the installer. Default `google/gemini-3-pro-image` (Gemini 3 Pro Image /
  Nano Banana Pro); `--image-model` overrides with any connected image model
  (`google/gemini-3.1-flash-image`, `google/gemini-3.1-flash-lite-image`,
  `openai/gpt-image-2`, `xai/grok-imagine-image-2.0`, custom), and
  `--no-image-model` skips it. `ocm uninstall` restores/removes the config
  entry cleanly.
- `ocm doctor` reports the configured image model and warns when the matching
  API key env is missing; `ocm models` lists image model examples; new example
  `examples/opencode.image-models.jsonc` and docs `docs/IMAGE-GENERATION.md`.
- Honest ECC parity audit added in `docs/ECC-PARITY.md` (15 agents vs ECC 72,
  10 skills vs 328, 13 commands vs 99): OCM is a curated, improved subset with
  new OpenCode-native capabilities, not a full ECC port; gaps and phased
  roadmap documented.
- 15 agents, 13 commands, 10 skills, 3 plugins, 9 MCP presets.

## 0.2.0 — 2026-12-15

- Computer Use: new `computer-use` agent + `/computer` command + `computer-use`
  skill; curated MCP preset `dsh-cua` (official DeepSeek Harness
  `dsh --profile cua-mcp` for DeepSeek V4.1-Flash-1214) plus
  `open-computer-use`, `playwright` and `chrome-devtools` presets.
- New `ocm-desktop` plugin (12 tools): read-only info/windows/screenshot
  (screenshot PNG viewable with `read`) and control tools gated by
  `OCM_DESKTOP_CONTROL=1` or `{ allowControl: true }`.
- Security/pentest toolkit: new `ocm-security` plugin with 6 built-in tools
  (`ocm_security_audit`, `ocm_security_secrets`, `ocm_security_deps`,
  `ocm_security_headers`, `ocm_pentest_recon`, `ocm_security_tools`), host
  allowlist (`OCM_SECURITY_ALLOWLIST`, default localhost), metadata endpoint
  blocking, redirect scope re-checks, redacted secret findings.
- New `pentester` agent + `/pentest` command + `pentest-workflow` skill for
  authorized security assessment and remediation planning (read-only, shell asks
  approval).
- Curated MCP catalog + CLI (`ocm mcp list|add|remove`, `ocm install --mcp`):
  `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`,
  `sequential-thinking`, `memory`, `pentest-anything`, `pentest-method`.
  Config merge preserves comments/other servers and restores state on removal.
- New `ocm tools` command and expanded `ocm doctor` (MCP servers, dsh check,
  security allowlist, desktop control status).
- 14 agents, 12 commands, 9 skills, 3 plugins; docs COMPUTER-USE/SECURITY/MCP;
  tests with `tsx` covering security/desktop/MCP flows (36 tests).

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
