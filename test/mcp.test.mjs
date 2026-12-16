import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { parse } from "jsonc-parser"
import { install, loadManifest, saveManifest, uninstall } from "../src/install.mjs"
import { resolveScope } from "../src/paths.mjs"
import { addMcpServers, inspectMcpConfig, removeMcpServers } from "../src/mcp.mjs"
import { MCP_CATALOG, mcpCatalogList, resolveMcpCatalogEntry } from "../src/mcp-catalog.mjs"
import { doctor } from "../src/doctor.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-mcp-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function readJsonc(file) {
  const errors = []
  const data = parse(fs.readFileSync(file, "utf8"), errors, { allowTrailingComma: true })
  assert.deepEqual(errors, [], `invalid JSONC in ${file}`)
  return data
}

function cli(args, { cwd } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1" },
    encoding: "utf8",
  })
}

test("MCP catalog contains curated computer-use, browser and security presets", () => {
  const ids = Object.keys(MCP_CATALOG)
  for (const id of [
    "dsh-cua",
    "open-computer-use",
    "playwright",
    "chrome-devtools",
    "context7",
    "sequential-thinking",
    "memory",
    "pentest-anything",
    "pentest-method",
    "ocm-memory",
    "firecrawl",
    "exa",
    "n8n-mcp",
    "ffmpeg-media",
    "elevenlabs",
    "jira",
    "linear",
    "notion",
    "ghidra-mcp",
    "frida-mcp",
    "jadx-mcp",
    "mitmproxy-mcp",
  ]) {
    assert.ok(ids.includes(id), `missing MCP preset ${id}`)
  }
  const ocmMemory = resolveMcpCatalogEntry("ocm-memory")
  assert.ok(ocmMemory.server.command.join(" ").includes("ocm-memory-mcp.mjs"))
  assert.equal(resolveMcpCatalogEntry("firecrawl").server.environment.FIRECRAWL_API_KEY, "{env:FIRECRAWL_API_KEY}")
  assert.equal(resolveMcpCatalogEntry("exa").server.environment.EXA_API_KEY, "{env:EXA_API_KEY}")
  const list = mcpCatalogList()
  assert.equal(list.length, ids.length)
  for (const row of list) {
    assert.ok(row.label && row.description && row.category)
  }

  const dsh = resolveMcpCatalogEntry("dsh-cua")
  assert.equal(dsh.server.type, "local")
  assert.ok(dsh.server.command.join(" ").includes("--profile cua-mcp"))
  assert.equal(dsh.server.environment.DSH_CUA_CONSENT, "elicit")
  assert.ok(dsh.server.timeout.execution >= 600000)

  const pta = resolveMcpCatalogEntry("pentest-anything")
  assert.equal(pta.server.environment.PTA_ALLOW_AGENT_SCOPE, "0")
  assert.ok(pta.server.command.join(" ").includes("pentest-anything@2.6.0 mcp"))

  const c7 = resolveMcpCatalogEntry("context7")
  assert.equal(c7.server.type, "remote")
  assert.match(c7.server.url, /^https:\/\//)

  const playwright = resolveMcpCatalogEntry("playwright")
  assert.ok(playwright.server.command.join(" ").includes("@playwright/mcp@"))

  const n8n = resolveMcpCatalogEntry("n8n-mcp")
  assert.equal(n8n.server.type, "local")
  assert.equal(n8n.server.environment.MCP_MODE, "stdio")
  assert.ok(n8n.server.command.join(" ").includes("n8n-mcp@2.107.0"))

  const ffmpeg = resolveMcpCatalogEntry("ffmpeg-media")
  assert.equal(ffmpeg.server.type, "local")
  assert.ok(ffmpeg.server.command.join(" ").includes("ffmpeg-skill@4.40.16 mcp"))
  const elevenlabs = resolveMcpCatalogEntry("elevenlabs")
  assert.equal(elevenlabs.server.type, "remote")
  assert.equal(elevenlabs.server.url, "https://api.elevenlabs.io/v1/mcp")
  assert.deepEqual(elevenlabs.requires, [])
  assert.match(elevenlabs.notes, /OAuth/)
  assert.match(elevenlabs.notes, /credits/)
  const jira = resolveMcpCatalogEntry("jira")
  assert.equal(jira.server.type, "local")
  assert.ok(jira.server.command.join(" ").includes("mcp-atlassian@2.1.0"))
  assert.equal(jira.server.environment.ATLASSIAN_API_TOKEN, "{env:ATLASSIAN_API_TOKEN}")
  const linear = resolveMcpCatalogEntry("linear")
  assert.equal(linear.server.type, "remote")
  assert.match(linear.server.url, /^https:\/\/mcp\.linear\.app\//)
  const notion = resolveMcpCatalogEntry("notion")
  assert.equal(notion.server.type, "local")
  assert.ok(notion.server.command.join(" ").includes("@notionhq/notion-mcp-server@2.6.2"))
  assert.equal(notion.server.environment.NOTION_TOKEN, "{env:NOTION_TOKEN}")

  const ghidra = resolveMcpCatalogEntry("ghidra-mcp")
  assert.ok(ghidra.server.command.join(" ").includes("@ghidra-mcp/cli@2.4.0"))
  const frida = resolveMcpCatalogEntry("frida-mcp")
  assert.ok(frida.server.command.join(" ").includes("frida-mcp@1.0.0"))
  const jadx = resolveMcpCatalogEntry("jadx-mcp")
  assert.ok(jadx.server.command.join(" ").includes("jadx-mcp@1.4.1"))
  const mitmproxy = resolveMcpCatalogEntry("mitmproxy-mcp")
  assert.ok(mitmproxy.server.command.join(" ").includes("mitmproxy-mcp-rs@0.2.0"))
  for (const id of ["ghidra-mcp", "frida-mcp", "jadx-mcp", "mitmproxy-mcp"]) {
    const row = list.find((entry) => entry.id === id)
    assert.ok(row, `missing catalog row ${id}`)
    assert.equal(row.category, "reverse", `${id} should use the reverse category`)
  }
  assert.throws(() => resolveMcpCatalogEntry("nope"), /Unknown MCP preset/)
})

test("elevenlabs preset writes hosted remote MCP config and doctor sees it", (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project })
  const scopeInfo = resolveScope("project", project)
  const manifest = loadManifest(scopeInfo.manifestFile)
  const added = addMcpServers(scopeInfo, manifest, ["elevenlabs"])
  assert.ok(added.actions.some((a) => a.type === "add" && a.rel === "mcp.servers.elevenlabs"))
  saveManifest(scopeInfo.manifestFile, manifest)
  const config = readJsonc(scopeInfo.configFile)
  assert.deepEqual(config.mcp.servers.elevenlabs, {
    type: "remote",
    url: "https://api.elevenlabs.io/v1/mcp",
  })
  const doctorRes = doctor({ scope: "project", dir: project })
  assert.ok(
    doctorRes.checks.some(
      (c) => c.name === "MCP servers" && c.status === "ok" && /elevenlabs/.test(c.detail),
    ),
  )
  const removed = removeMcpServers(scopeInfo, manifest, ["elevenlabs"])
  assert.ok(removed.actions.some((a) => a.type === "remove" && a.rel === "mcp.servers.elevenlabs"))
  saveManifest(scopeInfo.manifestFile, manifest)
  assert.equal(readJsonc(scopeInfo.configFile).mcp, undefined)
})

