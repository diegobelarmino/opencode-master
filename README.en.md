# OpenCode Master (OCM)

[Português](README.md) | **English**

Complete multi-agent system for **OpenCode 2**, tuned for **DeepSeek V4.1** —
including **Computer Use**, **project-aware image generation** (Gemini 3 /
any connected image API), **media editing** (ffmpeg/ImageMagick), **n8n
automation** (API + MCP), **OS-backed credential vault**, **security/pentest
kit** and **curated MCPs** — working with any OpenCode provider/LLM (DeepSeek
official, OpenCode Go, OpenAI-compatible gateways, Ollama, Anthropic,
OpenAI...).

> **Complete, curated catalog:** **82 agents, 336 skills, 109 commands and
> 4 plugins** in native OpenCode 2 format, covering language review, testing,
> databases, security, performance, documentation and automation. Includes
> **23 hook guardrails** with configurable rules (`ocm-hooks`), **22 optional
> rules packs**, **context profiles** (core/minimal/full), **persistent
> memory** with session and instinct vaults, a built-in **memory MCP**
> (`ocm-memory`), **local planning/UI canvases**, **OpenCode session database
> inspection**, **native Git worktree orchestration** and an **OS credential
> vault** (`ocm secrets`). The catalog coverage matrix is in
> [`docs/ECC-PARITY.md`](docs/ECC-PARITY.md) (PT).

> **Orchestrator + specialists:** the primary agent (`orchestrator`) plans,
> delegates to specialist subagents with clean context, and verifies results
> with evidence before answering.

```text
plan → delegate → implement/test → review + security → verify → report
                                   ├─ computer-use (desktop/browser)
                                   └─ pentester (authorized security testing)
```

## What's included

| Component | Count | Contents |
| --- | ---: | --- |
| Agents | 82 | `orchestrator` + 81 specialists, including `pentester`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`, language reviewers, `e2e-runner`, `database-reviewer`, `docs-lookup` and `performance-optimizer` |
| Commands | 109 | Ready-made planning, review, security and delivery flows (`/security-scan`, `/go-review`, `/evolve`, `/prp-plan`, `/plan-canvas`, `/multi-plan`...) |
| Skills | 336 | Knowledge library with supporting files; the `core` profile advertises 13 primary skills and keeps the rest loadable on demand via `@skill-id` |
| Plugins V2 | 4 | `ocm` (git summary/reminder), `ocm-security` (7 tools incl. AgentShield), `ocm-desktop` (12 tools), `ocm-hooks` (23 guards/notices + hookify) |
| Vaults/CLI | — | `ocm memory`, `ocm sessions`, `ocm instincts`, `ocm secrets`, `ocm worktree`, `ocm agentshield`, `ocm canvas`, `ocm rules`, `ocm skills`, `ocm mcp`, `ocm doctor`, `ocm tools` |
| Canvas/MCP extras | 3 | Local Plan Canvas and UI Canvas (`ocm canvas plan\|ui`); MCP presets `ocm-memory`, `firecrawl`, `exa`, `jira`, `linear`, `notion` |
| Rules packs | 22 | `common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`, ... optional via `ocm rules add` |
| Curated MCPs | 17 | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method` |
| CLI | 1 | `ocm` — install, doctor, uninstall, mcp, tools, list, models |

Everything is **native OpenCode 2**: agent Markdown files with V2 frontmatter
(`mode`, `model`, `permissions`), V2 commands, skills in `.opencode/skills/`
and V2 plugins (`Plugin.define`).

## Supported hosts

**OpenCode 2** is the primary host (all features: agents, skills, commands,
plugins/hooks, security/desktop tools, models and `generate_image`). Cursor,
Codex and Antigravity get native adapter installs with rules, agents, skills,
commands and MCPs converted to each host's format:

