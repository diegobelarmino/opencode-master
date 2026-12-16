import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { doctor } from "./doctor.mjs"
import { pingProvider, resolvePingTarget } from "./ping.mjs"
import { runSetup } from "./setup.mjs"
import { demoPlan, detectProject, formatDetection } from "./detect.mjs"
import { runUpdate } from "./update.mjs"
import { install, loadManifest, packageVersion, saveManifest, uninstall } from "./install.mjs"
import { buildCatalog } from "./catalog.mjs"
import { DEFAULT_IMAGE_MODEL, IMAGE_MODEL_EXAMPLES, PROVIDER_PRESETS } from "./presets.mjs"
import { resolveScope, sourceRoot } from "./paths.mjs"
import { color, fail, info, isNpxInvocation, ok, warn } from "./fs-utils.mjs"
import { readConfig } from "./config.mjs"
import { addMcpServers, inspectMcpConfig, removeMcpServers } from "./mcp.mjs"
import { MCP_CATALOG, mcpCatalogList } from "./mcp-catalog.mjs"
import { detectAllTools } from "./tools.mjs"
import { addRules, listRulePacks, removeRules } from "./rules.mjs"
import {
  SKILL_PROFILES,
  applySkillsProfile,
  listInstalledSkills,
  setSkillsEnabled,
} from "./skills.mjs"
import {
  addSecret,
  execWithSecrets,
  getSecret,
  listSecrets,
  removeSecret,
  secretsBackendInfo,
  secretsPaths,
  updateSecret,
} from "./secrets.mjs"
import {
  addInstinct,
  applyInstinctSuggestions,
  evolveInstincts,
  exportInstincts,
  getMemory,
  getSession,
  importInstincts,
  listInstincts,
  listMemories,
  listSessions,
  loadInstincts,
  normalizeDataScope,
  promoteInstinct,
  reinforceInstinct,
  removeInstinct,
  removeMemory,
  removeSession,
  saveMemory,
  saveSession,
  searchMemories,
  suggestInstincts,
} from "./vault.mjs"
import {
  formatOpenCodeDbReport,
  formatOpenCodeStatsReport,
  inspectOpenCodeSessions,
} from "./opencode-db.mjs"
import {
  buildOrchestrationPlan,
  buildWorktreeReport,
  cleanupMergedWorktrees,
  createWorktree,
  executeOrchestrationPlan,
  formatWorktreeReport,
  materializeOrchestrationPlan,
  planCleanup,
  removeWorktree,
} from "./worktrees.mjs"
import { runSecurityCli } from "./security-cli.mjs"

const BOOLEAN_FLAGS = new Set([
  "dry-run",
  "force",
  "inherit-model",
  "no-config",
  "with-agents-md",
  "disabled",
  "no-image-model",
  "stdin",
  "value-stdin",
  "reveal",
  "all",
  "apply",
  "execute",
  "write-only",
  "conflicts",
  "stale",
  "cleanup-plan",
  "json",
  "help",
  "version",
  "ping",
  "detect",
  "yes",
  "check",
  "verbose",
])

const VALUE_FLAGS = new Set([
  "scope",
  "dir",
  "host",
  "target",
  "provider",
  "model",
  "deep-model",
  "model-id",
  "model-name",
  "provider-id",
  "provider-name",
  "base-url",
  "api-key-env",
  "context-limit",
  "output-limit",
  "reasoning-field",
  "mcp",
  "image-model",
  "skills-profile",
  "title",
  "content",
  "file",
  "kind",
  "tags",
  "trigger",
  "action",
  "confidence",
  "domain",
  "evidence",
  "id",
  "label",
  "purpose",
  "source",
  "env",
  "owner",
  "notes",
  "value",
  "value-file",
  "db",
  "limit",
  "query",
  "min-count",
  "base",
  "base-ref",
  "stale-days",
  "repo",
  "branch",
  "path",
  "input",
  "data",
  "principal",
])

function camel(name) {
  return name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
}

function parseArgs(argv) {
  const positionals = []
  const opts = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "-h") {
      opts.help = true
      continue
    }
    if (arg === "-v") {
      opts.version = true
      continue
    }
    if (arg === "--") {
      opts.rest = argv.slice(i + 1)
      break
    }
    if (arg.startsWith("--")) {
      let key = arg.slice(2)
      let value
      const eq = key.indexOf("=")
      if (eq !== -1) {
        value = key.slice(eq + 1)
        key = key.slice(0, eq)
      }
      if (BOOLEAN_FLAGS.has(key)) {
        if (value === undefined) opts[camel(key)] = true
        else opts[camel(key)] = !(value === "false" || value === "0")
        continue
      }
      if (!VALUE_FLAGS.has(key)) {
        throw new Error(`Unknown option --${key}. Run "ocm help" for usage.`)
      }
      if (value === undefined) {
        i++
        if (i >= argv.length) throw new Error(`Missing value for --${key}`)
        value = argv[i]
      }
      opts[camel(key)] = value
      continue
    }
    positionals.push(arg)
  }
  return { positionals, opts }
}