test("add/remove MCP servers merge config safely and uninstall restores it", (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project })
  const scopeInfo = resolveScope("project", project)
  const manifest = loadManifest(scopeInfo.manifestFile)

  const added = addMcpServers(scopeInfo, manifest, ["playwright", "pentest-method"])
  assert.ok(added.actions.some((a) => a.type === "add" && a.rel === "mcp.servers.playwright"))
  saveManifest(scopeInfo.manifestFile, manifest)
  let config = readJsonc(scopeInfo.configFile)
  assert.equal(config.mcp.servers.playwright.type, "local")
  assert.ok(config.mcp.servers["pentest-method"].command.includes("@cyanheads/pentest-mcp-server@0.4.0"))

  const before = fs.readFileSync(scopeInfo.configFile, "utf8")
  const again = addMcpServers(scopeInfo, manifest, ["playwright"])
  assert.deepEqual(again.actions.map((a) => a.type), ["unchanged"])
  assert.equal(fs.readFileSync(scopeInfo.configFile, "utf8"), before, "idempotent add must not rewrite config")
  saveManifest(scopeInfo.manifestFile, manifest)

  const inspected = inspectMcpConfig(scopeInfo, manifest)
  assert.deepEqual(inspected.installed.sort(), ["pentest-method", "playwright"])

  const removed = removeMcpServers(scopeInfo, manifest, ["playwright"])
  assert.ok(removed.actions.some((a) => a.type === "remove" && a.rel === "mcp.servers.playwright"))
  saveManifest(scopeInfo.manifestFile, manifest)
  config = readJsonc(scopeInfo.configFile)
  assert.equal(config.mcp.servers.playwright, undefined)
  assert.ok(config.mcp.servers["pentest-method"])

  // remove remaining entry and verify empty mcp container is cleaned up
  removeMcpServers(scopeInfo, manifest, ["pentest-method"])
  saveManifest(scopeInfo.manifestFile, manifest)
  config = readJsonc(scopeInfo.configFile)
  assert.equal(config.mcp, undefined)

  // Re-add one and ensure uninstall removes it and the created config file
  addMcpServers(scopeInfo, manifest, ["dsh-cua"])
  saveManifest(scopeInfo.manifestFile, manifest)
  assert.ok(readJsonc(scopeInfo.configFile).mcp.servers["dsh-cua"])
  uninstall({ scope: "project", dir: project })
  assert.ok(!fs.existsSync(scopeInfo.configFile))
})

