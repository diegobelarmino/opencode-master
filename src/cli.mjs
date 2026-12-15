import { doctor } from "./doctor.mjs"
import { install, loadManifest, packageVersion, saveManifest, uninstall } from "./install.mjs"
import { buildCatalog } from "./catalog.mjs"
import { DEFAULT_IMAGE_MODEL, IMAGE_MODEL_EXAMPLES, PROVIDER_PRESETS } from "./presets.mjs"
import { resolveScope } from "./paths.mjs"
import { color, fail, info, ok, warn } from "./fs-utils.mjs"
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

const BOOLEAN_FLAGS = new Set([
  "dry-run",
  "force",
  "inherit-model",
  "no-config",
  "with-agents-md",
  "disabled",
  "no-image-model",
  "json",
  "help",
  "version",
])

const VALUE_FLAGS = new Set([
  "scope",
  "dir",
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
  install       Install OCM agents, commands, skills, plugins and config
  uninstall     Remove files/config entries managed by OCM
  doctor        Check the installation, config, MCP and provider environment
  mcp           Manage curated MCP servers (list, add, remove)
  rules         Manage optional ECC rules packs (list, add, remove)
  skills        Control skill visibility/context profile (list, profile, enable, disable)
  tools         Detect installed external security and computer-use tools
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
                             openai-compatible, ollama, anthropic, openai
  --model <provider/model>   Standard model for most agents
  --deep-model <ref>         Model for planner, architect and pentester
  --image-model <ref>        Default image model (default: google/gemini-3-pro-image)
  --no-image-model           Do not write experimental.image_generate.model
  --skills-profile <p>       minimal | core (default) | full — which skills are auto-advertised
  --inherit-model            Remove pinned models so agents inherit the session model
  --no-config                Do not touch opencode.jsonc
  --with-agents-md           Also manage AGENTS.md in global scope
  --mcp <ids>                Comma-separated MCP presets to add (see "ocm mcp list")
  --force                    Overwrite files not created by OCM

image models (generate_image):
  google/gemini-3-pro-image          Gemini 3 Pro Image (Nano Banana Pro) — default
  google/gemini-3.1-flash-image      Gemini 3.1 Flash Image (Nano Banana 2)
  openai/gpt-image-2                 OpenAI GPT Image 2
  xai/grok-imagine-image-2.0         xAI Grok Imagine 2.0

mcp options:
  ocm mcp list [--json] [--scope global|project] [--dir <path>]
  ocm mcp add <id[,id...]> [--disabled] [--dry-run] [--force]
  ocm mcp remove <id[,id...]> [--dry-run] [--force]
  Presets: dsh-cua, open-computer-use, playwright, chrome-devtools, context7,
           sequential-thinking, memory, pentest-anything, pentest-method

rules options (optional ECC rules packs):
  ocm rules list [--json] [--scope global|project] [--dir <path>]
  ocm rules add <pack[,pack...]> [--dry-run]
  ocm rules remove <pack[,pack...]> [--dry-run]
  Packs: common, typescript, python, react, golang, rust, java, ... (see "ocm rules list")

skills options (context budget for the 333 skills):
  ocm skills list [--json] [--scope global|project] [--dir <path>]
  ocm skills profile <minimal|core|full> [--dry-run]
  ocm skills enable <id[,id...]> / disable <id[,id...]> [--dry-run]
  Profiles: minimal (4 core skills advertised), core (10 OCM skills advertised,
  ECC skills hidden by default but loadable via @skill-id), full (all 333 advertised)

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
  ocm install --provider openai-compatible --provider-id gateway \\
    --base-url https://gateway.example.com/v1 --api-key-env GATEWAY_API_KEY \\
    --model gateway/deepseek-v4.1 --model-id deepseek-v4.1
  ocm install --provider ollama --model ollama/qwen3-coder
  ocm install --image-model google/gemini-3-pro-image
  ocm install --mcp dsh-cua,playwright,pentest-method
  ocm mcp add dsh-cua
  ocm mcp list
  ocm rules add common,typescript
  ocm skills profile core
  ocm tools
  ocm doctor
  ocm uninstall --dry-run`

function printInstall(result) {
  const { scopeInfo, preset, actions, dryRun, models } = result
  console.log(color.bold(`\nOCM install — ${scopeInfo.scope}`))
  console.log(`Target:    ${color.cyan(scopeInfo.root)}`)
  console.log(`Provider:  ${preset.label}`)
  console.log(`Standard:  ${color.green(models.standard)}`)
  console.log(`Deep:      ${color.green(models.deep)}`)
  console.log(
    `Image:     ${preset.imageModel ? color.green(preset.imageModel) : color.yellow("not configured (skipped)")}`,
  )
  console.log(`Skills:    ${color.green(result.manifest?.skillsProfile || "core")} profile (auto-advertised; others loadable via @skill-id)`)
  if (result.inheritModel) console.log(`Models:    ${color.yellow("inherit session model (not pinned)")}`)
  console.log("")

  const counts = { create: 0, update: 0, unchanged: 0, conflict: 0 }
  for (const action of actions) {
    let label = action.rel
    if (action.rel === "config") label = `config (${action.target})`
    const note = action.message ? color.dim(` — ${action.message}`) : ""
    if (action.type === "conflict") {
      counts.conflict++
      console.log(`  ${warn("conflict")} ${label}${note}`)
    } else if (action.type === "unchanged") {
      counts.unchanged++
      console.log(`  ${color.dim("unchanged")} ${label}`)
    } else if (action.type === "create" || action.type === "created" || action.type === "add") {
      counts.create++
      console.log(`  ${ok(action.type === "add" ? "add" : "create")} ${label}`)
    } else {
      counts.update++
      console.log(`  ${ok(action.type)} ${label}`)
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
    if (preset.name === "opencode-go") hints.push("OpenCode Go models use your OpenCode account — select them with /models if needed.")
    for (const envName of preset.env) hints.push(`Set ${envName} or connect the provider with /connect in OpenCode.`)
    hints.push("Open OpenCode in a project and run /orchestrate <task> or /plan <task>.")
    hints.push("Run `ocm doctor` to verify the installation.")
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
  console.log(color.bold(`\nOCM uninstall — ${scopeInfo.scope}`))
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
  const categories = ["core", "computer", "security"]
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
      case "install":
      case "init": {
        if (opts.help) {
          console.log(HELP)
          return 0
        }
        const result = install(opts)
        printInstall(result)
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