const HELP = `OCM — OpenCode Master

Usage:
  ocm <command> [options]

Commands:
  setup         Guided first-run wizard (scope, provider, image model, MCPs) + install
  detect        Detect this project's stack and suggest rules packs, MCPs and a first task (--json)
  demo          60-second first win: detection + exact setup command + first task to delegate
  install       Install OCM agents, commands, skills, plugins and config
  update        Check npm for a newer OCM and re-run the installer (--check, --json, --dry-run)
  uninstall     Remove files/config entries managed by OCM
  doctor        Check the installation, config, MCP and provider environment (--ping tests the provider endpoint)
  mcp           Manage curated MCP servers (list, add, remove)
  rules         Manage optional rules packs (list, add, remove)
  skills        Control skill visibility/context profile (list, profile, enable, disable)
  memory        Local memory vault (save, search, list, show, remove)
  sessions      Session checkpoints (save, list, show, resume, remove) + OpenCode DB inspect
  instincts     Learned instincts (add, list, suggest, reinforce, promote, export, import, evolve)
  worktree      Native git worktree lifecycle + parallel worker orchestration plan
  secrets       OS-backed credential vault (list, add, show, reveal, exec, update, remove)
  agentshield   Audit OpenCode agent/config security surfaces
  security      MultiDive Security engine operations (operations, call)
  canvas        Local browser canvases: "ocm canvas plan|ui <open|await|end|stop|...>"
  tools         Detect installed external security, reverse-engineering and computer-use tools
                (skips executables inside the current project directory and temp directory)
  list          List the bundled agents, commands and skills
  models        Show provider presets and their default models
  help          Show this help
  version       Print version

Common options:
  --scope <global|project>   Install scope (default: global)
  --dir <path>               Project directory for --scope project (default: cwd)
  --dry-run                  Show planned actions without writing

install options:
  --provider <preset>        opencode-go (default), deepseek, opencode-free,
                             openrouter, openai-compatible, ollama, anthropic, openai
  --model <provider/model>   Standard model for most agents
  --deep-model <ref>         Model for planner, architect, pentester and reverse-engineering/malware analysts
  --image-model <ref>        Default image model (default: google/gemini-3-pro-image)
  --no-image-model           Do not write experimental.image_generate.model
  --skills-profile <p>       minimal | core (default) | full — which skills are auto-advertised
  --inherit-model            Remove pinned models so agents inherit the session model
  --no-config                Do not touch opencode.jsonc
  --with-agents-md           Also manage AGENTS.md in global scope
  --mcp <ids>                Comma-separated MCP presets to add (see "ocm mcp list")
  --host <name>              Install target: opencode (default), claude, cursor, codex, antigravity
                             (alias: --target; claude/cursor/codex/antigravity use their native formats)
  --force                    Overwrite files not created by OCM
  --verbose                  List every installed, updated, unchanged or conflicting file

setup options:
  --detect                   Detect the project stack and suggest scope, MCPs and rules packs
  --yes                      Accept defaults without prompts (also used when stdin is not a TTY)
  --dry-run                  Show planned actions without writing
  Without a TTY or --yes, setup uses the defaults (global scope, opencode-go, core profile).

image models (generate_image):
  google/gemini-3-pro-image          Gemini 3 Pro Image (Nano Banana Pro) — default
  google/gemini-3.1-flash-image      Gemini 3.1 Flash Image (Nano Banana 2)
  openai/gpt-image-2                 OpenAI GPT Image 2
  xai/grok-imagine-image-2.0         xAI Grok Imagine 2.0
  openrouter/google/gemini-3-pro-image  OpenRouter Nano Banana Pro (uses OPENROUTER_API_KEY)

mcp options:
  ocm mcp list [--json] [--scope global|project] [--dir <path>]
  ocm mcp add <id[,id...]> [--disabled] [--dry-run] [--force]
  ocm mcp remove <id[,id...]> [--dry-run] [--force]
  Presets: dsh-cua, open-computer-use, playwright, chrome-devtools, context7,
           sequential-thinking, memory, ocm-memory, firecrawl, exa, n8n-mcp,
           ffmpeg-media, elevenlabs, jira, linear, notion, pentest-anything, pentest-method,
           ghidra-mcp, frida-mcp, jadx-mcp, mitmproxy-mcp

rules options (optional rules packs):
  ocm rules list [--json] [--scope global|project] [--dir <path>]
  ocm rules add <pack[,pack...]> [--dry-run]
  ocm rules remove <pack[,pack...]> [--dry-run]
  Packs: common, typescript, python, react, golang, rust, java, ... (see "ocm rules list")

skills options (context budget for the 386 skills):
  ocm skills list [--json] [--scope global|project] [--dir <path>]
  ocm skills profile <minimal|core|full> [--dry-run]
  ocm skills enable <id[,id...]> / disable <id[,id...]> [--dry-run]
  Profiles: minimal (4 core skills advertised), core (37 OCM skills advertised,
  remaining skills hidden by default but loadable via @skill-id), full (all 386 advertised)

memory / sessions / instincts (default scope: project; use --scope global for cross-project):
  ocm memory save --title <text> (--content <text> | --file <path> | --stdin) [--kind note] [--tags a,b]
  ocm memory search [query] [--json] | list [--json] | show <id> | remove <id>
  ocm sessions save --title <text> (--content <text> | --file <path> | --stdin)
  ocm sessions list [--json] | show <id> | resume [latest|<id>] | remove <id>
  ocm sessions inspect [--db <path>] [--limit 10] [--query <text>] [--json]   Inspect the real OpenCode sessions database
  ocm sessions stats [--db <path>] [--json]   Token/cache efficiency stats from the OpenCode sessions database
  ocm instincts add <title> --trigger <when> --action <what> [--confidence 0.5] [--domain general] [--evidence <text>]
  ocm instincts list|status [--json] | suggest [--min-count 2] [--apply] [--json]
  ocm instincts reinforce <id> | promote <id> | remove <id>
  ocm instincts export [--file <path>] | import <file> | evolve [--json]
  Scope for memory/sessions/instincts defaults to project (.ocm/ in the repo/cwd);
  use --scope global to store under ~/.config/opencode/ocm/ and --dir <path> for another project.

secrets (OS-backed credential vault; metadata only in .ocm/secrets.json, values in OS vault):
  ocm secrets list [--json] [--scope global|project] [--dir <path>]
  ocm secrets show <id> [--json] [--reveal]      Metadata (purpose/source/env); --reveal prints value
  ocm secrets add <id> --purpose <why> --source <where> [--label <text>] [--provider <name>]
                    [--env <VAR>] [--owner <text>] [--notes <text>] [--force]
                    (--value-stdin | --value-file <path> | --value <secret>) [--scope ...]
  ocm secrets update <id> [--label/--purpose/--source/--provider/--env/--owner/--notes/--value...]
  ocm secrets remove <id> [--scope ...]
  ocm secrets exec <id[,id...]|--all> -- <command> [args...]   Inject env vars without printing secrets
  ocm secrets backend [--json]                   Show active backend (Windows DPAPI / Keychain / libsecret)
  Backends: Windows DPAPI CurrentUser, macOS Keychain (security), Linux libsecret (secret-tool); never plaintext.
  Values are never stored in metadata or returned by list/show (use --reveal only when truly needed).
  To make MCP {env:VAR} references work, launch OpenCode with the vault env injected:
    ocm secrets exec --all -- opencode

worktree (native git worktrees; replaces external tmux/dmux orchestration scripts):
  ocm worktree status [--json] [--conflicts] [--stale] [--cleanup-plan] [--base <branch>] [--stale-days 7] [--repo <path>]
  ocm worktree create <name> [--base <branch>] [--branch <branch>] [--path <dir>]
  ocm worktree remove <name|branch|path> [--force]
  ocm worktree plan <plan.json> [--write-only | --execute] [--json]
  ocm worktree cleanup [--apply] [--json]

agentshield:
  ocm agentshield [path] [--json]   Audit agents/commands/skills/plugins/AGENTS.md/opencode config

security (MultiDive Security engine):
  ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]
  ocm security operations [--json]
  Operations: security.createAudit, security.startAudit, ... (see \`ocm security operations --json\`)
  Human-only operations: security.createProject, security.createAudit, security.startAudit,
  security.resumeAudit, security.approveAction, security.updateConfig. They require an interactive
  TTY confirmation (type "APPROVE <operation>"); agents and non-TTY invocations are refused, and
  agents/OpenCode plugin never allow them. No flag/env bypasses the prompt. Residual trust:
  same-OS-user shells can still invoke node/engine directly; use a separate OS user or remote UI
  for a stronger boundary. Authorized/owned targets only.

canvas (local browser review/editing; also available as bins ocm-plan-canvas / ocm-ui-canvas):
  ocm canvas plan <open|await|pending|typing|end|stop> <artifact> [options]
  ocm canvas ui   <open|await|pending|typing|end|stop> <mockup.html> [options]
  State lives under ~/.config/opencode/ocm/plan-canvas (override: OCM_PLAN_CANVAS_STATE_DIR).

openai-compatible options:
  --provider-id <id>         Provider id used in providers.<id> (default: custom)
  --provider-name <name>     Display name
  --base-url <url>           Gateway base URL (required)
  --api-key-env <ENV>        Env var holding the key (default: OCM_API_KEY)
  --model-id <id>            Upstream model id sent to the gateway
  --model-name <name>        Display name for the model
  --reasoning-field <field>  Reasoning content field (e.g. reasoning_content)
  --context-limit <n>        Context token limit
  --output-limit <n>         Output token limit

Examples:
  ocm install
  ocm install --scope project
  ocm install --provider deepseek --model deepseek/deepseek-flash --deep-model deepseek/deepseek-v4-pro
  ocm install --provider openrouter
  ocm install --provider openai-compatible --provider-id gateway \\
    --base-url https://gateway.example.com/v1 --api-key-env GATEWAY_API_KEY \\
    --model gateway/deepseek-v4.1 --model-id deepseek-v4.1
  ocm install --provider ollama --model ollama/qwen3-coder
  ocm install --scope project --host claude
  ocm install --scope project --host cursor
  ocm install --scope project --host codex
  ocm install --scope project --host antigravity
  ocm install --image-model google/gemini-3-pro-image
  ocm install --mcp dsh-cua,playwright,pentest-method
  ocm mcp add elevenlabs
  ocm mcp add dsh-cua
  ocm mcp list
  ocm rules add common,typescript
  ocm skills profile core
  ocm memory save --title "Auth design" --content "Use JWT with rotating keys" --tags auth,decision
  ocm sessions save --title "OAuth work" --content "Done: endpoints; Pending: refresh token tests"
  ocm sessions resume latest
  ocm instincts add "Validate input at boundaries" --trigger "when handling external input" --action "validate at the boundary" --domain security
  ocm instincts suggest --apply
  ocm sessions inspect --limit 5
  ocm sessions stats
  ocm worktree status --cleanup-plan
  printf "%s" "$N8N_API_KEY" | ocm secrets add n8n-api --env N8N_API_KEY --label "n8n API" --purpose "manage n8n workflows" --source "n8n UI > API" --value-stdin
  ocm secrets list
  ocm secrets exec n8n-api -- opencode
  ocm agentshield
  ocm tools
  ocm doctor
  ocm uninstall --dry-run`

function actionCounts(actions) {
  const counts = { create: 0, update: 0, unchanged: 0, conflict: 0 }
  for (const action of actions) {
    if (action.type === "conflict") counts.conflict++
    else if (action.type === "unchanged") counts.unchanged++
    else if (action.type === "create" || action.type === "created" || action.type === "add") counts.create++
    else counts.update++
  }
  return counts
}

function printInstallAction(action) {
  let label = action.rel
  if (action.rel === "config") label = `config (${action.target})`
  const note = action.message ? color.dim(` — ${action.message}`) : ""
  if (action.type === "conflict") {
    console.log(`  ${warn("conflict")} ${label}${note}`)
  } else if (action.type === "unchanged") {
    console.log(`  ${color.dim("unchanged")} ${label}`)
  } else if (action.type === "create" || action.type === "created" || action.type === "add") {
    console.log(`  ${ok(action.type === "add" ? "add" : "create")} ${label}`)
  } else {
    console.log(`  ${ok(action.type)} ${label}`)
  }
}