test("MCP add respects untracked user servers unless forced", (t) => {
  const project = tempDir(t)
  fs.writeFileSync(
    path.join(project, "opencode.jsonc"),
    JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        mcp: { servers: { playwright: { type: "local", command: ["my-custom"] } } },
      },
      null,
      2,
    ),
  )
  install({ scope: "project", dir: project })
  const scopeInfo = resolveScope("project", project)
  const manifest = loadManifest(scopeInfo.manifestFile)

  const skipped = addMcpServers(scopeInfo, manifest, ["playwright"])
  assert.equal(skipped.actions[0].type, "conflict")
  assert.deepEqual(readJsonc(scopeInfo.configFile).mcp.servers.playwright.command, ["my-custom"])

  const forced = addMcpServers(scopeInfo, manifest, ["playwright"], { force: true })
  assert.equal(forced.actions[0].type, "update")
  assert.ok(readJsonc(scopeInfo.configFile).mcp.servers.playwright.command.includes("npx"))

  saveManifest(scopeInfo.manifestFile, manifest)
  removeMcpServers(scopeInfo, manifest, ["playwright"])
  assert.deepEqual(readJsonc(scopeInfo.configFile).mcp.servers.playwright.command, ["my-custom"])
})

test("CLI mcp add/list/remove and install --mcp work on project scope", (t) => {
  const project = tempDir(t)
  const noInstall = cli(["mcp", "add", "playwright", "--scope", "project", "--dir", project])
  assert.equal(noInstall.status, 1)
  assert.match(noInstall.stderr, /not installed/)

  const installRes = cli(["install", "--scope", "project", "--dir", project, "--mcp", "playwright,pentest-method"])
  assert.equal(installRes.status, 0, installRes.stderr)
  let config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.ok(config.mcp.servers.playwright)
  assert.ok(config.mcp.servers["pentest-method"])

  const add = cli(["mcp", "add", "dsh-cua", "--scope", "project", "--dir", project])
  assert.equal(add.status, 0, add.stderr)
  config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.mcp.servers["dsh-cua"].environment.DSH_CUA_CONSENT, "elicit")

  const list = cli(["mcp", "list", "--scope", "project", "--dir", project, "--json"])
  assert.equal(list.status, 0)
  const rows = JSON.parse(list.stdout)
  equalStatus(rows, "dsh-cua", "installed")
  equalStatus(rows, "memory", "not installed")

  const disabled = cli(["mcp", "add", "memory", "--disabled", "--scope", "project", "--dir", project])
  assert.equal(disabled.status, 0)
  config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.mcp.servers.memory.disabled, true)

  const doctorRes = doctor({ scope: "project", dir: project })
  assert.ok(doctorRes.checks.some((c) => c.name === "MCP servers" && c.status === "ok"))
  assert.ok(doctorRes.checks.some((c) => c.name === "DeepSeek Harness (dsh)"))
  assert.ok(doctorRes.checks.some((c) => c.name === "Security allowlist"))
  assert.ok(doctorRes.checks.some((c) => c.name === "Desktop control"))

  const rm = cli(["mcp", "remove", "dsh-cua", "--scope", "project", "--dir", project])
  assert.equal(rm.status, 0)
  config = readJsonc(path.join(project, "opencode.jsonc"))
  assert.equal(config.mcp.servers["dsh-cua"], undefined)
  assert.ok(config.mcp.servers.playwright)

  const bad = cli(["mcp", "add", "nope", "--scope", "project", "--dir", project])
  assert.equal(bad.status, 2)

  const un = cli(["uninstall", "--scope", "project", "--dir", project])
  assert.equal(un.status, 0)
  assert.ok(!fs.existsSync(path.join(project, "opencode.jsonc")))
})

function equalStatus(rows, id, status) {
  const row = rows.find((r) => r.id === id)
  assert.ok(row, `missing row ${id}`)
  assert.equal(row.status, status)
}

test("CLI tools --json reports detected tools", () => {
  const res = cli(["tools", "--json"])
  assert.equal(res.status, 0, res.stderr)
  const tools = JSON.parse(res.stdout)
  assert.ok(Array.isArray(tools))
  assert.ok(tools.some((t) => t.name === "node" && t.available === true))
  assert.ok(tools.some((t) => t.name === "dsh" && t.category === "computer"))
  assert.ok(tools.some((t) => t.name === "semgrep" && t.category === "security"))
  assert.ok(tools.some((t) => t.category === "reverse"))
})