```bash
ocm install --scope project --host cursor       # .cursor/ (rules, agents, skills, commands, mcp.json)
ocm install --scope project --host codex        # .codex/ + .agents/skills + AGENTS.md + config.toml
ocm install --scope project --host antigravity  # .agents/ (rules, agents, skills, workflows, mcp_config.json)
ocm install --scope project --host opencode     # default (full)
ocm doctor --host cursor --scope project        # per-host verification
```

See the full support matrix and limitations in [`docs/en/HOSTS.md`](docs/en/HOSTS.md)
(OpenCode-only plugins/hooks/security/desktop tools are not ported to other
hosts; models are configured inside each host).

## Requirements

- [OpenCode](https://opencode.ai) 2.x (validated with **2.4.4**)
- Node.js **18.17+**
- Git (optional, for the repo and the `ocm_git_summary` tool)

Optional tools (detected by `ocm tools` and `ocm doctor`):

- **DeepSeek Harness** (`dsh`) for the official `dsh-cua` Computer Use MCP
- Security CLIs (`semgrep`, `gitleaks`, `trivy`, `nmap`, `nuclei`, `ffuf`,
  `sqlmap`, `nikto`, `osv-scanner`...) and `docker`/`gh`/`python`/`uvx`
- `ffmpeg`/`ffprobe`, ImageMagick (`magick`), Python/Pillow or Node `sharp`
  for media editing

## Installation

### 0. Guided setup (recommended first run)

```bash
npx opencode-master setup
```

The wizard asks for scope (global/project), provider, image model, curated
MCPs and skills profile — Enter accepts the default at each step — then
installs. With `ocm setup --detect`, it reads the project manifests
(package.json, pyproject, go.mod, Dockerfile…) and suggests rules packs and
MCPs that match your stack; `ocm detect` shows that analysis without
installing anything, and `ocm demo` delivers the 60-second first win:
detection, the exact setup command and the first task to delegate. In
scripts/CI, `ocm setup --yes` takes the defaults without prompts. Afterwards, `ocm doctor --ping` verifies the installation **and**
tests whether the provider endpoint answers with your key; `ocm update`
compares against npm and reinstalls preserving scope and provider
(`--check` only reports).

Choose **one** manual approach:

### 1. Via npx (published npm package)

```bash
# Global (~/.config/opencode) — applies to all projects
npx opencode-master install

# Local to the current project (.opencode/ + opencode.jsonc + AGENTS.md block)
npx opencode-master install --scope project

# Include curated MCPs
npx opencode-master install --mcp dsh-cua,playwright,pentest-method

# Pick the default image model (default: google/gemini-3-pro-image)
npx opencode-master install --image-model google/gemini-3-pro-image

# Other hosts
npx opencode-master install --scope project --host cursor
npx opencode-master install --scope project --host codex
npx opencode-master install --scope project --host antigravity
```

### 2. From source

```bash
git clone https://github.com/diegobelarmino/opencode-master.git
cd opencode-master
npm install
node bin/ocm.mjs install            # global
node bin/ocm.mjs install --scope project --dir /path/to/project
```

The installer is **non-destructive**:

- Safely merges `opencode.jsonc` preserving comments and other keys (`mcp`,
  `permissions`, etc.) via `jsonc-parser`; saves previous values to restore on
  `uninstall`.
- Never overwrites existing files not owned by OCM (use `--force`).
- In `project` scope, adds a managed block to `AGENTS.md`.
- `--dry-run` shows the plan without writing anything.
- Cursor/Codex/Antigravity installs keep their own manifest and restore user
  MCP/rules/AGENTS content on `ocm uninstall --host <name>`.

### 3. Provider and model (OpenCode)

The default is **`opencode-go/deepseek-v4.1-flash`** for most agents and
**`opencode-go/deepseek-v4-pro`** for `planner`, `architect`, `pentester` and
`cross-reviewer`.

```bash
# Default (OpenCode Go — use /models in OpenCode if needed)
npx opencode-master install

# Official DeepSeek API (DEEPSEEK_API_KEY)
npx opencode-master install --provider deepseek

# OpenAI-compatible gateway (OpenRouter, LiteLLM, vLLM...)
npx opencode-master install --provider openai-compatible \
  --provider-id gateway --base-url https://gateway.example.com/v1 \
  --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 --model-id deepseek-v4.1

# Local Ollama
npx opencode-master install --provider ollama --model ollama/qwen3-coder

# Any other LLM, inherit the session model
npx opencode-master install --inherit-model
```

| Preset | Standard model | Deep model | Env |
| --- | --- | --- | --- |
| `opencode-go` (default) | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4-pro` | — |
| `deepseek` | `deepseek/deepseek-flash` | `deepseek/deepseek-v4-pro` | `DEEPSEEK_API_KEY` |
| `opencode-free` | `opencode/deepseek-v4.1-flash-free` | same | — |
| `openai-compatible` | `--model`/`--model-id` | standard or `--deep-model` | `OCM_API_KEY` or `--api-key-env` |
| `ollama` | `--model ollama/<model>` | same | — |
| `anthropic` | `anthropic/claude-sonnet-5-5` | `anthropic/claude-opus-5-5` | `ANTHROPIC_API_KEY` |
| `openai` | `openai/gpt-6.1-sol` | `openai/gpt-6.1-terra` | `OPENAI_API_KEY` |

See [`docs/PROVIDERS.md`](docs/PROVIDERS.md) (PT) and [`examples/`](examples/).

## Using OCM in OpenCode

```text
/orchestrate Add OAuth authentication with tests
/plan Refactor the payments module
/tdd Implement shipping calculation with tests first
/code-review
/security
/verify
/pentest Assess the local API at http://localhost:3000 within authorized scope
/computer Open Notepad and type "hi"
/image Create a hero illustration for the landing page and wire it in the code
/n8n Create a webhook workflow that syncs orders to my CRM
/media Convert assets/hero.png to WebP, resize to 1600px and optimize
```

The default agent (`default_agent`) is `orchestrator`. It **does not edit files
directly**: every change goes to a writing specialist, then through verification
(`test-runner`) and review (`code-reviewer` / `security-reviewer`).

### Core OCM agents

| Agent | Mode | Default model | Permissions | Use for |
| --- | --- | --- | --- | --- |
| `orchestrator` | primary | flash | no edits; subagents only | Plan, delegate, verify and report |
| `explorer` | subagent | flash | read-only, no shell | Map code, trace flows, find symbols |
| `planner` | subagent | pro | read-only, no shell | Phased implementation plan |
| `architect` | subagent | pro | read-only, no shell | Architecture decisions, trade-offs, ADRs |
| `implementer` | subagent | flash | edit + shell | Bounded task implementation with minimal diff |
| `tdd-guide` | subagent | flash | edit + shell | Red → Green → Refactor with evidence |
| `test-runner` | subagent | flash | shell + read, no edit | Typecheck, lint, tests, coverage, build |
| `code-reviewer` | subagent | flash | read + shell, no edit | Fresh-context review with `file:line` |
| `security-reviewer` | subagent | flash | read + shell, no edit | OWASP Top 10 (2025), secrets, auth, injection |
| `build-error-resolver` | subagent | flash | edit + shell | Fix build/type/lint with minimal diff |
| `refactor-cleaner` | subagent | flash | edit + shell | Remove dead code/duplication |
| `doc-updater` | subagent | flash | edit + shell | Update README/docs/examples/changelog |
| `pentester` | subagent | pro | read-only; shell asks approval | Authorized security assessment + remediation plan |
| `computer-use` | subagent | flash (1214) | desktop operator; safety rules | GUI apps via `dsh-cua` MCP or `ocm_desktop_*` |
| `image-designer` | subagent | flash | edit + shell | Analyze project, generate with `generate_image`, vision QA, optimize and wire into code |
| `cross-reviewer` | subagent | pro | read-only, no shell/edit | Independent second opinion (point `model` to another provider for cross-provider review) |
| `automation-engineer` | subagent | flash | edit + shell | n8n workflows, webhooks, API `/api/v1`, `n8n-mcp` validation |
| `media-editor` | subagent | flash | edit + shell | Edit/process images, video and audio locally (ffmpeg/ImageMagick) |

### Commands

| Command | Agent | What it does |
| --- | --- | --- |
| `/orchestrate` | `orchestrator` | Full multi-agent workflow for a task |
| `/plan` | `planner` | Detailed plan (waits for confirmation before implementing) |
| `/implement` | `implementer` | Bounded, verified implementation |
| `/tdd` | `tdd-guide` | Tests first with evidence report |
| `/code-review` | `code-reviewer` | Fresh-context diff review |
| `/security` | `security-reviewer` | Code security review |
| `/verify` | `test-runner` | PASS/FAIL/NOT CONFIGURED checks table |
| `/build-fix` | `build-error-resolver` | Fix build/type errors |
| `/refactor-clean` | `refactor-cleaner` | Dead code/duplication cleanup |
| `/update-docs` | `doc-updater` | Sync documentation with code |
| `/pentest` | `pentester` | Authorized security assessment (local → recon → findings → remediation) |
| `/computer` | `computer-use` | Desktop app task with observe → act → verify loop |
| `/image` | `image-designer` | Analyze project, generate image, optimize, place and wire it in the code |
| `/n8n` | `automation-engineer` | Design, validate, implement or debug an n8n workflow/API integration |
| `/media` | `media-editor` | Edit, convert, optimize or process images, video and audio locally |

### Core skills

| Skill | When active |
| --- | --- |
| `deepseek-playbook` | Model routing, variants, prompting, Computer Use and failure recovery |
| `multi-agent-orchestration` | Brief contracts, parallelism, fan-out/fan-in, repair loop |
| `tdd-workflow` | Runner detection, RED/GREEN/REFACTOR, edge cases, coverage |
| `verification-loop` | Typecheck, lint, tests, coverage, build and secret scan |
| `coding-standards` | Immutability, function/file size, validation, errors |
| `security-review` | OWASP Top 10 (2025) checklist and report format |
| `context-budget` | Keep context lean with subagents and targeted reads |
| `pentest-workflow` | Authorized security assessment lifecycle, scope, tools, report |
| `computer-use` | Observe → act → verify loop with `dsh-cua` or `ocm_desktop`, safety rules |
| `image-generation` | Project analysis, model/prompt choice, vision QA, optimization, destination and integration |
| `n8n-automation` | n8n REST API `/api/v1`, webhooks, workflow JSON, `n8n-mcp`, secrets, retries, idempotency, troubleshooting |
| `media-editing` | Local media editing: ffmpeg, ImageMagick, sharp/Pillow, `ffmpeg-media`, recipes, QA and safety |
| `secrets-vault` | OS credential vault (`ocm secrets`): purpose/source/env metadata, `exec` without printing secrets, MCP `{env:...}` injection |

## OS credential vault (`ocm secrets`)

Values are stored in the **operating system vault** — Windows DPAPI
(`CurrentUser` / encrypted `secrets.dpapi.json`), macOS Keychain or Linux
libsecret (`secret-tool`) — **never plaintext in the repo**. Local metadata
(`.ocm/secrets.json` or `~/.config/opencode/ocm/secrets.json`) contains only
what the AI needs to know **what each credential is for and where it came
from**: `id`, `label`, `provider`, `env`, `purpose`, `source`, `owner`,
`notes`, `backend` and timestamps — **no value**.

```bash
ocm secrets backend                              # active backend and availability
ocm secrets list [--json]                        # metadata; value masked ********
ocm secrets show <id> [--json] [--reveal]        # metadata; --reveal prints value
ocm secrets add <id> --env VAR --label "..." --purpose "..." --source "..." --value-stdin
ocm secrets update <id> --purpose "..." --notes "..." --value-stdin
ocm secrets remove <id>
ocm secrets exec <id[,id...]> -- <command>       # inject env into command without printing
ocm secrets exec --all -- opencode               # inject everything so MCP {env:...} works
```

- If the OS backend is unavailable, the command **fails closed** (no plaintext
  fallback).
- `list`/`show` mask the value; `exec` is the recommended path. Use `reveal`
  only when truly necessary and never echo it in answers/logs.
- `.ocm/secrets*.json` is gitignored and edit-protected by OCM hooks; manage it
  through `ocm secrets`.
- Details and security rules: [`docs/en/CREDENTIALS.md`](docs/en/CREDENTIALS.md).

## Memory, sessions, instincts and worktrees

```bash
ocm memory save --title "Auth design" --content "JWT with rotation..." --kind decision --tags auth
ocm memory search "rotation" --json
ocm sessions save --title "OAuth work" --content "Done: endpoints; Pending: refresh tests"
ocm sessions resume latest
ocm sessions inspect --limit 5                   # read-only OpenCode sessions DB view
ocm instincts add "Validate input at boundary" --trigger "external input" --action "validate and reject invalid shapes" --domain security
ocm instincts list|status|suggest [--apply]|export|import|evolve
ocm worktree status|create|remove|plan|cleanup   # native git worktrees/orchestration
ocm canvas plan open .ocm/plans/feature.plan.md
ocm canvas ui open components/card.html --viewport mobile
```

Default scope is `project` (`.ocm/`); use `--scope global` for
`~/.config/opencode/ocm/`. The memory vault is **local Markdown/JSON without
encryption** — never store credentials there; use `ocm secrets`.

## MCPs and host tools

```bash
ocm mcp list                          # catalog + status
ocm mcp add dsh-cua,playwright        # adds and backs up previous state
ocm mcp add n8n-mcp,ffmpeg-media      # automation + media
ocm mcp add jira,linear,notion        # integration presets
ocm mcp remove playwright             # restores/removes only what OCM manages
ocm install --mcp pentest-method      # install OCM + MCPs together
```

See [`docs/en/MCP.md`](docs/en/MCP.md) for the full catalog, env requirements
and security notes. MCP presets referencing `{env:VAR}` never contain literal
keys; launch the host through `ocm secrets exec --all -- <host>` to resolve
them.

## Environment variables

| Variable | Effect |
| --- | --- |
| `OCM_SECURITY_ALLOWLIST` | Allowed hosts for network security tools (`host,*.domain.com`) |
| `OCM_DESKTOP_CONTROL=1` | Enable control tools in `ocm_desktop_*` |
| `DSH_CUA_CONSENT` | `dsh-cua` MCP consent: `elicit` (default) or `allow` |
| `N8N_API_URL` / `N8N_API_KEY` | n8n Public API URL and key (used by `n8n-mcp` and integrations) |
| `N8N_MCP_ACCESS_TOKEN` | Optional n8n native MCP token (extra `n8n-mcp` features) |
| `FFMPEG_SKILL_ROOTS` | Allowed media directories for the `ffmpeg-media` MCP |
| `OCM_HOOK_PROFILE` | `ocm-hooks` profile: `minimal`, `standard` (default) or `strict` |
| `OCM_DISABLED_HOOKS` | Hook IDs to disable, comma-separated |
| `OCM_CONTEXT_WARN_CHARS` / `OCM_CONTEXT_WARN_INTERVAL` | Context monitor warning thresholds (defaults 250000 / 100000) |
| `OCM_CONTEXT_GATE_MODE` | `enforce` turns the warning into a checkpoint/stop instruction |
| `OCM_POWERSHELL` | Alternative PowerShell executable on Windows |
| `NO_COLOR` | Disable colors in CLI output |

## CLI `ocm`

```text
ocm install [options]      Install agents, commands, skills, plugins and config
ocm uninstall [--dry-run]  Remove only what OCM installed (restores config)
ocm doctor [--json]        Verify installation, config, MCP, env and tools
ocm mcp <list|add|remove>  Manage curated MCP servers
ocm rules <list|add|remove> Manage optional rules packs in AGENTS.md
ocm skills <list|profile|enable|disable> Control skill visibility/context profile
ocm memory <save|search|list|show|remove> Local memory vault
ocm sessions <save|list|show|resume|remove|inspect> Session checkpoints + DB view
ocm instincts <add|list|status|reinforce|promote|remove|export|import|evolve|suggest> Learned instincts
ocm secrets <backend|list|show|reveal|add|update|remove|exec> OS-backed credential vault
ocm worktree <status|create|remove|plan|cleanup> Native git worktrees/orchestration
ocm agentshield [path] [--json] AgentShield audit of agent/config surfaces
ocm canvas <plan|ui> ...   Local browser review canvases
ocm tools [--json]         Detect installed external tools
ocm list [--json]          List bundled agents, commands and skills
ocm models [--json]        Show provider presets and default models
ocm version                Print version
ocm help                   Full help
```

Useful `install` options: `--scope global|project` (default `global`),
`--dir <path>`, `--host opencode|cursor|codex|antigravity`, `--dry-run`,
`--force`, `--no-config`, `--with-agents-md`, `--inherit-model`, `--provider`,
`--model`, `--deep-model`, `--image-model`, `--no-image-model`,
`--skills-profile <minimal|core|full>`, `--mcp <ids>`, `--provider-id`,
`--provider-name`, `--base-url`, `--api-key-env`, `--model-id`,
`--model-name`, `--reasoning-field`, `--context-limit`, `--output-limit`.

## DeepSeek V4.1

- **Routing:** `flash` for execution, review and Computer Use; `pro` for
  planning, architecture, security analysis and cross-review. Adjust with
  `--model` / `--deep-model` or by editing `.opencode/agents/*.md`.
- **Sampling variants:** DeepSeek only applies `temperature` when thinking is
  disabled. See [`examples/opencode.deepseek-variants.jsonc`](examples/opencode.deepseek-variants.jsonc).
- **Execution discipline:** numbered prompts, short plan first, parallel reads,
  one writer at a time, fresh-context review, real command evidence and stop
  after two identical failures.

## Repository layout

```text
opencode-master/
├─ .opencode/
│  ├─ agents/              # 82 Markdown agents
│  ├─ commands/            # 109 commands
│  ├─ skills/              # 336 skills with support files
│  └─ plugins/
│     ├─ ocm/              # base plugin: ocm_git_summary + OCM reminder
│     ├─ ocm-security/     # 7 security/pentest/AgentShield tools
│     ├─ ocm-desktop/      # 12 desktop tools (computer-use fallback)
│     └─ ocm-hooks/        # pre/post-tool guardrails (23 hooks + hookify)
├─ rules/                  # 22 optional rules packs (common, typescript...)
├─ bin/ocm.mjs             # CLI entry point
├─ src/                    # CLI, installer, hosts, doctor, presets, config, MCP, secrets, vault, worktrees
├─ examples/               # sample configs (providers, MCPs and image)
├─ docs/                   # ARCHITECTURE, PROVIDERS, COMPUTER-USE, SECURITY, MCP, IMAGE-GENERATION, HOSTS, CREDENTIALS, ECC-PARITY
├─ test/                   # tests (node --test + tsx)
```

## Documentation

- [`docs/en/QUICKSTART.md`](docs/en/QUICKSTART.md) — install and first steps (English)
- [`docs/en/HOSTS.md`](docs/en/HOSTS.md) — OpenCode, Cursor, Codex, Antigravity matrix and limitations
- [`docs/en/CREDENTIALS.md`](docs/en/CREDENTIALS.md) — OS credential vault and MCP env injection
- [`docs/en/MCP.md`](docs/en/MCP.md) — curated MCP catalog and security
- Portuguese docs in [`docs/`](docs/): ARCHITECTURE, PROVIDERS, COMPUTER-USE,
  SECURITY, IMAGE-GENERATION, MCP, HOSTS, CREDENTIALS, ECC-PARITY

## License

MIT — see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
