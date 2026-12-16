import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { parse } from "jsonc-parser"
import { resolveScope } from "./paths.mjs"
import { getPath, readConfig } from "./config.mjs"
import { sha256 } from "./fs-utils.mjs"
import { loadManifest } from "./install.mjs"
import { normalizeHost, resolveHostScope } from "./hosts.mjs"
import { DEFAULT_AGENT } from "./constants.mjs"
import { inspectMcpConfig } from "./mcp.mjs"
import { detectTool } from "./tools.mjs"
import { IMAGE_MODEL_HINTS } from "./presets.mjs"

function findOpencodeCli() {
  const candidates = []
  const winDesktop = process.env.APPDATA
    ? path.join(process.env.APPDATA, "ai.opencode.desktop", "cli")
    : null
  if (winDesktop && fs.existsSync(winDesktop)) {
    const versions = fs
      .readdirSync(winDesktop, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .reverse()
    for (const v of versions) {
      const exe = path.join(winDesktop, v, process.platform === "win32" ? "opencode-cli.exe" : "opencode-cli")
      if (fs.existsSync(exe)) candidates.push(exe)
    }
  }
  candidates.push("opencode", "opencode-cli")
  for (const cmd of candidates) {
    try {
      const res = spawnSync(cmd, ["--version"], { encoding: "utf8", timeout: 8000, windowsHide: true })
      if (res.status === 0 && res.stdout) return { command: cmd, version: res.stdout.trim() }
    } catch {
      // try next candidate
    }
  }
  return null
}

function doctorHost(host, options) {
  const scopeInfo = resolveHostScope(host, options.scope, options.dir)
  const checks = []
  const add = (status, name, detail) => checks.push({ status, name, detail })
  const [major, minor] = process.versions.node.split(".").map(Number)
  if (major > 22 || (major === 22 && minor >= 5)) add("ok", "Node.js", `v${process.versions.node}`)
  else add("fail", "Node.js", `v${process.versions.node} (need >=22.5)`)
  add("info", "Host", `${host} (${scopeInfo.scope})`)
  add("info", "Scope", `${scopeInfo.scope} - ${scopeInfo.root}`)
  const manifestFile = scopeInfo.manifestFile
  let manifest = null
  try {
    manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : null
  } catch {
    manifest = null
  }
  if (!manifest || !Array.isArray(manifest.files)) {
    add("fail", "Install manifest", `not installed - run \`ocm install --host ${host}\``)
    return { scopeInfo, checks, ok: false, manifest: null, host }
  }
  add("ok", "Install manifest", `v${manifest.version} (${host})`)
  let missing = 0
  let modified = 0
  let intact = 0
  for (const file of manifest.files || []) {
    if (file.preserved) continue
    const target = file.target || path.join(scopeInfo.root, file.path)
    if (!fs.existsSync(target)) {
      missing++
      continue
    }
    const hash = sha256(fs.readFileSync(target, "utf8"))
    if (hash !== file.sha256) modified++
    else intact++
  }
  if (missing === 0 && modified === 0) add("ok", "Installed files", `${intact} intact`)
  else add("warn", "Installed files", `${intact} intact, ${modified} modified, ${missing} missing`)
  if (manifest.agentsMd?.path) add("ok", "AGENTS.md block", manifest.agentsMd.path)
  if (manifest.mcpConfig?.path) add("info", "MCP config", manifest.mcpConfig.path)
  const note =
    host === "claude"
      ? "Claude Code CLAUDE.md block, rules, agents, skills, commands and MCP (.mcp.json / ~/.claude.json) installed; OpenCode plugins/hooks/security/desktop tools are OpenCode-only and read-only is tool-restricted where supported."
      : host === "cursor"
      ? "Native rules/agents/skills/commands/MCP installed; OpenCode plugins/hooks/security/desktop tools are OpenCode-only."
      : host === "codex"
        ? "AGENTS.md, TOML agents, skills and config.toml MCP installed; OpenCode plugins/hooks/security/desktop tools are OpenCode-only and read-only is instruction-only."
        : "Antigravity rules/skills/agents/workflows/mcp_config.json installed; OpenCode plugins/hooks/security/desktop tools are OpenCode-only."
  add("info", "Host notes", note)
  const ok = missing === 0
  return { scopeInfo, checks, ok, manifest, host }
}

export function doctor(options = {}) {
  const host = normalizeHost(options.host || options.target || "opencode")
  if (host !== "opencode") return doctorHost(host, options)
  const scopeInfo = resolveScope(options.scope, options.dir)
  const checks = []
  const add = (status, name, detail) => checks.push({ status, name, detail })

  const [major, minor] = process.versions.node.split(".").map(Number)
  if (major > 22 || (major === 22 && minor >= 5)) {
    add("ok", "Node.js", `v${process.versions.node}`)
  } else {
    add("fail", "Node.js", `v${process.versions.node} (need >=22.5)`)
  }

  const cli = findOpencodeCli()
  if (cli) add("ok", "OpenCode CLI", `${cli.version} (${cli.command})`)
  else add("warn", "OpenCode CLI", "not found on PATH; install OpenCode 2.x to use these agents")

  add("info", "Scope", `${scopeInfo.scope} → ${scopeInfo.root}`)

  const manifest = loadManifest(scopeInfo.manifestFile)
  if (!manifest) {
    add("fail", "Install manifest", "not installed — run `ocm install`")
    return { scopeInfo, checks, ok: false, manifest: null }
  }
  add("ok", "Install manifest", `v${manifest.version} (${manifest.provider}${manifest.providerId ? `:${manifest.providerId}` : ""})`)

  let missing = 0
  let modified = 0
  let intact = 0
  for (const file of manifest.files || []) {
    if (file.preserved) continue
    const target = path.join(scopeInfo.root, file.path)
    if (!fs.existsSync(target)) {
      missing++
      continue
    }
    const hash = sha256(fs.readFileSync(target, "utf8"))
    if (hash !== file.sha256) modified++
    else intact++
  }
  if (missing > 0) add("fail", "Installed files", `${missing} missing, ${modified} modified, ${intact} intact`)
  else if (modified > 0) add("warn", "Installed files", `${intact} intact, ${modified} modified locally`)
  else add("ok", "Installed files", `${intact} intact`)

  if (manifest.agentsMd?.path && manifest.agentsMd?.managed) {
    const text = fs.existsSync(manifest.agentsMd.path) ? fs.readFileSync(manifest.agentsMd.path, "utf8") : ""
    if (text.includes("<!-- OCM:START -->")) add("ok", "Instructions block", manifest.agentsMd.path)
    else add("warn", "Instructions block", `missing OCM block in ${manifest.agentsMd.path}`)
  }

  const configPath = manifest.config?.path || scopeInfo.configFile
  if (fs.existsSync(configPath)) {
    try {
      const state = readConfig(configPath)
      const errors = []
      parse(state.text, errors, { allowTrailingComma: true })
      if (errors.length) add("fail", "Config JSONC", `syntax error in ${configPath}`)
      else {
        const model = getPath(state.data, ["model"])
        const defaultAgent = getPath(state.data, ["default_agent"])
        add(
          model.exists ? "ok" : "warn",
          "Default model",
          model.exists ? String(model.value) : "not set in config",
        )
        if (defaultAgent.exists && defaultAgent.value === DEFAULT_AGENT) {
          add("ok", "Default agent", DEFAULT_AGENT)
        } else {
          add("warn", "Default agent", defaultAgent.exists ? `${defaultAgent.value} (expected ${DEFAULT_AGENT})` : "not set")
        }
        const imageModel = getPath(state.data, ["experimental", "image_generate", "model"])
        if (imageModel.exists && imageModel.value) {
          const modelRef = String(imageModel.value)
          const provider = modelRef.split("/")[0]
          const envNames = IMAGE_MODEL_HINTS[provider] || []
          const hasEnv = envNames.length === 0 || envNames.some((name) => Boolean(process.env[name]))
          if (hasEnv) {
            add("ok", "Image model", `${modelRef} (generate_image available)`)
          } else {
            add(
              "warn",
              "Image model",
              `${modelRef} — no API key found in this shell (set ${envNames.join(" or ")} or connect the provider with /connect)`,
            )
          }
        } else {
          add("info", "Image model", "not configured (use --image-model or experimental.image_generate.model)")
        }
        if (manifest.provider === "openai-compatible" && manifest.providerId) {
          const provider = getPath(state.data, ["providers", manifest.providerId])
          if (provider.exists) add("ok", "Custom provider", `providers.${manifest.providerId} present`)
          else add("warn", "Custom provider", `providers.${manifest.providerId} not found in config`)
        }
      }
    } catch (error) {
      add("fail", "Config JSONC", error.message)
    }
  } else {
    add("warn", "Config JSONC", `not found at ${configPath}`)
  }

  try {
    const mcp = inspectMcpConfig(scopeInfo, manifest)
    if (mcp.installed.length > 0) {
      add("ok", "MCP servers", `configured by OCM: ${mcp.installed.join(", ")}`)
    } else {
      add("info", "MCP servers", "none added by OCM (optional: ocm mcp add dsh-cua,playwright,pentest-method)")
    }
    if ("dsh-cua" in mcp.servers) {
      const dsh = detectTool("dsh")
      if (dsh.available) add("ok", "DeepSeek Harness (dsh)", dsh.version || "installed")
      else add("warn", "DeepSeek Harness (dsh)", "dsh-cua MCP configured but `dsh` was not found (install DeepSeek Harness desktop app and add the dsh command)")
    }
    const serverNames = new Set(Object.keys(mcp.servers || {}))
    const hints = []
    if (!serverNames.has("context7")) hints.push("docs-lookup/documentation-lookup need it: ocm mcp add context7")
    if (!serverNames.has("playwright") && !serverNames.has("chrome-devtools")) {
      hints.push("e2e-runner/browser-qa need it: ocm mcp add playwright")
    }
    if (hints.length > 0) add("info", "MCP recommendations", hints.join("; "))
  } catch {
    add("warn", "MCP servers", "could not inspect mcp.servers in config")
  }

  add(
    "info",
    "Skills profile",
    `${manifest.skillsProfile || "core"} — use "ocm skills profile full" to auto-advertise all 386 skills; others load via @skill-id`,
  )
  if (manifest.rules?.packs?.length) add("ok", "Rules packs", manifest.rules.packs.join(", "))
  else add("info", "Rules packs", "none installed (optional: ocm rules add common,typescript)")
  const hookProfile = (process.env.OCM_HOOK_PROFILE || "standard").toLowerCase()
  const disabledHooks = process.env.OCM_DISABLED_HOOKS ? `; disabled: ${process.env.OCM_DISABLED_HOOKS}` : ""
  add("info", "Hook profile", `${hookProfile}${disabledHooks} — plugin ocm-hooks guards shell/edit/git actions`)

  if (process.env.OCM_SECURITY_ALLOWLIST || process.env.OCM_PENTEST_ALLOWLIST) {
    add("ok", "Security allowlist", "OCM_SECURITY_ALLOWLIST is set")
  } else {
    add("info", "Security allowlist", "not set — network security tools are limited to localhost (set OCM_SECURITY_ALLOWLIST=host1,*.example.com)")
  }
  if (process.env.OCM_DESKTOP_CONTROL === "1") {
    add("ok", "Desktop control", "enabled via OCM_DESKTOP_CONTROL=1")
  } else {
    add("info", "Desktop control", "disabled — read-only desktop tools work; set OCM_DESKTOP_CONTROL=1 to enable click/type/open/clipboard")
  }

  for (const envName of manifest.env || []) {
    if (process.env[envName]) add("ok", `Env ${envName}`, "set in this shell")
    else add("warn", `Env ${envName}`, "not set in this shell (connect via /connect or set it before starting OpenCode)")
  }

  const ok = !checks.some((c) => c.status === "fail")
  return { scopeInfo, checks, ok, manifest }
}