function printInstall(result, opts = {}) {
  const { scopeInfo, preset, actions, dryRun, models } = result
  const host = result.host || "opencode"
  const verbose = Boolean(opts.verbose)
  console.log(color.bold(`\nOCM install - ${scopeInfo.scope}${host === "opencode" ? "" : ` [${host}]`}`))
  console.log(`Target:    ${color.cyan(scopeInfo.root)}`)
  if (host === "opencode") {
    console.log(`Provider:  ${preset.label}`)
    console.log(`Standard:  ${color.green(models.standard)}`)
    console.log(`Deep:      ${color.green(models.deep)}`)
    console.log(
      `Image:     ${preset.imageModel ? color.green(preset.imageModel) : color.yellow("not configured (skipped)")}`,
    )
  } else {
    console.log(`Host:      ${color.green(host)} (native ${host === "codex" ? "TOML/skills" : host === "cursor" ? "rules/agents/skills" : host === "claude" ? "CLAUDE.md/agents/skills/commands" : "rules/workflows/agents/skills"} format)`)
  }
  console.log(`Skills:    ${color.green(result.manifest?.skillsProfile || "core")} profile${host === "opencode" ? " (auto-advertised; others loadable via @skill-id)" : ""}`)
  if (result.inheritModel) console.log(`Models:    ${color.yellow("inherit session model (not pinned)")}`)
  console.log("")

  const counts = actionCounts(actions)
  const isNotable = (action) => action.type === "conflict" || action.rel === "config" || action.rel === "AGENTS.md"
  if (verbose) {
    for (const action of actions) printInstallAction(action)
  } else {
    const notable = actions.filter(isNotable)
    const omitted = actions.filter((action) => !isNotable(action))
    for (const action of notable) printInstallAction(action)
    if (omitted.length > 0) {
      const omittedCounts = actionCounts(omitted)
      const parts = []
      if (omittedCounts.create) parts.push(`${omittedCounts.create} created`)
      if (omittedCounts.update) parts.push(`${omittedCounts.update} updated`)
      if (omittedCounts.unchanged) parts.push(`${omittedCounts.unchanged} unchanged`)
      if (omittedCounts.conflict) parts.push(`${omittedCounts.conflict} conflicts`)
      console.log(`  ${info(`${omitted.length} other files installed/updated in bulk (${parts.join(", ")})`)}`)
      console.log(color.dim("  Run with --verbose to list every file."))
    }
  }
  console.log("")
  console.log(
    `Summary: ${counts.create} created, ${counts.update} updated, ${counts.unchanged} unchanged` +
      (counts.conflict ? `, ${counts.conflict} conflicts skipped` : ""),
  )
  if (dryRun) console.log(color.yellow("\nDry run — no files were written."))
  else if (counts.conflict) console.log(color.yellow("\nSome files were skipped; rerun with --force to overwrite them."))

  if (!dryRun) {
    const hints = []
    if (host === "opencode") {
      if (preset.name === "opencode-go") hints.push("OpenCode Go models use your OpenCode account - select them with /models if needed.")
      for (const envName of preset.env) hints.push(`Set ${envName} or connect the provider with /connect in OpenCode.`)
      hints.push("Open OpenCode in a project and run /orchestrate <task> or /plan <task>.")
      hints.push("Run `ocm doctor` to verify the installation.")
      if (isNpxInvocation()) {
        hints.push("Running via npx does not add `ocm` to your PATH; for the short `ocm` command in any terminal, run `npm install -g opencode-master` once.")
      }
    } else if (host === "claude") {
      hints.push("Open Claude Code in this project: agents in .claude/agents, skills in .claude/skills, commands in .claude/commands, rules in .claude/rules/ocm.md and instructions in CLAUDE.md.")
      hints.push("Project MCP servers are written to .mcp.json (global installs use ~/.claude.json). Restart Claude Code if new agents, skills, commands or MCP servers do not appear.")
    } else if (host === "cursor") {
      hints.push("Open the project in Cursor: rules are in .cursor/rules, agents in .cursor/agents, skills in .cursor/skills and commands in .cursor/commands.")
      hints.push("Restart/reload Cursor if new agents or MCP servers do not appear; configure the model inside Cursor.")
    } else if (host === "codex") {
      hints.push("Open the project in Codex: guidance is in AGENTS.md, custom agents in .codex/agents/*.toml and skills in .agents/skills.")
      hints.push("Restart Codex; project-scoped .codex/config.toml MCP servers require a trusted project. Set model/provider in Codex.")
    } else {
      hints.push("Open the workspace in Antigravity: rules, skills, agents, workflows and mcp_config.json are under .agents/.")
      hints.push("Start a new Antigravity conversation so customizations are discovered; hooks/plugins are not ported to Antigravity.")
    }
    hints.push("Use `ocm secrets exec --all -- <host-cli>` if MCP servers need {env:...} values from the OS vault.")
    console.log(color.bold("\nNext steps"))
    for (const hint of hints) console.log(`  • ${hint}`)
  }
}

function printUninstall(result) {
  const { scopeInfo, manifest, actions, dryRun } = result
  if (!manifest) {
    console.log(info(`OCM is not installed in ${scopeInfo.scope} scope (${scopeInfo.root}).`))
    return 0
  }
  console.log(color.bold(`\nOCM uninstall - ${scopeInfo.scope}${result.host && result.host !== "opencode" ? ` [${result.host}]` : ""}`))
  let removed = 0
  let kept = 0
  for (const action of actions) {
    const label = action.rel === "config" ? `config (${action.target})` : action.rel
    if (action.type === "remove") {
      removed++
      console.log(`  ${ok("remove")} ${label}`)
    } else if (action.type === "modified") {
      kept++
      console.log(`  ${warn("kept")} ${label}${action.message ? ` — ${action.message}` : ""}`)
    } else if (action.type === "config-kept") {
      console.log(`  ${warn("kept config")} ${action.rel}${action.message ? ` — ${action.message}` : ""}`)
    } else if (action.type === "config-restore") {
      console.log(`  ${ok("restore config")} ${action.rel}`)
    } else if (action.type === "remove-manifest") {
      // printed in summary
    } else if (action.type === "update") {
      console.log(`  ${ok("update")} ${label}`)
    } else if (action.type === "missing") {
      console.log(`  ${color.dim("missing")} ${label}`)
    }
  }
  console.log("")
  if (dryRun) console.log(color.yellow("Dry run — nothing was removed."))
  else {
    console.log(`Removed ${removed} item(s); kept ${kept} modified item(s).`)
    if (kept > 0) console.log(color.yellow("Use --force to remove modified files as well."))
  }
  return 0
}

function printSetupQuickCheck(report) {
  const counts = { ok: 0, warn: 0, fail: 0 }
  for (const check of report?.checks || []) {
    if (check.status === "ok") counts.ok++
    else if (check.status === "warn") counts.warn++
    else if (check.status === "fail") counts.fail++
  }
  const line =
    `Quick check: ${counts.ok} ok, ${counts.warn} warning${counts.warn === 1 ? "" : "s"}, ` +
    `${counts.fail} issue${counts.fail === 1 ? "" : "s"} — run \`ocm doctor\` for details.`
  console.log("")
  console.log(counts.fail > 0 ? fail(line) : counts.warn > 0 ? warn(line) : ok(line))
  if (counts.fail > 0) console.log(warn("Review the issues with `ocm doctor` before using OCM."))
}

function printDoctor(result) {
  console.log(color.bold(`\nOCM doctor — ${result.scopeInfo.scope}`))
  console.log(color.dim(`Root: ${result.scopeInfo.root}\n`))
  for (const check of result.checks) {
    const badge =
      check.status === "ok"
        ? ok("")
        : check.status === "warn"
          ? warn("")
          : check.status === "fail"
            ? fail("")
            : info("")
    console.log(`  ${badge.trim() || "•"} ${color.bold(check.name)}: ${check.detail}`)
  }
  console.log("")
  console.log(result.ok ? ok("Doctor: no blocking issues found.") : fail("Doctor found issue(s) that need attention."))
}

function printList(catalog, json) {
  if (json) {
    console.log(JSON.stringify(catalog, null, 2))
    return
  }
  console.log(color.bold(`\nAgents (${catalog.agents.length})`))
  for (const agent of catalog.agents) {
    console.log(
      `  ${color.cyan(agent.id.padEnd(22))} ${color.dim(agent.mode.padEnd(9))} ${color.dim(agent.model.padEnd(36))} ${agent.description}`,
    )
  }
  console.log(color.bold(`\nCommands (${catalog.commands.length})`))
  for (const command of catalog.commands) {
    console.log(`  ${color.cyan(("/" + command.id).padEnd(18))} ${color.dim(("→ " + command.agent).padEnd(24))} ${command.description}`)
  }
  console.log(color.bold(`\nSkills (${catalog.skills.length})`))
  for (const skill of catalog.skills) {
    console.log(`  ${color.cyan(skill.id.padEnd(28))} ${skill.description}`)
  }
  console.log("")
}

