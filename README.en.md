# OpenCode Master (OCM)

[Português](README.md) | **English**

Complete multi-agent system for **OpenCode 2**, tuned for **DeepSeek V4.1** —
including **Computer Use**, **project-aware image generation** (Gemini 3 /
any connected image API), **media editing** (ffmpeg/ImageMagick), **n8n
automation** (API + MCP), **authorized reverse engineering** (binaries, mobile,
firmware, protocols and defensive malware), **MultiDive Security** (local
authorized audits with two graphs, workers and evidence), **frontend/UI** (Web,
responsive, iOS, Android, React Native/Expo, Flutter), **production VPS**,
**OS-backed credential vault**, **security/pentest kit** and **curated MCPs** —
working with any OpenCode provider/LLM (DeepSeek official, OpenCode Go,
OpenAI-compatible gateways, Ollama, Anthropic, OpenAI...).

> **Complete, curated catalog:** **92 agents, 386 skills, 123 commands and
> 6 plugins** in native OpenCode 2 format, covering language review, testing,
> databases, security, reverse engineering, frontend/UI, VPS, performance,
> documentation and automation. The `core` profile advertises **37 skills**
> (visible OCM-origin) and keeps the other **349** hidden/loadable via
> `@skill-id` or the `full` profile. Includes
> **23 hook guardrails** with configurable rules (`ocm-hooks`), **22 optional
> rules packs**, **context profiles** (core/minimal/full), **persistent
> memory** with session and instinct vaults, a built-in **memory MCP**
> (`ocm-memory`), **local planning/UI canvases**, **OpenCode session database
> inspection**, **native Git worktree orchestration**, **local MultiDive
> Security** (no Postgres, Docker or separate backend) and an **OS credential
> vault** (`ocm secrets`). Browse the full catalog with `ocm list`.

> **Orchestrator + specialists:** the primary agent (`orchestrator`) plans,
> delegates to specialist subagents with clean context in parallel batches and
> queues, and verifies results with evidence before answering.

```text
plan → delegate → implement/test → review + security → verify → report
                                   ├─ security team (MultiDive: planner/recon/code/web/validator/judge)
                                   ├─ frontend-designer (Web/responsive/iOS/Android/RN/Flutter)
                                   ├─ vps-engineer (authorized Linux VPS)
                                   ├─ computer-use (desktop/browser)
                                   ├─ pentester (authorized security testing)
                                   └─ reverse-engineer / malware-analyst (authorized RE)
```

## What's included

| Component | Count | Contents |
| --- | ---: | --- |
| Agents | 92 | `orchestrator` + 91 specialists, including the MultiDive Security team (`security-planner`, `security-recon-worker`, `security-code-worker`, `security-web-worker`, `security-validator`, `security-judge`), `frontend-designer`, `vps-engineer`, `pentester`, `reverse-engineer`, `malware-analyst`, `computer-use`, `image-designer`, `cross-reviewer`, `automation-engineer`, `media-editor`, language reviewers, `e2e-runner`, `database-reviewer`, `docs-lookup` and `performance-optimizer` |
| Commands | 123 | Ready-made planning, review, security, reverse-engineering, frontend, VPS and delivery flows (`/security-audit`, `/frontend`, `/vps`, `/security-scan`, `/reverse`, `/re-static`, `/go-review`, `/evolve`, `/prp-plan`, `/plan-canvas`, `/multi-plan`...) |
| Skills | 386 | Knowledge library with supporting files; the `core` profile advertises 37 primary skills and keeps the other 349 loadable on demand via `@skill-id`; includes 30 original frontend/UI skills |
| Plugins V2 | 6 | `ocm` (git summary + `ocm_command` + reminder), `ocm-security` (7 tools incl. AgentShield), `ocm-desktop` (12 tools), `ocm-re` (3 reverse-engineering tools), `ocm-hooks` (23 guards/notices + hookify), `multidive-security` (`ocm_security_call` over the local engine) |
| Vaults/CLI | — | `ocm memory`, `ocm sessions`, `ocm instincts`, `ocm secrets`, `ocm worktree`, `ocm agentshield`, `ocm canvas`, `ocm rules`, `ocm skills`, `ocm mcp`, `ocm security`, `ocm doctor`, `ocm tools` |
| Canvas/MCP extras | 3 | Local Plan Canvas and UI Canvas (`ocm canvas plan\|ui`); MCP presets `ocm-memory`, `firecrawl`, `exa`, `jira`, `linear`, `notion` |
| Rules packs | 22 | `common`, `typescript`, `python`, `react`, `golang`, `rust`, `java`, ... optional via `ocm rules add` |
| Curated MCPs | 22 | `dsh-cua`, `open-computer-use`, `playwright`, `chrome-devtools`, `context7`, `sequential-thinking`, `memory`, `ocm-memory`, `firecrawl`, `exa`, `n8n-mcp`, `ffmpeg-media`, `elevenlabs`, `jira`, `linear`, `notion`, `pentest-anything`, `pentest-method`, `ghidra-mcp`, `frida-mcp`, `jadx-mcp`, `mitmproxy-mcp` (`playwright` optional for visual QA, `mitmproxy-mcp` optional for audit TLS, `elevenlabs` remote OAuth for voice/captions/audio) |
| CLI | 1 | `ocm` — install, doctor, uninstall, mcp, tools, list, models |

Everything is **native OpenCode 2**: agent Markdown files with V2 frontmatter
(`mode`, `model`, `permissions`), V2 commands, skills in `.opencode/skills/`
and V2 plugins (`Plugin.define`).

## Supported hosts

**OpenCode 2** is the primary host (all features: agents, skills, commands,
plugins/hooks including the `multidive-security` plugin and `security-engine/`,
security/reverse-engineering/desktop tools, models and `generate_image`).
Claude Code, Cursor, Codex and Antigravity get native adapter installs with
rules, agents (92), visible profile skills, commands (123) and MCPs converted
to each host's format:

