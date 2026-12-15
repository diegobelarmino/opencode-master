import { doctor } from "./doctor.mjs"
import { install, loadManifest, packageVersion, uninstall } from "./install.mjs"
import { buildCatalog } from "./catalog.mjs"
import { PROVIDER_PRESETS } from "./presets.mjs"
import { resolveScope } from "./paths.mjs"
import { color, fail, info, ok, warn } from "./fs-utils.mjs"

const BOOLEAN_FLAGS = new Set([
  "dry-run",
  "force",
  "inherit-model",
  "no-config",
  "with-agents-md",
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
  install       Install OCM agents, commands, skills, plugin and config
  uninstall     Remove files/config entries managed by OCM
  doctor        Check the installation, config and provider environment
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
  --deep-model <ref>         Model for planner and architect
  --inherit-model            Remove pinned models so agents inherit the session model
  --no-config                Do not touch opencode.jsonc
  --with-agents-md           Also manage AGENTS.md in global scope
  --force                    Overwrite files not created by OCM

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
  ocm doctor
  ocm uninstall --dry-run`

function printInstall(result) {
  const { scopeInfo, preset, actions, dryRun, models } = result
  console.log(color.bold(`\nOCM install — ${scopeInfo.scope}`))
  console.log(`Target:    ${color.cyan(scopeInfo.root)}`)
  console.log(`Provider:  ${preset.label}`)
  console.log(`Standard:  ${color.green(models.standard)}`)
  console.log(`Deep:      ${color.green(models.deep)}`)
  if (result.inheritModel) console.log(`Models:    ${color.yellow("inherit session model (not pinned)")}`)
  console.log("")

  const counts = { create: 0, update: 0, unchanged: 0, conflict: 0, appended: 0, created: 0, updated: 0 }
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
    } else if (action.type === "create" || action.type === "created") {
      counts.create++
      console.log(`  ${ok("create")} ${label}`)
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
    if (preset.env?.length) console.log(`    env:      ${preset.env.join(", ")}`)
    if (preset.notes) console.log(color.dim(`    note:     ${preset.notes}`))
  }
  console.log("")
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

export { loadManifest, resolveScope }