function printModels(json) {
  if (json) {
    console.log(JSON.stringify(PROVIDER_PRESETS, null, 2))
    return
  }
  console.log(color.bold("\nProvider presets\n"))
  for (const [name, preset] of Object.entries(PROVIDER_PRESETS)) {
    const std = preset.standard || "(pass --model / --model-id)"
    const deep = preset.deep || "(same / pass --deep-model)"
    console.log(`  ${color.cyan(name)} — ${preset.label}`)
    console.log(`    standard: ${std}`)
    console.log(`    deep:     ${deep}`)
    console.log(`    image:    ${preset.image || DEFAULT_IMAGE_MODEL}`)
    if (preset.env?.length) console.log(`    env:      ${preset.env.join(", ")}`)
    if (preset.notes) console.log(color.dim(`    note:     ${preset.notes}`))
  }
  console.log(color.bold("\nImage generation models (experimental.image_generate.model)\n"))
  for (const item of IMAGE_MODEL_EXAMPLES) {
    console.log(`  ${color.cyan(item.id.padEnd(36))} ${item.label}`)
  }
  console.log(color.dim("\n  Connect the provider (/connect or API key env) so the generate_image tool becomes available."))
  console.log("")
}

function printMcpList(scopeInfo, manifest, json) {
  const state = readConfig(scopeInfo.configFile)
  const servers = state.data?.mcp?.servers && typeof state.data.mcp.servers === "object" ? state.data.mcp.servers : {}
  const managed = new Set(Object.keys(manifest?.previousConfig || {}).filter((k) => k.startsWith("mcp.servers.")).map((k) => k.slice("mcp.servers.".length)))
  const rows = mcpCatalogList().map((entry) => {
    const configured = Object.prototype.hasOwnProperty.call(servers, entry.id)
    const server = configured ? servers[entry.id] : null
    let status = "not installed"
    if (configured) status = server?.disabled ? "installed (disabled)" : "installed"
    else if (managed.has(entry.id)) status = "managed (missing from config)"
    return { ...entry, status, configured, managed: managed.has(entry.id) }
  })
  if (json) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  console.log(color.bold(`\nMCP catalog — ${scopeInfo.scope} (${scopeInfo.configFile})\n`))
  for (const row of rows) {
    const badge = row.configured ? ok(row.status) : color.dim(row.status)
    const req = row.requires?.length ? color.dim(` [needs: ${row.requires.join(", ")}]`) : ""
    console.log(`  ${color.cyan(row.id.padEnd(20))} ${color.dim(row.category.padEnd(9))} ${badge}${req}`)
    console.log(`    ${row.description}`)
    if (row.notes) console.log(color.dim(`    note: ${row.notes}`))
  }
  console.log("")
}

function printMcpActions(title, actions, dryRun) {
  console.log(color.bold(`\n${title}`))
  for (const action of actions) {
    const label = action.rel
    const note = action.message ? color.dim(` — ${action.message}`) : ""
    if (action.type === "conflict" || action.type === "modified" || action.type === "not-managed") {
      console.log(`  ${warn(action.type)} ${label}${note}`)
    } else if (action.type === "unchanged" || action.type === "missing") {
      console.log(`  ${color.dim(action.type)} ${label}`)
    } else if (action.type === "remove") {
      console.log(`  ${ok("remove")} ${label}`)
    } else {
      console.log(`  ${ok(action.type)} ${label}`)
    }
  }
  if (dryRun) console.log(color.yellow("\nDry run — no files were written."))
  console.log("")
}

function runMcpCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scopeInfo = resolveScope(opts.scope, opts.dir)
  const manifest = loadManifest(scopeInfo.manifestFile)

  if (sub === "list" || sub === "ls" || sub === "status") {
    printMcpList(scopeInfo, manifest, Boolean(opts.json))
    return 0
  }
  if (opts.help) {
    console.log(HELP)
    return 0
  }
  if (sub === "add" || sub === "remove" || sub === "rm") {
    const ids = positionals
      .slice(2)
      .flatMap((arg) => arg.split(/[,\s]+/))
      .map((s) => s.trim())
      .filter(Boolean)
    if (ids.length === 0) {
      console.error(fail(`Missing MCP preset id(s). Example: ocm mcp ${sub} dsh-cua`))
      return 2
    }
    for (const id of ids) {
      if (!MCP_CATALOG[id]) {
        console.error(fail(`Unknown MCP preset "${id}". Available: ${Object.keys(MCP_CATALOG).join(", ")}`))
        return 2
      }
    }
    if (!manifest) {
      console.error(fail(`OCM is not installed in ${scopeInfo.scope} scope. Run \`ocm install\` first.`))
      return 1
    }
    if (sub === "add") {
      const result = addMcpServers(scopeInfo, manifest, ids, {
        dryRun: Boolean(opts.dryRun),
        force: Boolean(opts.force),
        disabled: Boolean(opts.disabled),
      })
      if (!opts.dryRun) saveManifest(scopeInfo.manifestFile, manifest)
      printMcpActions(`OCM mcp add — ${scopeInfo.scope}`, result.actions, Boolean(opts.dryRun))
      if (!opts.dryRun) {
        console.log("Restart or reload OpenCode, then check the servers with `/mcps` in OpenCode.")
        const touched = ids.filter((id) => ["dsh-cua", "pentest-anything"].includes(id))
        if (touched.includes("dsh-cua")) {
          console.log("  • dsh-cua needs the DeepSeek Harness `dsh` command installed (DeepSeek Harness desktop app → Manage dsh Command).")
        }
        if (touched.includes("pentest-anything")) {
          console.log("  • pentest-anything active scans need a human to register scope: npx -y pentest-anything@2.6.0 scope add")
        }
      }
      return 0
    }
    const result = removeMcpServers(scopeInfo, manifest, ids, {
      dryRun: Boolean(opts.dryRun),
      force: Boolean(opts.force),
    })
    if (!opts.dryRun) saveManifest(scopeInfo.manifestFile, manifest)
    printMcpActions(`OCM mcp remove — ${scopeInfo.scope}`, result.actions, Boolean(opts.dryRun))
    return 0
  }
  console.error(fail(`Unknown mcp subcommand "${sub}". Use: ocm mcp list | add <ids> | remove <ids>`))
  return 2
}

function printTools(json) {
  const tools = detectAllTools()
  if (json) {
    console.log(JSON.stringify(tools, null, 2))
    return
  }
  const categories = ["core", "computer", "security", "reverse"]
  console.log(color.bold("\nExternal tools detected\n"))
  for (const category of categories) {
    console.log(color.bold(category))
    for (const tool of tools.filter((t) => t.category === category)) {
      const badge = tool.available ? ok("available") : color.dim("not found")
      const version = tool.version ? color.dim(` — ${tool.version}`) : ""
      console.log(`  ${tool.name.padEnd(20)} ${badge}${version}`)
      if (!tool.available) console.log(color.dim(`    ${tool.purpose} — ${tool.hint}`))
    }
    console.log("")
  }
}

function runRulesCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scopeInfo = resolveScope(opts.scope, opts.dir)
  const manifest = loadManifest(scopeInfo.manifestFile)
  if (["list", "ls", "status"].includes(sub)) {
    const installed = new Set(manifest?.rules?.packs || [])
    const rows = listRulePacks().map((p) => ({
      id: p.id,
      files: p.files,
      bytes: p.bytes,
      installed: installed.has(p.id),
    }))
    if (opts.json) {
      console.log(JSON.stringify(rows, null, 2))
      return 0
    }
    console.log(color.bold(`\nRules packs — ${scopeInfo.scope} (${rows.length})\n`))
    for (const row of rows) {
      const badge = row.installed ? ok("installed") : color.dim("not installed")
      console.log(
        `  ${color.cyan(row.id.padEnd(14))} ${String(row.files).padStart(2)} files ${String(Math.round(row.bytes / 1024)).padStart(3)} KB  ${badge}`,
      )
    }
    console.log("\nAdd packs with: ocm rules add common,typescript")
    console.log("Rules are appended to the managed AGENTS.md of the chosen scope.")
    return 0
  }
  if (opts.help) {
    console.log(HELP)
    return 0
  }
  if (sub === "add" || sub === "remove" || sub === "rm") {
    const packs = positionals
      .slice(2)
      .flatMap((arg) => arg.split(/[,\s]+/))
      .map((s) => s.trim())
      .filter(Boolean)
    if (packs.length === 0) {
      console.error(fail(`Missing rules pack id(s). Example: ocm rules ${sub} common,typescript`))
      return 2
    }
    if (!manifest) {
      console.error(fail(`OCM is not installed in ${scopeInfo.scope} scope. Run \`ocm install\` first.`))
      return 1
    }
    const result =
      sub === "add"
        ? addRules(scopeInfo, manifest, packs, { dryRun: Boolean(opts.dryRun) })
        : removeRules(scopeInfo, manifest, packs, { dryRun: Boolean(opts.dryRun) })
    if (!opts.dryRun) saveManifest(scopeInfo.manifestFile, manifest)
    printMcpActions(`OCM rules ${sub} — ${scopeInfo.scope}`, result.actions, Boolean(opts.dryRun))
    return 0
  }
  console.error(fail(`Unknown rules subcommand "${sub}". Use: ocm rules list | add <packs> | remove <packs>`))
  return 2
}

function runSkillsCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scopeInfo = resolveScope(opts.scope, opts.dir)
  const manifest = loadManifest(scopeInfo.manifestFile)
  if (["list", "ls"].includes(sub)) {
    const rows = listInstalledSkills(scopeInfo)
    if (opts.json) {
      console.log(JSON.stringify(rows.map(({ path: _ignored, ...row }) => row), null, 2))
      return 0
    }
    if (rows.length === 0) {
      console.log(info(`No skills installed in ${scopeInfo.scope} scope (${scopeInfo.root}). Run \`ocm install\` first.`))
      return 0
    }
    const visible = rows.filter((r) => !r.hidden).length
    console.log(
      color.bold(
        `\nInstalled skills — ${scopeInfo.scope}: ${rows.length} total, ${visible} visible, ${rows.length - visible} hidden (loadable via @skill-id)\n`,
      ),
    )
    for (const row of rows) {
      const badge = row.hidden ? color.dim("hidden ") : ok("visible")
      console.log(
        `  ${badge} ${color.cyan(row.id.padEnd(34))} ${color.dim(row.origin.padEnd(4))} ${row.description.slice(0, 90)}`,
      )
    }
    return 0
  }
  if (opts.help) {
    console.log(HELP)
    return 0
  }
  if (sub === "profile" || sub === "enable" || sub === "disable") {
    if (!manifest) {
      console.error(fail(`OCM is not installed in ${scopeInfo.scope} scope. Run \`ocm install\` first.`))
      return 1
    }
    const dryRun = Boolean(opts.dryRun)
    if (sub === "profile") {
      const profileName = positionals[2]
      if (!profileName) {
        console.error(fail(`Missing profile. Use one of: ${SKILL_PROFILES.join(", ")}`))
        return 2
      }
      if (!SKILL_PROFILES.includes(profileName)) {
        console.error(fail(`Unknown skills profile "${profileName}". Use one of: ${SKILL_PROFILES.join(", ")}`))
        return 2
      }
      const result = applySkillsProfile(scopeInfo, manifest, profileName, { dryRun })
      if (!dryRun) saveManifest(scopeInfo.manifestFile, manifest)
      console.log(color.bold(`\nOCM skills profile — ${scopeInfo.scope}\n`))
      console.log(`  profile: ${profileName}`)
      console.log(`  visible: ${result.visible} | hidden: ${result.hidden} | files changed: ${result.changedCount}`)
      if (dryRun) console.log(color.yellow("\nDry run — no files were written."))
      else console.log("\nHidden skills remain installed and loadable explicitly via @skill-id or the skill tool.")
      return 0
    }
    const ids = positionals
      .slice(2)
      .flatMap((arg) => arg.split(/[,\s]+/))
      .map((s) => s.trim())
      .filter(Boolean)
    if (ids.length === 0) {
      console.error(fail(`Missing skill id(s). Example: ocm skills ${sub} image-generation`))
      return 2
    }
    const result = setSkillsEnabled(scopeInfo, manifest, ids, sub === "enable", { dryRun })
    if (!dryRun) saveManifest(scopeInfo.manifestFile, manifest)
    console.log(color.bold(`\nOCM skills ${sub} — ${scopeInfo.scope}\n`))
    if (result.actions.length === 0) console.log("  unchanged")
    for (const action of result.actions) {
      console.log(`  ${ok(action.type)} ${action.rel} — ${action.hidden ? "hidden" : "visible"}`)
    }
    if (dryRun) console.log(color.yellow("\nDry run — no files were written."))
    return 0
  }
  console.error(fail(`Unknown skills subcommand "${sub}". Use: ocm skills list | profile <minimal|core|full> | enable <ids> | disable <ids>`))
  return 2
}

function parseCsv(value) {
  return String(value || "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function dataScope(opts) {
  return normalizeDataScope(opts.scope || "project")
}

function dataDir(opts) {
  return path.resolve(opts.dir || process.cwd())
}

function readBodyOption(opts) {
  if (typeof opts.content === "string") return opts.content
  if (typeof opts.file === "string") return fs.readFileSync(path.resolve(process.cwd(), opts.file), "utf8")
  if (opts.stdin) return fs.readFileSync(0, "utf8")
  return ""
}

function runMemoryCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scope = dataScope(opts)
  const dir = dataDir(opts)
  if (sub === "save") {
    const entry = saveMemory(scope, dir, {
      title: opts.title || positionals.slice(2).join(" "),
      content: readBodyOption(opts),
      kind: opts.kind || "note",
      tags: parseCsv(opts.tags),
    })
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else {
      console.log(ok(`memory saved: ${entry.id}`))
      console.log(`  title: ${entry.title} | kind: ${entry.kind} | scope: ${scope}`)
      console.log(`  file:  ${entry.file}`)
    }
    return 0
  }
  if (sub === "list" || sub === "ls") {
    const entries = listMemories(scope, dir)
    if (opts.json) {
      console.log(JSON.stringify(entries.map(({ file, text, ...rest }) => rest), null, 2))
      return 0
    }
    if (entries.length === 0) {
      console.log(info(`No memories saved in ${scope} scope (${dir}).`))
      return 0
    }
    console.log(color.bold(`\nMemory vault — ${scope} (${entries.length})\n`))
    for (const entry of entries) {
      console.log(`  ${color.cyan(entry.id)}`)
      console.log(`    ${entry.title} ${color.dim(`[${entry.kind}${entry.tags ? `, ${entry.tags}` : ""}]`)} — ${entry.createdAt}`)
    }
    return 0
  }
  if (sub === "search") {
    const query = positionals.slice(2).join(" ") || opts.content || ""
    const results = searchMemories(scope, dir, query)
    if (opts.json) {
      console.log(JSON.stringify(results.map(({ file, text, ...rest }) => rest), null, 2))
      return 0
    }
    console.log(color.bold(`\nMemory search — ${scope}: "${query}" (${results.length} result(s))\n`))
    for (const r of results) {
      console.log(`  ${color.cyan(r.id)} — ${r.title} ${color.dim(`[${r.kind}${r.tags ? `, ${r.tags}` : ""}]`)}`)
      console.log(color.dim(`    ${r.snippet.slice(0, 200)}`))
    }
    return 0
  }
  if (sub === "show" || sub === "read") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing memory id. Example: ocm memory show <id>"))
      return 2
    }
    const entry = getMemory(scope, dir, id)
    if (!entry) {
      console.error(fail(`Memory "${id}" not found in ${scope} scope.`))
      return 1
    }
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else console.log(entry.text.trim())
    return 0
  }
  if (sub === "remove" || sub === "rm") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing memory id. Example: ocm memory remove <id>"))
      return 2
    }
    const removed = removeMemory(scope, dir, id)
    console.log(removed ? ok(`memory removed: ${id}`) : warn(`memory "${id}" not found in ${scope} scope`))
    return removed ? 0 : 1
  }
  if (opts.help || sub === "help") {
    console.log(HELP)
    return 0
  }
  console.error(fail(`Unknown memory subcommand "${sub}". Use: ocm memory save|list|search|show|remove`))
  return 2
}