```bash
ocm install --scope project --host claude       # .claude/ + CLAUDE.md + .mcp.json (agents, skills, commands, rules)
ocm install --scope project --host cursor       # .cursor/ (rules, agents, skills, commands, mcp.json)
ocm install --scope project --host codex        # .codex/ + .agents/skills + AGENTS.md + config.toml
ocm install --scope project --host antigravity  # .agents/ (rules, agents, skills, workflows, mcp_config.json)
ocm install --scope project --host opencode     # default (full)
ocm doctor --host claude --scope project        # per-host verification
```

See the full support matrix and limitations in [`docs/en/HOSTS.md`](docs/en/HOSTS.md)
(OpenCode-only plugins/hooks including `multidive-security` and native tools
are not ported; the `ocm security` CLI remains a local human terminal interface;
models are configured inside each host).

## Requirements

- [OpenCode](https://opencode.ai) 2.x (validated with **2.4.4**)
- Node.js **22.5+**
- Git (optional, for the repo and the `ocm_git_summary` tool)

Optional tools (detected by `ocm tools` and `ocm doctor`):

- **DeepSeek Harness** (`dsh`) for the official `dsh-cua` Computer Use MCP
- Security CLIs (`semgrep`, `gitleaks`, `trivy`, `nmap`, `nuclei`, `ffuf`,
  `sqlmap`, `nikto`, `osv-scanner`...) and `docker`/`gh`/`python`/`uvx`
- `ffmpeg`/`ffprobe`, ImageMagick (`magick`), Python/Pillow or Node `sharp`
  for media editing
- Reverse-engineering CLIs (`java`/JDK 17+, Ghidra `analyzeHeadless`,
  `rizin`/`radare2`, `objdump`/`readelf`/`strings`/`file`, `gdb`/`lldb`,
  `x64dbg`/`windbg`, `frida`, `jadx`/`apktool`, `binwalk`/`unblob`,
  `yara`/`capa`, `tshark`/`mitmproxy`, `qemu-system-x86_64`, `upx`,
  `ilspycmd`/`dotnet`, `wasm2wat`...) — see [`docs/REVERSE-ENGINEERING.md`](docs/REVERSE-ENGINEERING.md) (PT)
- Local project `playwright`/`playwright-core` (optional) for frontend capture
  and pixel-diff — see [`docs/FRONTEND.md`](docs/FRONTEND.md) (PT)
- Key-based SSH access (optional) for the VPS workflow — see
  [`docs/VPS.md`](docs/VPS.md) (PT); MultiDive Security requires no Postgres,
  Docker or external dependencies

## Installation

### Installation in 3 steps

Choose how to run it:

**Option A — recommended to get the `ocm` command in your terminal (global install):**

```bash
npm install -g opencode-master
ocm setup
```

The package exposes both `ocm` and `opencode-master` bins; this also works with
`pnpm add -g opencode-master` or `bun add -g opencode-master`. With the global
CLI, use `ocm setup`, `ocm doctor --ping` and `ocm update --check`.

**Option B — no global install (npx):**

```bash
npx -y opencode-master@latest setup
```

Runs immediately but does **not** add `ocm` to your PATH; use Option A if you
want the short command in any terminal. With npx, verify with
`npx -y opencode-master@latest doctor --ping` and update with
`npx -y opencode-master@latest update`.

1. **Run the setup wizard** (requires Node.js 22.5+): use one of the commands above.
2. **Answer the wizard** — Enter accepts the default at each prompt; `Ctrl+C`
   or answering `n` cancels without installing anything.
3. **Open OpenCode** in your project and ask for `/orchestrate <task>` (or
   `/plan <task>`). To verify the install and provider:

   ```bash
   ocm doctor --ping                            # global CLI (Option A)
   npx -y opencode-master@latest doctor --ping  # via npx (Option B)
   ```

The guided wizard uses these defaults:

| Question | Default | Options |
| --- | --- | --- |
| Scope | global (`~/.config/opencode`) | global (all projects) or project (`.opencode/`) |
| Provider | `opencode-go` | DeepSeek, OpenCode Go/Free, OpenAI-compatible gateway, Ollama, Anthropic, OpenAI |
| Image model | `google/gemini-3-pro-image` | Gemini 3 Pro/Flash, GPT Image 2, Grok Imagine or none |
| MCPs | none | curated presets (Context7, Playwright, Sequential Thinking...) |
| Skills profile | `core` | `minimal`, `core` or `full` |

The installer safely merges `opencode.jsonc`, preserves comments and existing
keys, and keeps a manifest for rollback. Default output is compact (config,
`AGENTS.md`, conflicts and the summary); use `--verbose` to list every file and
`--dry-run` to preview the plan without writing.

### Non-interactive install (CI/scripts)

```bash
npx -y opencode-master@latest setup --yes --detect --scope project
```

`--yes` accepts the defaults (also used automatically when stdin is not a TTY),
`--detect` reads the project manifests and suggests scope/MCPs, and `--scope`
selects global or project. `ocm detect` shows that analysis without installing
anything, and `ocm demo` delivers the 60-second first win: detection, the exact
setup command and the first task to delegate. Afterwards, `ocm doctor --ping`
verifies the installation **and** tests whether the provider endpoint answers
with your key; `ocm update` compares against npm and reinstalls preserving
scope and provider (`--check` only reports).

### 1. Via npx (published npm package)

```bash
# Global (~/.config/opencode) — applies to all projects
npx -y opencode-master@latest install

# Local to the current project (.opencode/ + opencode.jsonc + AGENTS.md block)
npx -y opencode-master@latest install --scope project

# Include curated MCPs
npx -y opencode-master@latest install --mcp dsh-cua,playwright,pentest-method

# Pick the default image model (default: google/gemini-3-pro-image)
npx -y opencode-master@latest install --image-model google/gemini-3-pro-image

# Other hosts
npx -y opencode-master@latest install --scope project --host cursor
npx -y opencode-master@latest install --scope project --host codex
npx -y opencode-master@latest install --scope project --host antigravity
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
  `permissions`, etc.) via `jsonc-parser`; saves previous values in the
  manifest to restore on `uninstall`.
- Never overwrites existing files not owned by OCM (use `--force`).
- In `project` scope, adds a managed block to `AGENTS.md`.
- `--dry-run` shows the plan without writing anything and `--verbose` lists
  every file.
- Cursor/Codex/Antigravity installs keep their own manifest and restore user
  MCP/rules/AGENTS content on `ocm uninstall --host <name>`.

### 3. Provider and model (OpenCode)

The default is **`opencode-go/deepseek-v4.1-flash`** for most agents and
**`opencode-go/deepseek-v4-pro`** for `planner`, `architect`, `pentester` and
`cross-reviewer`.

```bash
# Default (OpenCode Go — use /models in OpenCode if needed)
npx -y opencode-master@latest install

# Official DeepSeek API (DEEPSEEK_API_KEY)
npx -y opencode-master@latest install --provider deepseek

# Native OpenRouter (OPENROUTER_API_KEY)
npx -y opencode-master@latest install --provider openrouter

# OpenAI-compatible gateway (LiteLLM, vLLM, custom proxies)
npx -y opencode-master@latest install --provider openai-compatible \
  --provider-id gateway --base-url https://gateway.example.com/v1 \
  --api-key-env GATEWAY_API_KEY \
  --model gateway/deepseek-v4.1 --model-id deepseek-v4.1

# Local Ollama
npx -y opencode-master@latest install --provider ollama --model ollama/qwen3-coder

# Any other LLM, inherit the session model
npx -y opencode-master@latest install --inherit-model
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
| `openrouter` | `openrouter/deepseek/deepseek-v4.1-flash` | `openrouter/deepseek/deepseek-v4-pro` | `OPENROUTER_API_KEY` |

See [`docs/PROVIDERS.md`](docs/PROVIDERS.md) (PT) and [`examples/`](examples/).

### Update, roll back and uninstall

```bash
# Global CLI (Option A)
ocm update --check
ocm update
ocm uninstall --dry-run
ocm uninstall

# Via npx (Option B)
npx -y opencode-master@latest update --check   # compare with npm only
npx -y opencode-master@latest update --check --json  # machine-readable check for agents/automation
npx -y opencode-master@latest update           # reinstall preserving scope and provider
npx -y opencode-master@latest uninstall --dry-run
npx -y opencode-master@latest uninstall
```

`update` re-runs the installer keeping your scope and provider. `uninstall`
removes only what OCM installed and restores the previous `opencode.jsonc`
from the manifest (files you modified locally are kept unless you pass
`--force`). The installer is non-destructive: always preview with `--dry-run`
first and keep the manifest for rollback.

The `ocm` plugin also checks npm at session start (6-hour cache, without
blocking startup) and injects a short context notice **only when the installed
version is outdated**; the agent then tells you and can run `ocm update`. Use
`ocm update --check --json` for a quick on-demand check; disable the automatic
check with `OCM_UPDATE_CHECK=0`.

### Troubleshooting

- **Node.js**: OCM requires **Node.js 22.5+**; install Node.js 22 LTS and run the command again.
- **`npx` using a stale cache**: use `npx -y opencode-master@latest setup` (`@latest` avoids old cached versions).
- **Conflicts with existing files**: preview with `--dry-run` and only use `--force` deliberately to overwrite files not created by OCM.
- **Commands or agents do not show up**: restart or reload OpenCode after installing and confirm with `ocm doctor`.
- **Provider not authenticated**: connect with `/connect` inside OpenCode or set the provider environment variable (e.g. `DEEPSEEK_API_KEY`).
- **Windows**: the same commands work in PowerShell.

## Using OCM in OpenCode

```text
/orchestrate Add OAuth authentication with tests
/plan Refactor the payments module
/tdd Implement shipping calculation with tests first
/code-review
/security
/verify
/pentest Assess the local API at http://localhost:3000 within authorized scope
/security-audit Run an authorized MultiDive audit on staging.example.com (confirmed scope and window)
/reverse Analyze the authorized binary ./build/app (scope and isolated workspace)
/re-static Run static triage on ./samples/service.elf with evidence
/computer Open Notepad and type "hi"
/image Create a hero illustration for the landing page and wire it in the code
/n8n Create a webhook workflow that syncs orders to my CRM
/media Convert assets/hero.png to WebP, resize to 1600px and optimize
/frontend Build a responsive checkout screen (mobile + desktop) with loading/error/empty states
/vps Audit the staging.example.com host (read-only, deploy_staging key)
```

The default agent (`default_agent`) is `orchestrator`. It **does not edit files
directly**: every change goes to a writing specialist, then through verification
(`test-runner`) and review (`code-reviewer` / `security-reviewer`). When the
project uses Git, it also acts as a **Git specialist**: inspects
status/branch/remotes, keeps documentation as instructed, stages only intended
files, uses `commit-reviewer`/`git-workflow` for Conventional Commits messages,
and commits/pushes verified changes (never force-pushing or rewriting shared
history without explicit approval).

**Parallel batches and queues:** the orchestrator fans out independent read-only
subagents in parallel batches and performs fan-in before deciding. Writing
specialists run in parallel only on disjoint file sets or separate worktrees;
when they share files they serialize per file set and integrate/verify after
fan-in. Dedicated queues: MultiDive `intents.jsonl` (workers claim only their
own role intents) and `ocm worktree plan` (materializes `task.md`/`handoff.md`/
`status.md` per worker); the orchestrator never claims intents on behalf of
workers.

Any `/` slash command can be listed or invoked by the agent itself with the
`ocm_command` tool (omitting `command` lists all commands; passing `command` +
`arguments` queues it on the current session). The orchestrator/primary agent
can invoke any registered slash command; read-only subagents are limited to
commands targeting their own agent. It only queues registered `/` commands and
never runs shell; shell commands require approval via the shell tool.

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
| `media-editor` | subagent | flash | edit + shell | Edit video/images/audio with ffmpeg, captions/subtitles (transcribe, time, burn or soft-mux), voiceover/music/SFX via ElevenLabs MCP, ducking/loudness mix, ImageMagick, sharp/Pillow and `ffmpeg-media`; preserve originals and verify with vision/ffprobe |
| `reverse-engineer` | subagent | pro | read-only; shell asks approval | Authorized reverse engineering (binaries, mobile, firmware, protocols, formats, bytecode) with scope, isolated copy and evidence |
| `malware-analyst` | subagent | pro | read-only; shell asks approval | Defensive malware/suspicious-file analysis in an isolated lab, IOCs and MITRE report |
| `security-planner` | subagent | pro | read-only; no shell | MultiDive: decomposes goals into testable criteria, plans intents and replans from snapshots |
| `security-recon-worker` | subagent | flash | read-only; shell asks approval | MultiDive: claims `recon`, in-scope discovery/fingerprinting, records assets/facts/traffic/evidence |
| `security-code-worker` | subagent | flash | read-only; shell asks approval | MultiDive: claims `code`, read-only local source/config/artifact analysis |
| `security-web-worker` | subagent | flash | read-only; shell asks approval | MultiDive: claims `web`, safe in-scope HTTP/API checks, redacted traffic and evidence-bound findings |
| `security-validator` | subagent | pro | read-only; shell asks approval | MultiDive: claims `validation`, independently validates/dismisses findings and retests fixes (verifier != reporter) |
| `security-judge` | subagent | pro | read-only; no shell | MultiDive: final closure gate for goals/evidence/retests, finalizes audit and report |
| `frontend-designer` | subagent | pro | edit + shell (project scope) | Web and responsive/adaptive, iOS, Android, React Native/Expo and Flutter: design, build, motion, accessibility and visual QA |
| `vps-engineer` | subagent | pro | scoped local edits; shell/SSH asks approval | Authorized Linux VPS: audit, hardening/anti-lockout, provisioning, proxy/TLS, containers, backups and monitoring |

### Commands

| Command | Agent | What it does |
| --- | --- | --- |
| `/orchestrate` | `orchestrator` | Full multi-agent workflow for a task |
| `/ocm` | `orchestrator` | Short alias for `/orchestrate` (same multi-agent workflow) |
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
| `/security-audit` | `orchestrator` | Authorized MultiDive audit: scope, planner, recon/code/web workers, validation, judge and report (human approval for sensitive actions) |
| `/frontend` | `frontend-designer` | Frontend design/engineering and visual QA across Web/responsive, iOS, Android, React Native/Expo or Flutter |
| `/computer` | `computer-use` | Desktop app task with observe → act → verify loop |
| `/image` | `image-designer` | Analyze project, generate image, optimize, place and wire it in the code |
| `/n8n` | `automation-engineer` | Design, validate, implement or debug an n8n workflow/API integration |
| `/media` | `media-editor` | Edit video with ffmpeg, captions/subtitles, add voiceover/music/SFX and mix with ducking/loudness (ElevenLabs MCP), process images and audio |
| `/reverse` | `reverse-engineer` | Authorized RE entry point: scope, isolated workspace, triage and mode routing |
| `/re-static` | `reverse-engineer` | Authorized static analysis: format, architecture, sections, imports, strings, entropy, targeted decompilation |
| `/re-dynamic` | `reverse-engineer` | Dynamic analysis/debugging in an approved isolated sandbox/VM (snapshots, tracing, Frida, emulation) |
| `/re-mobile` | `reverse-engineer` | Authorized Android/iOS app reverse engineering (jadx, apktool, Frida, IPA tooling) |
| `/re-managed` | `reverse-engineer` | Managed code and bytecode (.NET/IL, JVM/Kotlin, Python, Lua, WASM, JS/Hermes, Electron asar) |
| `/re-firmware` | `reverse-engineer` | Authorized firmware/IoT extraction and analysis (binwalk/unblob, filesystems, bootloader, QEMU) |
| `/re-malware` | `malware-analyst` | Defensive triage and analysis of a suspicious sample in an isolated lab (static first, IOCs, MITRE) |
| `/re-protocol` | `reverse-engineer` | Authorized protocol and traffic reversing (pcap/tshark, mitmproxy, framing, schema, safe replay) |
| `/re-patch` | `reverse-engineer` | Format reconstruction, patching, hooking or reimplementation for interoperability (Kaitai, LIEF, Capstone, Frida) |
| `/re-report` | `reverse-engineer` | Consolidate evidence into a structured report with `seen`/`inferred`/`unknown` tags, hashes, offsets, redaction and handoff |
| `/vps` | `vps-engineer` | Audit, harden, provision or deploy an authorized Linux VPS with SSH/firewall, TLS, containers, backups and monitoring |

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
| `media-editing` | Professional video/audio/image editing: ffmpeg, captions/subtitles (transcription, timing, styling, burn/soft-mux), voiceover/music/SFX via ElevenLabs MCP, ducking/loudness mixes, ImageMagick, sharp/Pillow, `ffmpeg-media`, QA and safety |
| `secrets-vault` | OS credential vault (`ocm secrets`): purpose/source/env metadata, `exec` without printing secrets, MCP `{env:...}` injection |
| `reverse-engineering-workflow` | Flagship authorized RE lifecycle skill: scope, isolation, inventory, evidence levels, handoff, reporting and routing (`references/report-template.md`, `references/authorization-checklist.md`) |
| `reverse-engineering-toolchain` | Tool selection and install matrix per domain, with lab isolation, licenses and environment hygiene |
| `binary-static-analysis` | Read-only static analysis of PE/ELF/Mach-O/firmware: triage, packers/runtimes, sections, imports, strings, disassembly/decompilation with VA and offset |
| `binary-dynamic-analysis` | Authorized dynamic analysis in sandbox/VM/emulator: snapshots, network isolation, debugger, tracing, Frida, QEMU/Unicorn and rollback |
| `binary-format-reconstruction` | Proprietary format reconstruction from authorized samples, bounds-checked parsers, Kaitai Struct and differential testing |
| `binary-patching-reimplementation` | Spec-first planning and verified patching (LIEF/hex/Keystone/Capstone), Frida hooks and parity reimplementation; no DRM/license bypass |
| `mobile-reverse-engineering` | Static-first authorized Android/iOS analysis (APK/AAB/IPA, native libs, Flutter/RN/Unity); `android.md`/`ios.md` references |
| `managed-and-bytecode-re` | Authorized .NET/JVM/Python/Lua/WASM/JS/Electron asar analysis with isolated copies and evidence-backed decompilation |
| `firmware-reverse-engineering` | Authorized firmware/IoT acquisition and analysis: extraction, filesystems, bootloader/init, cross-toolchain and isolated emulation |
| `malware-analysis` | Defensive, authorized triage/analysis in an isolated lab: CAPA/YARA/ClamAV/DIE, sandboxed observation, defanged IOCs and ATT&CK |
| `protocol-reverse-engineering` | Authorized protocol/traffic reversing: capture, static correlation, framing/TLV/endianness, bounded harness and schema |
| `crypto-obfuscation-identification` | Identification of cryptography, encoding, obfuscation, packers and protectors in authorized samples without unlawful circumvention |
| `leanrea` | Bounded local CLI inspection for focused questions on shipped software (PE, Electron, formats, SQLite, JS bundles), separating evidence from inference |
| `multidive-security-engine` | Local MultiDive engine: two graphs, planner/worker/validator/judge lifecycle, `security.*` operations, `ocm_security_call`/`ocm security`, JSONL storage and budgets (no Postgres/Docker) |
| `security-audit-scope-guard` | Authorization/scope, metadata blocking, shell/HTTP guards, human-only approval gate, budgets, safe PoC and stop conditions |
| `security-traffic-evidence` | Traffic capture/redaction, caps/hashes, traffic roles, evidence binding and verification, validation/retest and PoE |
| `frontend-design-engineering` | Umbrella frontend workflow: project analysis, direction/tokens, craft, motion, responsiveness, accessibility, QA and handoff |
| `responsive-and-adaptive-design` | Mandatory for UI: mobile-first, container queries, fluid type, grids, overflow, responsive images, safe areas and test matrix |
| `playwright-visual-qa` | Visual/functional QA with Playwright MCP/CLI: viewports, states, keyboard/focus, reduced motion, console/network and screenshots |
| `ui-reference-replication` | User-supplied or AI-generated visual reference replication via `scripts/visual-diff.mjs`, diff metrics and deviation report |
| `vps-production-hardening` | Authorized VPS hardening: preflight, backups, updates, SSH key hardening with anti-lockout, firewall, fail2ban, sysctl, auditd/AIDE |
| `vps-provisioning` | End-to-end provisioning: provider firewall, OS bootstrap, deploy user/key, layout, DNS/TLS, deploy, migrations, rollback and verification |
| `vps-reverse-proxy-tls` | Nginx/Traefik/Caddy, server blocks/WebSocket/headers, rate limits, certbot/ACME, TLS hardening and validation |
| `vps-process-and-containers` | PM2 vs systemd vs Docker Compose, ecosystem/hardened units, Docker Engine, production compose, validation and updates |
| `vps-operations-backup-monitoring` | 3-2-1 backups, restic/borg/rsync, encrypted offsite, restore drills, uptime/TLS/disk monitoring, logs and runbooks |

The 30 original UI/frontend skills (including craft, motion, motion
review/audit, gestures, forms, navigation, feedback, data views, shadcn/Tailwind,
iOS/SwiftUI, Android/Compose, React Native/Expo and Flutter) are detailed in
[`docs/FRONTEND.md`](docs/FRONTEND.md) (PT). The 5 VPS skills are in
[`docs/VPS.md`](docs/VPS.md) (PT).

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

## Context profiles for the 386 skills

Default installation uses profile **`core`**: the 37 visible OCM-origin skills
(26 previous + 3 MultiDive Security + 5 VPS + 3 frontend entry skills) are
auto-advertised and the remaining 349 (specialized skills by stack and
domain) stay out of auto-advertisement (still installed and loadable
via `@skill-id` or the skill tool), avoiding thousands of tokens per request.

```bash
ocm skills list                      # visible/hidden by origin
ocm skills profile core              # default: 37 visible, rest on demand
ocm skills profile minimal           # only 4 essentials visible
ocm skills profile full              # all 386 visible
ocm skills enable accessibility      # make one skill visible
ocm skills disable tdd-workflow      # hide one specific skill
ocm install --skills-profile full    # choose the profile at install time
```

## MultiDive Security (authorized audits)

OCM ships the **MultiDive Security engine**, a local authorized-audit engine with
**two graphs** (project-scoped global Asset Graph + per-audit Exploration
Graph), planner → intent queue → workers (`recon`/`code`/`web`/`validation`) →
validator/retester → judge → report, redacted traffic-bound evidence and budgets.

> **Original OCM implementation:** `security-engine/` is original code from
> this repository. There is no PostgreSQL, Docker or separate backend — local
> JSON/JSONL state under `multidive-data/security/` (override
> `MULTIDIVE_DATA_DIR` / `OCM_SECURITY_DATA_DIR`; CLI `--data`). The installer
> copies `security-engine/` into the installed OpenCode root.

- **Agents:** `security-planner`, `security-recon-worker`,
  `security-code-worker`, `security-web-worker`, `security-validator` and
  `security-judge` (read-only, never self-approve, never create/start audits).
  The orchestrator runs `/security-audit <auditId>` only on an audit already
  created and started by a human; identities come from the principal and the
  engine enforces a role allowlist (`orchestrator` read-only;
  planner/workers/validator/judge scoped; unknown agents only `listOperations`).
- **Skills visible in `core`:** `multidive-security-engine`,
  `security-audit-scope-guard`, `security-traffic-evidence`.
- **Plugin `multidive-security` (`multidive.security`):** registers
  `ocm_security_call` `{ operation?, input? }`; omit `operation` to list
  operations, the agent-allowed subset and `humanOnly`. Human-only operations
  (`createProject`, `createAudit`, `startAudit`, `resumeAudit`,
  `approveAction`, `updateConfig`) are refused early by the plugin and by the
  engine. Resolves the engine only through trusted paths:
  `OCM_SECURITY_ENGINE` and `PLUGIN_DIR/../../security-engine/index.mjs`
  (installed); project/repo-root fallbacks were removed.
- **Human CLI:** `ocm security operations [--json]` and
  `ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]`
  (human principal); MultiDive desktop consumes operations through this local
  OpenCode Master surface. Human-only operations require an interactive
  terminal (`stdin.isTTY`) and the exact prompt `Human-only operation <op>.
  Type "APPROVE <op>" to confirm:` (~60s timeout; EOF/SIGINT/mismatch/non-TTY/
  pipe refuse without dispatching; no flag/env bypasses). `--principal` only
  sets the displayed id after confirmation; non-human-only operations remain
  non-interactive.

```bash
ocm security operations --json
# Human-only: run in an interactive TTY and type `APPROVE security.createAudit` at the prompt:
ocm security call security.createAudit --input @audit.json --json
ocm security call security.listApprovals --input '{"auditId":"aud_example","status":"pending"}' --json
# Approval is always human (agents never call this); interactive TTY:
# type `APPROVE security.approveAction` at the prompt:
ocm security call security.approveAction --input '{"auditId":"aud_example","approvalId":"apr_example","decision":"approve","reason":"Authorized window confirmed"}' --json
```

- **Safety:** scope fixed at audit creation (explicit authorization with
  `authorized: true` + `authorizedBy`; `createProject` has no scope),
  cloud/OS metadata always blocked, `checkScope`/`checkAction` resolve
  hostnames asynchronously (DNS failures fail closed; private/loopback/CGNAT/
  reserved resolved IPs pass only if explicitly in `scope.ips`/`cidrs`), strict
  ports, discovered assets never widen scope, wrappers/pipes do not inherit
  allow, budgets (`tokens`/`turns`/`toolCalls`/`requests`/`bytes`),
  `completeIntent` with `status: done|failed|blocked`/`summary?`/`hint?`,
  findings only `verified` with bound evidence/traffic, self-verification
  rejected, `proveGoal` does not auto-complete (only `finalizeAudit`
  judge/human closes; finalized audits are immutable), header/query/userinfo/
  body redaction and hashed capped blobs. The local proxy
  (`security-engine/traffic/proxy.mjs`) enforces scope on HTTP/`CONNECT` and
  pins the validated resolved IP (HTTPS `CONNECT` metadata-only; full TLS via
  optional `mitmproxy-mcp`). Shell commands outside the proxy rely on the guard
  plus approval.
- **Limitations:** no built-in TLS interception, no Postgres/Docker/multi-tenant;
  auth is the local OpenCode/CLI gate plus TTY confirmation; the TTY/allowlist
  gate is not an OS sandbox — a same-OS-user shell can still invoke Node/import
  the engine with a fabricated principal (use a separate OS user or remote
  UI/token for real isolation); analysis/PoC boundaries and tools bypassing
  guard/proxy are reinforced by prompts/skills/permissions beyond the engine.
  Full guide (PT): [`docs/MULTIDIVE-SECURITY.md`](docs/MULTIDIVE-SECURITY.md).

## Frontend design and UI

Frontend is native OCM: the **`frontend-designer`** agent (`pro` model),
**`/frontend`** command and **30 original OCM skills** covering Web and
responsive/adaptive, native iOS (SwiftUI/UIKit), native Android
(Compose/Material 3), React Native/Expo and Flutter.

- **Mandatory:** `responsive-and-adaptive-design` on every UI task (mobile-first,
  container queries, fluid type, grids, overflow, responsive images, safe areas,
  virtual keyboard, viewport matrix), unless a single-device exception is
  explicitly documented.
- **Design and craft:** direction/tokens, hierarchy, typography, spacing,
  contrast, interaction states, worst-case data, resilience/CLS.
- **Motion:** decision (`ui-motion-design`), choreography,
  `ui-motion-performance` (60fps/reduced motion), `ui-motion-review`
  (BLOCK/APPROVE), `ui-motion-audit` and `web-motion-implementation`.
- **Web:** `shadcn-ui`, `tailwind-css`, `ui-forms-and-validation`,
  `ui-navigation-and-ia`, `ui-feedback-and-toasts`, `ui-data-views`,
  `web-ui-performance` (LCP/INP/CLS), `playwright-visual-qa`.
- **Visual reference replication:** `ui-reference-replication` accepts a
  user-provided reference (mockup/screenshot/Figma) or an AI-generated one via
  `generate_image`/`image-designer` (configured model, default Gemini 3 Pro
  Image), and uses `scripts/visual-diff.mjs` for pixel diff with color
  tolerance, `diffRatio`/MAE and `actual.png`/`diff.png`/`side-by-side.png`
  artifacts. The script uses the project's local Playwright/`playwright-core`
  when installed and **never installs browsers/packages**; without Playwright it
  reports the setup need.
- **QA:** responsive matrix + Playwright for web; simulator/emulator/device for
  native; keyboard/focus, screen readers (VoiceOver/TalkBack), Dynamic
  Type/font scale, reduced motion, light/dark and console/network errors.
- **Security:** no untrusted HTML, no secrets in client code, URL/input
  validation, user content sanitization, and no copying assets/brands without
  rights.

Full 30-skill list, QA matrix and examples (PT): [`docs/FRONTEND.md`](docs/FRONTEND.md).

## Production VPS

The **`vps-engineer`** agent (`pro` model, shell/SSH asks approval), **`/vps`**
command and **5 original OCM skills** (visible in `core`) cover auditing,
hardening, provisioning, reverse proxy/TLS, processes/containers and operations/
backup/monitoring on authorized Linux VPS hosts (Ubuntu 22.04/24.04 and Debian
12 primary; RHEL/Rocky/Alma notes).

- **Authorization/ownership:** confirm host, SSH user/key, ownership and written
  authorization, scope and what must not be interrupted; shell/SSH asks approval
  (`ask`) and every command is explained.
- **Anti-lockout:** keep a second SSH session open before changing
  `sshd`/firewall and only close after a fresh third connection authenticates;
  timestamped backup, recorded rollback, and `sshd -t`/`nginx -t`/`docker
  compose config`/`systemctl daemon-reload` before reload.
- **Coverage:** read-only inventory, deploy user, SSH key hardening,
  UFW/NFTables/firewalld, fail2ban, sysctl, time sync, swap, auditd/AIDE,
  unattended upgrades; Nginx/Traefik v3/Caddy, Let's Encrypt/certbot, HSTS/TLS;
  Docker Engine/Compose, PM2, hardened systemd units; 3-2-1 backups,
  restic/borg/rsync, encrypted offsite, restore drills, uptime/TLS/disk
  monitoring and runbooks.
- **Secrets:** never print/echo `.env`, keys or tokens; use deploy-user
  `chmod 600` or `ocm secrets`.
- **Limitations:** no autonomous remote execution without approval; does not
  create VPS/DNS/security groups at the provider; provider-specific panels
  (cPanel/Plesk), managed Kubernetes and Windows Server are out of scope.

Details, rules and examples (PT): [`docs/VPS.md`](docs/VPS.md).

## Memory, sessions, instincts and worktrees

```bash
ocm memory save --title "Auth design" --content "JWT with rotation..." --kind decision --tags auth
ocm memory search "rotation" --json
ocm sessions save --title "OAuth work" --content "Done: endpoints; Pending: refresh tests"
ocm sessions resume latest
ocm sessions inspect --limit 5                   # read-only OpenCode sessions DB view
ocm sessions stats                               # cost, tokens, cache hit rate and usage by agent/model
ocm instincts add "Validate input at boundary" --trigger "external input" --action "validate and reject invalid shapes" --domain security
ocm instincts list|status|suggest [--apply]|export|import|evolve
ocm worktree status|create|remove|plan|cleanup   # native git worktrees/orchestration
ocm canvas plan open .ocm/plans/feature.plan.md
ocm canvas ui open components/card.html --viewport mobile
```

Default scope is `project` (`.ocm/`); use `--scope global` for
`~/.config/opencode/ocm/`. The memory vault is **local Markdown/JSON without
encryption** — never store credentials there; use `ocm secrets`.

## Reverse engineering (authorized)

OCM ships a native, **authorized and defensive** reverse-engineering suite
driven by scope, isolated copies and evidence tags (`seen`/`inferred`/`unknown`).
Lab prerequisites, report protocol and examples are in
[`docs/REVERSE-ENGINEERING.md`](docs/REVERSE-ENGINEERING.md) (PT).

- **Agents:** `reverse-engineer` (read-only authorized analyst for binaries,
  mobile, firmware, protocols, formats and bytecode; deep model, shell asks
  approval) and `malware-analyst` (defensive, isolated lab, deep model, shell
  asks approval).
- **Commands:** `/reverse` (entry) and `/re-static`, `/re-dynamic`,
  `/re-mobile`, `/re-managed`, `/re-firmware`, `/re-malware`, `/re-protocol`,
  `/re-patch`, `/re-report` — all `subagent: true`.
- **Skills visible in the `core` profile:** `reverse-engineering-workflow`
  (with `references/report-template.md` and
  `references/authorization-checklist.md`), `reverse-engineering-toolchain`,
  `binary-static-analysis`, `binary-dynamic-analysis`,
  `binary-format-reconstruction`, `binary-patching-reimplementation`,
  `mobile-reverse-engineering` (`android.md`/`ios.md` references),
  `managed-and-bytecode-re`, `firmware-reverse-engineering`,
  `malware-analysis`, `protocol-reverse-engineering`,
  `crypto-obfuscation-identification` and `leanrea`.
- **`ocm-re` plugin (`ocm.re`):** `ocm_re_triage` (read-only static triage:
  hash, format, architecture, sections, imports, entropy and bounded redacted
  strings; never executes the target), `ocm_re_workspace` (byte-for-byte copy
  into an isolated workspace under `.ocm/re/<case>/` or `OCM_RE_ROOT`, with
  `manifest.json` and sha256; never mutates the original) and `ocm_re_tools`
  (detects installed/missing RE CLIs with install hints).
- **Tool catalog (`ocm tools`):** `reverse` category with 27 entries —
  `java`/JDK, Ghidra `analyzeHeadless`, `rizin`, `radare2`, `objdump`,
  `readelf`, `strings`, `file`, `gdb`, `lldb`, `x64dbg`, `windbg`, `frida`,
  `jadx`, `apktool`, `binwalk`, `unblob`, `yara`, `capa`, `tshark`,
  `mitmproxy`, `qemu-system-x86_64`, `upx`, `ilspycmd`, `dotnet`, `wasm2wat`
  and `malware-analysis-anything`.
- **Optional MCPs (`reverse` category):** `ghidra-mcp` (Ghidra + Java),
  `frida-mcp`, `jadx-mcp` (Java/JADX) and `mitmproxy-mcp` — third-party,
  version-pinned presets; use only on authorized targets and isolated copies.
- **Lab:** dynamic analysis only in an approved VM/sandbox/emulator with a
  snapshot and isolated network; never execute untrusted samples on the host.
- **Limits:** owned or explicitly authorized targets only; no DRM/license
  bypass, credential theft, malware creation/weaponization or evasion; treat
  strings and tool output as untrusted data; redact secrets/PII and defang
  IOCs.

## MCPs and host tools

```bash
ocm mcp list                          # catalog + status
ocm mcp add dsh-cua,playwright        # adds and backs up previous state
ocm mcp add n8n-mcp,ffmpeg-media      # automation + local media editing
ocm mcp add elevenlabs                # remote OAuth ElevenLabs MCP: voice, transcription/captions, music/SFX, dubbing
ocm mcp add jira,linear,notion        # integration presets
ocm mcp add ghidra-mcp,frida-mcp,jadx-mcp,mitmproxy-mcp  # authorized RE MCPs
ocm mcp remove playwright             # restores/removes only what OCM manages
ocm install --mcp pentest-method      # install OCM + MCPs together
```

See [`docs/en/MCP.md`](docs/en/MCP.md) for the full catalog (22 presets,
including 4 RE presets), env requirements and security notes.
The optional `playwright` preset is used for frontend visual QA
(`docs/FRONTEND.md`, PT) and `mitmproxy-mcp` for full TLS capture in MultiDive
audits (`docs/MULTIDIVE-SECURITY.md`, PT). MCP presets referencing `{env:VAR}`
never contain literal keys; launch the host through
`ocm secrets exec --all -- <host>` to resolve them.

## Environment variables

| Variable | Effect |
| --- | --- |
| `OCM_SECURITY_ALLOWLIST` | Allowed hosts for network security tools (`host,*.domain.com`) |
| `MULTIDIVE_DATA_DIR` / `OCM_SECURITY_DATA_DIR` | MultiDive Security engine data directory (default `<project>/multidive-data/security`) |
| `OCM_SECURITY_ENGINE` | Alternate path to `security-engine/index.mjs` used by the `multidive-security` plugin |
| `OCM_RE_ROOT` | Alternative root dir for isolated `ocm_re_workspace` workspaces (default `.ocm/re`) |
| `OCM_DESKTOP_CONTROL=1` | Enable control tools in `ocm_desktop_*` |
| `DSH_CUA_CONSENT` | `dsh-cua` MCP consent: `elicit` (default) or `allow` |
| `N8N_API_URL` / `N8N_API_KEY` | n8n Public API URL and key (used by `n8n-mcp` and integrations) |
| `N8N_MCP_ACCESS_TOKEN` | Optional n8n native MCP token (extra `n8n-mcp` features) |
| `FFMPEG_SKILL_ROOTS` | Allowed media directories for the `ffmpeg-media` MCP |
| `OCM_HOOK_PROFILE` | `ocm-hooks` profile: `minimal`, `standard` (default) or `strict` |
| `OCM_DISABLED_HOOKS` | Hook IDs to disable, comma-separated |
| `OCM_CONTEXT_WARN_CHARS` / `OCM_CONTEXT_WARN_INTERVAL` | Context monitor warning thresholds (defaults 250000 / 100000) |
| `OCM_CONTEXT_GATE_MODE` | `enforce` turns the warning into a checkpoint/stop instruction |
| `OCM_UPDATE_CHECK=0` | Disable the automatic OCM update check in the `ocm` plugin |
| `OCM_UPDATE_CHECK_TTL_MS` | Update-check cache TTL (default 6 hours) |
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
ocm sessions <save|list|show|resume|remove|inspect|stats> Session checkpoints + OpenCode DB inspect/stats
ocm instincts <add|list|status|reinforce|promote|remove|export|import|evolve|suggest> Learned instincts
ocm secrets <backend|list|show|reveal|add|update|remove|exec> OS-backed credential vault
ocm worktree <status|create|remove|plan|cleanup> Native git worktrees/orchestration
ocm agentshield [path] [--json] AgentShield audit of agent/config surfaces
ocm security <operations|call> ... Local MultiDive Security engine (human/agent ops via CLI)
ocm canvas <plan|ui> ...   Local browser review canvases
ocm tools [--json]         Detect installed external tools (security/reverse-engineering/computer-use/core)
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
  writers only on disjoint file sets/worktrees (otherwise serialize per shared
  file set), fresh-context review, real command evidence and stop after two
  identical failures.

## Repository layout

```text
opencode-master/
├─ .opencode/
│  ├─ agents/              # 92 Markdown agents
│  ├─ commands/            # 123 commands
│  ├─ skills/              # 386 skills with support files
│  └─ plugins/
│     ├─ ocm/              # base plugin: ocm_git_summary + ocm_command + OCM reminder
│     ├─ ocm-security/     # 7 security/pentest/AgentShield tools
│     ├─ ocm-desktop/      # 12 desktop tools (computer-use fallback)
│     ├─ ocm-re/           # 3 reverse-engineering tools (triage/workspace/tools)
│     ├─ ocm-hooks/        # pre/post-tool guardrails (23 hooks + hookify)
│     └─ multidive-security/ # MultiDive engine plugin (ocm_security_call)
├─ security-engine/        # local MultiDive Security engine (Node ESM, no external deps)
├─ multidive-data/         # tracked engine config sample (runtime not tracked)
├─ rules/                  # 22 optional rules packs (common, typescript...)
├─ bin/ocm.mjs             # CLI entry point
├─ src/                    # CLI, installer, hosts, doctor, presets, config, MCP, secrets, vault, worktrees, security
├─ examples/               # sample configs (providers, MCPs and image)
├─ docs/                   # ARCHITECTURE, PROVIDERS, COMPUTER-USE, SECURITY, MULTIDIVE-SECURITY, FRONTEND, VPS, MCP, IMAGE-GENERATION, REVERSE-ENGINEERING, HOSTS, CREDENTIALS
├─ test/                   # tests (node --test + tsx)
```

## Documentation

- [`docs/en/QUICKSTART.md`](docs/en/QUICKSTART.md) — install and first steps (English)
- [`docs/en/HOSTS.md`](docs/en/HOSTS.md) — OpenCode, Cursor, Codex, Antigravity matrix and limitations
- [`docs/en/CREDENTIALS.md`](docs/en/CREDENTIALS.md) — OS credential vault and MCP env injection
- [`docs/en/MCP.md`](docs/en/MCP.md) — curated MCP catalog and security
- Portuguese docs in [`docs/`](docs/): ARCHITECTURE, PROVIDERS, COMPUTER-USE,
  SECURITY, MULTIDIVE-SECURITY, FRONTEND, VPS, IMAGE-GENERATION, MCP,
  REVERSE-ENGINEERING, HOSTS, CREDENTIALS

## License and credits

MIT — see [`LICENSE`](LICENSE), [`NOTICE`](NOTICE) and
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). OpenCode Master (OCM) is an
independent project for OpenCode 2; third-party inspiration/adaptation credits
and applicable licenses are documented in those files and in individual skills
(local `LICENSE`/`SOURCE.md`).
