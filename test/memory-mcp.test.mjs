import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const server = path.join(root, "bin", "ocm-memory-mcp.mjs")

function tempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("ocm-memory-mcp stdio server exposes save/search/list/read tools", (t) => {
  const project = tempDir(t, "ocm-mcp-proj-")
  const home = tempDir(t, "ocm-mcp-home-")
  const messages = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "memory_save", arguments: { title: "API convention", content: "Use envelope responses for all endpoints.", kind: "decision", tags: ["api"] } } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "memory_search", arguments: { query: "envelope" } } },
    { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "memory_list", arguments: {} } },
  ]
  const first = spawnSync(process.execPath, [server], {
    cwd: project,
    env: { ...process.env, USERPROFILE: home, HOME: home, OCM_MEMORY_SCOPE: "project", OCM_MEMORY_DIR: project },
    input: `${messages.map((m) => JSON.stringify(m)).join("\n")}\n`,
    encoding: "utf8",
  })
  assert.equal(first.status, 0, first.stderr)
  const lines = first.stdout.trim().split(/\r?\n/).map((l) => JSON.parse(l))
  const byId = new Map(lines.map((l) => [l.id, l]))
  assert.equal(byId.get(1).result.protocolVersion, "2025-11-25")
  assert.equal(byId.get(1).result.serverInfo.name, "ocm-memory")
  const toolNames = byId.get(2).result.tools.map((t) => t.name).sort()
  assert.deepEqual(toolNames, ["memory_list", "memory_read", "memory_save", "memory_search"])
  assert.match(byId.get(3).result.content[0].text, /Saved memory mem-/)
  const searchResults = JSON.parse(byId.get(4).result.content[0].text)
  assert.equal(searchResults.length, 1)
  assert.equal(searchResults[0].title, "API convention")
  assert.match(searchResults[0].snippet, /envelope/i)
  const listed = JSON.parse(byId.get(5).result.content[0].text)
  assert.equal(listed.length, 1)
  const id = listed[0].id

  const second = spawnSync(process.execPath, [server], {
    cwd: project,
    env: { ...process.env, USERPROFILE: home, HOME: home, OCM_MEMORY_SCOPE: "project", OCM_MEMORY_DIR: project },
    input: `${JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "memory_read", arguments: { id } } })}\n`,
    encoding: "utf8",
  })
  assert.equal(second.status, 0, second.stderr)
  const readRes = JSON.parse(second.stdout.trim())
  assert.match(readRes.result.content[0].text, /Use envelope responses for all endpoints/)
  assert.ok(fs.existsSync(path.join(project, ".ocm", "memory")))
})