async function runSessionsCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scope = dataScope(opts)
  const dir = dataDir(opts)
  if (sub === "save") {
    const entry = saveSession(scope, dir, {
      title: opts.title || positionals.slice(2).join(" "),
      content: readBodyOption(opts),
      tags: parseCsv(opts.tags),
    })
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else {
      console.log(ok(`session checkpoint saved: ${entry.id}`))
      console.log(`  title: ${entry.title} | scope: ${scope}`)
      console.log(`  file:  ${entry.file}`)
    }
    return 0
  }
  if (sub === "list" || sub === "ls") {
    const entries = listSessions(scope, dir)
    if (opts.json) {
      console.log(JSON.stringify(entries.map(({ file, text, ...rest }) => rest), null, 2))
      return 0
    }
    if (entries.length === 0) {
      console.log(info(`No session checkpoints in ${scope} scope (${dir}).`))
      return 0
    }
    console.log(color.bold(`\nSession checkpoints — ${scope} (${entries.length})\n`))
    for (const entry of entries) {
      console.log(`  ${color.cyan(entry.id)} — ${entry.title} — ${entry.createdAt}`)
    }
    return 0
  }
  if (sub === "show" || sub === "read" || sub === "resume") {
    const idOrLatest = sub === "resume" ? positionals[2] || "latest" : positionals[2] || "latest"
    const entry = getSession(scope, dir, idOrLatest)
    if (!entry) {
      console.error(fail(`Session checkpoint "${idOrLatest}" not found in ${scope} scope.`))
      return 1
    }
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else {
      if (sub === "resume") {
        console.log(color.bold(`# Resuming session checkpoint: ${entry.title} (${entry.id})\n`))
      }
      console.log(entry.text.trim())
    }
    return 0
  }
  if (sub === "remove" || sub === "rm") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing session id. Example: ocm sessions remove <id>"))
      return 2
    }
    const removed = removeSession(scope, dir, id)
    console.log(removed ? ok(`session removed: ${id}`) : warn(`session "${id}" not found in ${scope} scope`))
    return removed ? 0 : 1
  }
  if (sub === "inspect" || sub === "db") {
    const report = await inspectOpenCodeSessions({
      dbPath: opts.db,
      limit: opts.limit,
      query: opts.query || positionals.slice(2).join(" "),
    })
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2))
      return report.available ? 0 : 1
    }
    if (!report.available) {
      console.error(fail(report.reason))
      return 1
    }
    console.log(formatOpenCodeDbReport(report))
    return 0
  }
  if (sub === "stats") {
    const report = await inspectOpenCodeSessions({
      dbPath: opts.db,
      includeSessions: false,
    })
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2))
      return report.available ? 0 : 1
    }
    if (!report.available) {
      console.error(fail(report.reason))
      return 1
    }
    console.log(formatOpenCodeStatsReport(report))
    return 0
  }
  if (opts.help || sub === "help") {
    console.log(HELP)
    return 0
  }
  console.error(fail(`Unknown sessions subcommand "${sub}". Use: ocm sessions save|list|show|resume|remove|inspect|stats`))
  return 2
}

function runInstinctsCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scope = dataScope(opts)
  const dir = dataDir(opts)
  if (sub === "add") {
    const title = opts.title || positionals.slice(2).join(" ")
    const result = addInstinct(scope, dir, {
      id: opts.id,
      title,
      trigger: opts.trigger,
      action: opts.action,
      confidence: opts.confidence,
      domain: opts.domain,
      evidence: opts.evidence,
    })
    if (opts.json) console.log(JSON.stringify(result, null, 2))
    else {
      console.log(ok(`instinct added: ${result.instinct.id}`))
      console.log(`  confidence: ${result.instinct.confidence} | domain: ${result.instinct.domain} | scope: ${scope}`)
      console.log(`  trigger: ${result.instinct.trigger}`)
      console.log(`  action:  ${result.instinct.action}`)
    }
    return 0
  }
  if (sub === "list" || sub === "ls" || sub === "status") {
    const project = listInstincts("project", dir).map((i) => ({ ...i, scope: "project" }))
    const global = listInstincts("global", dir).map((i) => ({ ...i, scope: "global" }))
    const rows = [...project, ...global].sort((a, b) => Number(b.confidence || 0) - Number(a.confidence || 0))
    if (opts.json) {
      console.log(JSON.stringify(rows, null, 2))
      return 0
    }
    console.log(color.bold(`\nInstincts — project + global (${rows.length})\n`))
    if (rows.length === 0) console.log("  (none yet — add with: ocm instincts add <title> --trigger ... --action ...)")
    for (const i of rows) {
      console.log(
        `  ${color.cyan(i.id.padEnd(28))} ${color.dim(`[${i.scope}]`)} conf=${Number(i.confidence).toFixed(2)} domain=${i.domain || "general"} uses=${i.uses || 0}`,
      )
      console.log(`    when: ${i.trigger}`)
      console.log(`    do:   ${i.action}`)
    }
    return 0
  }
  if (sub === "reinforce") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing instinct id. Example: ocm instincts reinforce <id>"))
      return 2
    }
    const result = reinforceInstinct(scope, dir, id)
    console.log(ok(`instinct reinforced: ${id} → confidence ${result.instinct.confidence} (uses ${result.instinct.uses})`))
    return 0
  }
  if (sub === "promote") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing instinct id. Example: ocm instincts promote <id>"))
      return 2
    }
    const result = promoteInstinct(dir, id)
    console.log(ok(`instinct promoted to global scope: ${result.instinct.id}`))
    console.log(`  file: ${result.file}`)
    return 0
  }
  if (sub === "remove" || sub === "rm") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing instinct id. Example: ocm instincts remove <id>"))
      return 2
    }
    const removed = removeInstinct(scope, dir, id)
    console.log(removed ? ok(`instinct removed: ${id}`) : warn(`instinct "${id}" not found in ${scope} scope`))
    return removed ? 0 : 1
  }
  if (sub === "export") {
    const data = exportInstincts(scope, dir)
    if (opts.file) {
      const out = path.resolve(process.cwd(), opts.file)
      fs.mkdirSync(path.dirname(out), { recursive: true })
      fs.writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`, "utf8")
      console.log(ok(`exported ${data.instincts.length} instinct(s) to ${out}`))
    } else {
      console.log(JSON.stringify(data, null, 2))
    }
    return 0
  }
  if (sub === "import") {
    const file = positionals[2] || opts.file
    if (!file) {
      console.error(fail("Missing import file. Example: ocm instincts import instincts.json"))
      return 2
    }
    const resolved = path.resolve(process.cwd(), file)
    let data
    try {
      data = JSON.parse(fs.readFileSync(resolved, "utf8"))
    } catch (error) {
      console.error(fail(`Could not read import file ${resolved}: ${error.message}`))
      return 1
    }
    const result = importInstincts(scope, dir, data)
    console.log(ok(`imported instincts into ${scope} scope: +${result.added} added, ${result.updated} updated, ${result.total} total`))
    return 0
  }
  if (sub === "evolve") {
    const clusters = evolveInstincts(dir)
    if (opts.json) {
      console.log(JSON.stringify(clusters, null, 2))
      return 0
    }
    console.log(color.bold(`\nInstinct evolution suggestions (${clusters.length} domain cluster(s))\n`))
    if (clusters.length === 0) console.log("  (no instincts found — add instincts first)")
    for (const cluster of clusters) {
      console.log(
        `  ${color.cyan(cluster.domain)} — ${cluster.count} instinct(s), avg confidence ${cluster.averageConfidence} → suggested skill: ${cluster.suggestedSkill}`,
      )
      for (const top of cluster.top) {
        console.log(`    - ${top.title} (${top.id}, conf ${top.confidence}, ${top.scope})`)
      }
    }
    console.log("\nUse `ocm instincts list --json` for full details. Evolutions are suggestions only.")
    return 0
  }
  if (sub === "suggest" || sub === "observe") {
    const analysis = suggestInstincts(dir, { minCount: opts.minCount, limit: opts.limit })
    let applied = null
    if (opts.apply) applied = applyInstinctSuggestions(scope, dir, analysis.suggestions)
    if (opts.json) {
      console.log(JSON.stringify({ ...analysis, applied }, null, 2))
      return 0
    }
    console.log(
      color.bold(`\nInstinct suggestions from ${analysis.observations} tool observation(s) (min count ${analysis.minCount})\n`),
    )
    if (analysis.suggestions.length === 0) {
      console.log("  (no suggestions yet ? ocm-hooks writes tool observations to .ocm/observations.jsonl during sessions)")
    }
    for (const s of analysis.suggestions) {
      console.log(
        `  ${color.cyan(s.id.padEnd(32))} conf=${Number(s.confidence).toFixed(2)} seen=${s.count}${s.existing ? color.dim(" [existing]") : ""}`,
      )
      console.log(`    ${s.title} ? ${s.evidence}`)
      console.log(`    when: ${s.trigger}`)
      console.log(`    do:   ${s.action}`)
    }
    if (applied) {
      console.log(ok(`instincts applied to ${scope} scope: +${applied.applied.length} added, ${applied.skipped} skipped (already exist)`))
    } else if (analysis.suggestions.length > 0) {
      console.log(info("Suggestions only. Re-run with --apply to save new ones as project instincts."))
    }
    return 0
  }
  if (opts.help || sub === "help") {
    console.log(HELP)
    return 0
  }
  console.error(fail(`Unknown instincts subcommand "${sub}". Use: ocm instincts add|list|status|suggest|reinforce|promote|remove|export|import|evolve`))
  return 2
}

function runWorktreeCli(positionals, opts) {
  const sub = positionals[1] || "status"
  if (opts.help || sub === "help") {
    console.log(HELP)
    return 0
  }
  const repo = opts.repo ? path.resolve(process.cwd(), opts.repo) : process.cwd()
  const baseOptions = { repoRoot: repo, base: opts.base || opts.baseRef, staleDays: opts.staleDays }
  if (sub === "status" || sub === "list" || sub === "ls") {
    const report = buildWorktreeReport(repo, baseOptions)
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2))
      return 0
    }
    console.log(
      formatWorktreeReport(report, {
        conflictsOnly: Boolean(opts.conflicts),
        staleOnly: Boolean(opts.stale),
        cleanupPlan: Boolean(opts.cleanupPlan),
      }),
    )
    return 0
  }
  if (sub === "cleanup") {
    const result = cleanupMergedWorktrees(repo, { ...baseOptions, apply: Boolean(opts.apply) })
    if (opts.json) {
      console.log(JSON.stringify({ repoRoot: result.report.repoRoot, plan: result.plan, removed: result.removed }, null, 2))
      return 0
    }
    console.log(formatWorktreeReport(result.report, { cleanupPlan: true }))
    if (opts.apply) console.log(ok(`removed ${result.removed.length} merged worktree(s)`))
    else console.log(info("Dry plan only ? pass --apply to remove fully merged worktrees."))
    return 0
  }
  if (sub === "create" || sub === "add") {
    const name = positionals[2]
    if (!name) {
      console.error(fail("Missing worktree name. Example: ocm worktree create feature-auth"))
      return 2
    }
    const created = createWorktree(repo, {
      repoRoot: repo,
      name,
      base: opts.base || opts.baseRef,
      branch: opts.branch,
      path: opts.path,
    })
    if (opts.json) console.log(JSON.stringify(created, null, 2))
    else {
      console.log(ok(`worktree created: ${created.branch}`))
      console.log(`  path: ${created.path}`)
      console.log(`  base: ${created.base}`)
    }
    return 0
  }
  if (sub === "remove" || sub === "rm") {
    const target = positionals[2]
    if (!target) {
      console.error(fail("Missing worktree name, branch or path. Example: ocm worktree remove feature-auth"))
      return 2
    }
    const removed = removeWorktree(repo, target, { repoRoot: repo, force: Boolean(opts.force) })
    if (opts.json) console.log(JSON.stringify(removed, null, 2))
    else console.log(ok(`worktree removed: ${removed.branch || removed.path}`))
    return 0
  }
  if (sub === "plan" || sub === "orchestrate") {
    const planFile = positionals[2]
    if (!planFile) {
      console.error(fail("Missing plan JSON. Example: ocm worktree plan plan.json --execute"))
      return 2
    }
    const resolved = path.resolve(process.cwd(), planFile)
    let config
    try {
      config = JSON.parse(fs.readFileSync(resolved, "utf8"))
    } catch (error) {
      console.error(fail(`Could not read plan ${resolved}: ${error.message}`))
      return 1
    }
    const plan = buildOrchestrationPlan({
      ...config,
      repoRoot: config.repoRoot ? path.resolve(path.dirname(resolved), config.repoRoot) : repo,
    })
    let execution = null
    let written = null
    if (opts.execute) execution = executeOrchestrationPlan(plan)
    else if (opts.writeOnly) written = materializeOrchestrationPlan(plan)
    if (opts.json) {
      console.log(JSON.stringify({ plan, execution, written }, null, 2))
      return 0
    }
    if (execution) {
      console.log(ok(`orchestration plan executed: ${execution.workers.length} worker(s)`))
      for (const worker of execution.workers) {
        console.log(`  ${worker.workerName}: ${worker.worktree} ${worker.worktreePath} (${worker.branchName})`)
        console.log(color.dim(`    task: ${worker.taskFile}`))
        console.log(color.dim(`    subagent: ${worker.suggestedSubagentPrompt}`))
      }
    } else if (written) {
      console.log(ok(`orchestration plan materialized: ${written.length} file(s) for ${plan.workerPlans.length} worker(s)`))
      for (const worker of plan.workerPlans) console.log(`  ${worker.workerName}: ${worker.taskFile} | worktree ${worker.worktreePath}`)
    } else {
      console.log(color.bold(`\nOrchestration plan: ${plan.sessionName} (${plan.workerPlans.length} worker(s))\n`))
      for (const worker of plan.workerPlans) {
        console.log(`  ${color.cyan(worker.workerName)} -> ${worker.branchName}`)
        console.log(`    worktree: ${worker.worktreePath}`)
        console.log(`    task: ${worker.taskFile}`)
        console.log(`    subagent: ${worker.suggestedSubagentPrompt}`)
      }
      console.log(info("Dry plan only ? use --write-only to write task/handoff/status files or --execute to also create git worktrees."))
    }
    return 0
  }
  console.error(fail(`Unknown worktree subcommand "${sub}". Use: ocm worktree status|create|remove|plan|cleanup`))
  return 2
}

function secretValueFromOpts(opts) {
  if (opts.valueStdin) return fs.readFileSync(0, "utf8").replace(/\r?\n$/, "")
  if (typeof opts.valueFile === "string") {
    return fs.readFileSync(path.resolve(process.cwd(), opts.valueFile), "utf8").replace(/\r?\n$/, "")
  }
  if (typeof opts.value === "string") return opts.value
  return null
}

function printSecretMetadata(entry) {
  console.log(ok(`secret: ${entry.id}`))
  console.log(`  label:    ${entry.label}`)
  console.log(`  provider: ${entry.provider || "-"}`)
  console.log(`  env:      ${entry.env}`)
  console.log(`  purpose:  ${entry.purpose}`)
  console.log(`  source:   ${entry.source}`)
  if (entry.owner) console.log(`  owner:    ${entry.owner}`)
  if (entry.notes) console.log(`  notes:    ${entry.notes}`)
  console.log(`  backend:  ${entry.backend}`)
  console.log(`  updated:  ${entry.updatedAt}`)
  if (entry.lastUsedAt) console.log(`  used:     ${entry.lastUsedAt}`)
  if (entry.maskedValue) console.log(`  value:    ${entry.maskedValue}`)
}

function runSecretsCli(positionals, opts) {
  const sub = positionals[1] || "list"
  const scope = dataScope(opts)
  const dir = dataDir(opts)
  if (opts.help || sub === "help") {
    console.log(HELP)
    return 0
  }
  if (sub === "backend" || sub === "status") {
    const info = secretsBackendInfo()
    if (opts.json) console.log(JSON.stringify(info, null, 2))
    else {
      console.log(color.bold(`\nOCM secrets backend\n`))
      console.log(`  backend:   ${info.id} — ${info.label}`)
      console.log(`  platform:  ${info.platform}`)
      console.log(`  available: ${info.available ? "yes" : `no${info.reason ? ` (${info.reason})` : ""}`}`)
    }
    return info.available ? 0 : 1
  }
  if (sub === "list" || sub === "ls") {
    const rows = listSecrets(scope, dir)
    if (opts.json) {
      console.log(JSON.stringify(rows, null, 2))
      return 0
    }
    if (rows.length === 0) {
      console.log(info(`No secrets saved in ${scope} scope (${dir}).`))
      return 0
    }
    console.log(color.bold(`\nOCM secrets — ${scope} (${rows.length})\n`))
    for (const row of rows) {
      console.log(`  ${color.cyan(row.id)} → ${row.env} ${color.dim(`[${row.backend}]`)}`)
      console.log(`    label:    ${row.label}`)
      console.log(`    purpose:  ${row.purpose}`)
      console.log(`    source:   ${row.source}`)
      if (row.provider) console.log(`    provider: ${row.provider}`)
      if (row.lastUsedAt) console.log(color.dim(`    lastUsed: ${row.lastUsedAt}`))
      console.log(`    value:    ${row.maskedValue}`)
    }
    return 0
  }
  if (sub === "show" || sub === "info" || sub === "reveal") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing secret id. Example: ocm secrets show <id>"))
      return 2
    }
    const reveal = Boolean(opts.reveal || sub === "reveal")
    const entry = getSecret(scope, dir, id, { reveal })
    if (opts.json) {
      console.log(JSON.stringify(entry, null, 2))
      return 0
    }
    if (reveal) {
      process.stdout.write(entry.value)
      return 0
    }
    printSecretMetadata(entry)
    return 0
  }
  if (sub === "add" || sub === "set") {
    const id = positionals[2] || opts.id
    if (!id) {
      console.error(fail("Missing secret id. Example: ocm secrets add <id> --purpose ... --source ... --value-stdin"))
      return 2
    }
    const value = secretValueFromOpts(opts)
    if (value === null) {
      console.error(fail("Missing secret value. Use --value-stdin (recommended), --value-file <path>, or --value <secret>."))
      return 2
    }
    const entry = addSecret(scope, dir, {
      id,
      value,
      label: opts.label,
      provider: opts.provider,
      env: opts.env,
      purpose: opts.purpose,
      source: opts.source,
      owner: opts.owner,
      notes: opts.notes,
      force: Boolean(opts.force),
    })
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else {
      console.log(ok(`secret saved: ${entry.id} (${entry.env})`))
      console.log(`  backend: ${entry.backend} | scope: ${scope}`)
      console.log(`  purpose: ${entry.purpose}`)
      console.log(`  source:  ${entry.source}`)
      console.log(`  metadata: ${secretsPathsForDisplay(scope, dir)}`)
    }
    return 0
  }
  if (sub === "update" || sub === "edit") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing secret id. Example: ocm secrets update <id> --purpose \"...\""))
      return 2
    }
    const patch = {}
    for (const key of ["label", "provider", "env", "purpose", "source", "owner", "notes"]) {
      if (opts[key] !== undefined) patch[key] = opts[key]
    }
    const value = secretValueFromOpts(opts)
    if (value !== null) patch.value = value
    if (Object.keys(patch).length === 0) {
      console.error(fail("No fields to update. Pass metadata flags or a new --value-stdin/--value-file/--value."))
      return 2
    }
    const entry = updateSecret(scope, dir, id, patch)
    if (opts.json) console.log(JSON.stringify(entry, null, 2))
    else {
      console.log(ok(`secret updated: ${entry.id}`))
      printSecretMetadata(entry)
    }
    return 0
  }
  if (sub === "remove" || sub === "rm" || sub === "delete") {
    const id = positionals[2]
    if (!id) {
      console.error(fail("Missing secret id. Example: ocm secrets remove <id>"))
      return 2
    }
    const removed = removeSecret(scope, dir, id)
    if (opts.json) console.log(JSON.stringify({ id, removed }, null, 2))
    else console.log(removed ? ok(`secret removed: ${id}`) : warn(`secret "${id}" not found in ${scope} scope`))
    return removed ? 0 : 1
  }
  if (sub === "exec" || sub === "run") {
    const idsArg = positionals[2]
    const ids = opts.all ? null : idsArg ? parseCsv(idsArg) : null
    if (!opts.all && (!ids || ids.length === 0)) {
      console.error(fail("Missing secret id(s). Use: ocm secrets exec <id[,id...]|--all> -- <command> [args...]"))
      return 2
    }
    const command = Array.isArray(opts.rest) ? opts.rest : []
    if (command.length === 0) {
      console.error(fail("Missing command. Use: ocm secrets exec <id[,id...]|--all> -- <command> [args...]"))
      return 2
    }
    const result = execWithSecrets(scope, dir, ids, command[0], command.slice(1), { cwd: process.cwd() })
    if (result.error) {
      console.error(fail(`Could not run command: ${result.error.message}`))
      return 1
    }
    return result.status
  }
  console.error(fail(`Unknown secrets subcommand "${sub}". Use: ocm secrets list|backend|show|reveal|add|update|remove|exec`))
  return 2
}

function secretsPathsForDisplay(scope, dir) {
  return secretsPaths(scope, dir).metaFile
}

export async function runCli(argv) {
  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (error) {
    console.error(fail(error.message))
    return 2
  }
  const { positionals, opts } = parsed
  const command = positionals[0] || (opts.version ? "version" : opts.help ? "help" : "help")

  try {
    switch (command) {
      case "version":
      case "--version": {
        console.log(`opencode-master ${packageVersion()}`)
        return 0
      }
      case "help": {
        console.log(HELP)
        return 0
      }
      case "setup": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        const setupOpts = await runSetup(opts)
        if (!setupOpts) {
          console.log("Setup cancelled — nothing was installed.")
          return 0
        }
        const result = install(setupOpts)
        printInstall(result, opts)
        if (!setupOpts.dryRun && !result.dryRun) {
          printSetupQuickCheck(doctor({ scope: setupOpts.scope, dir: setupOpts.dir }))
        }
        return 0
      }
      case "update":
      case "upgrade": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        return runUpdate(opts)
      }
      case "install":
      case "init": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        const result = install(opts)
        printInstall(result, opts)
        return 0
      }
      case "uninstall":
      case "remove": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        const result = uninstall(opts)
        return printUninstall(result)
      }
      case "doctor":
      case "check": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        const result = doctor(opts)
        if (opts.ping && result.manifest) {
          let config = null
          try {
            config = readConfig(result.scopeInfo.configFile)?.data || null
          } catch {
            config = null
          }
          const check = await pingProvider(resolvePingTarget(result.manifest, config))
          result.checks.push(check)
          result.ok = !result.checks.some((c) => c.status === "fail")
        }
        if (opts.json) console.log(JSON.stringify(result, null, 2))
        else printDoctor(result)
        return result.ok ? 0 : 1
      }
      case "mcp": {
        return runMcpCli(positionals, opts)
      }
      case "rules": {
        return runRulesCli(positionals, opts)
      }
      case "skills": {
        return runSkillsCli(positionals, opts)
      }
      case "memory": {
        return runMemoryCli(positionals, opts)
      }
      case "sessions":
      case "session": {
        return runSessionsCli(positionals, opts)
      }
      case "instincts":
      case "instinct": {
        return runInstinctsCli(positionals, opts)
      }
      case "secrets":
      case "secret":
      case "credentials": {
        return runSecretsCli(positionals, opts)
      }
      case "worktree":
      case "wt": {
        return runWorktreeCli(positionals, opts)
      }
      case "agentshield": {
        const { auditAgentConfig, formatAuditReport } = await import("../.opencode/plugins/ocm-security/agentshield.mjs")
        const target = positionals[1] ? path.resolve(process.cwd(), positionals[1]) : process.cwd()
        const result = auditAgentConfig(target)
        if (opts.json) console.log(JSON.stringify(result, null, 2))
        else console.log(formatAuditReport(result))
        return 0
      }
      case "security": {
        const securityIndex = argv.indexOf("security")
        const securityArgs = securityIndex >= 0 ? argv.slice(securityIndex + 1) : positionals.slice(1)
        return await runSecurityCli(securityArgs, { cwd: process.cwd() })
      }
      case "canvas": {
        const mode = positionals[1]
        if (mode !== "plan" && mode !== "ui") {
          console.error(fail("Missing canvas mode. Use: ocm canvas <plan|ui> <open|await|end|stop|...> <file>"))
          return 2
        }
        const script = path.join(sourceRoot(), "scripts", mode === "plan" ? "plan-canvas.js" : "ui-canvas.js")
        const env = { ...process.env }
        if (!env.OCM_PLAN_CANVAS_STATE_DIR) {
          env.OCM_PLAN_CANVAS_STATE_DIR = path.join(process.env.USERPROFILE || process.env.HOME || "", ".config", "opencode", "ocm", "plan-canvas")
        }
        const scriptArgs = positionals.slice(2)
        if (opts.help && !scriptArgs.includes("--help") && !scriptArgs.includes("-h")) scriptArgs.push("--help")
        const child = spawnSync(process.execPath, [script, ...scriptArgs], {
          stdio: "inherit",
          cwd: process.cwd(),
          env,
        })
        if (child.error) {
          console.error(fail(child.error.message))
          return 1
        }
        return child.status ?? 1
      }
      case "tools": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        printTools(Boolean(opts.json))
        return 0
      }
      case "list":
      case "ls": {
        printList(buildCatalog(), Boolean(opts.json))
        return 0
      }
      case "models": {
        printModels(Boolean(opts.json))
        return 0
      }
      case "detect": {
        const result = detectProject(opts.dir || process.cwd())
        if (opts.json) console.log(JSON.stringify(result, null, 2))
        else console.log(formatDetection(result))
        return 0
      }
      case "demo": {
        const plan = demoPlan(opts.dir || process.cwd())
        if (opts.json) console.log(JSON.stringify(plan.result, null, 2))
        else console.log(plan.text)
        return 0
      }
      default: {
        console.error(fail(`Unknown command "${command}". Run "ocm help" for usage.`))
        return 2
      }
    }
  } catch (error) {
    console.error(fail(error.message))
    return 1
  }
}

export { loadManifest, resolveScope, inspectMcpConfig }
