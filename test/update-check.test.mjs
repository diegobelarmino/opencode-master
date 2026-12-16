import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  compareOcmVersions,
  fetchLatestOcmVersion,
  formatOcmUpdateNotice,
  installedOcmVersion,
  isOcmUpdateCacheFresh,
  ocmUpdateCheckSettings,
  readOcmUpdateCache,
  writeOcmUpdateCache,
} from "../.opencode/plugins/ocm/lib.ts"
import { runUpdate } from "../src/update.mjs"

function tempDir(t, prefix = "ocm-update-check-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("OCM update notice only appears when latest is newer than installed", () => {
  assert.equal(compareOcmVersions("0.12.0", "0.11.9"), 1)
  assert.equal(compareOcmVersions("0.11.9", "0.11.9"), 0)
  assert.equal(compareOcmVersions("0.11.8", "0.11.9"), -1)
  assert.equal(formatOcmUpdateNotice("0.11.9", "0.11.9"), null)
  assert.equal(formatOcmUpdateNotice("0.11.10", "0.11.9"), null)
  assert.equal(formatOcmUpdateNotice(null, "0.12.0"), null)
  const notice = formatOcmUpdateNotice("0.11.9", "0.12.0")
  assert.match(notice, /installed v0\.11\.9, latest v0\.12\.0/)
  assert.match(notice, /ocm update/)
  assert.match(notice, /npx -y opencode-master@0\.12\.0 update/)
  assert.match(notice, /restart OpenCode/i)
})

test("update cache is bounded, persisted and can be disabled or tuned by env", (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, "nested", "update-check.json")
  const now = 1_700_000_000_000
  assert.equal(readOcmUpdateCache(file), null)
  assert.equal(isOcmUpdateCacheFresh(null, now), false)
  writeOcmUpdateCache(file, "0.12.0", now)
  const cache = readOcmUpdateCache(file)
  assert.deepEqual(cache, { latest: "0.12.0", checkedAt: now })
  assert.equal(isOcmUpdateCacheFresh(cache, now + 1000, 60_000), true)
  assert.equal(isOcmUpdateCacheFresh(cache, now + 60_001, 60_000), false)

  const settings = ocmUpdateCheckSettings(
    { OCM_UPDATE_CHECK_CACHE: file, OCM_UPDATE_CHECK_TTL_MS: "120000" },
    dir,
  )
  assert.equal(settings.enabled, true)
  assert.equal(settings.cacheFile, file)
  assert.equal(settings.ttlMs, 120000)
  assert.equal(ocmUpdateCheckSettings({ OCM_UPDATE_CHECK: "0" }, dir).enabled, false)
  assert.equal(ocmUpdateCheckSettings({ OCM_DISABLE_UPDATE_CHECK: "1" }, dir).enabled, false)
})

test("installed OCM version resolves project manifest before global manifest", (t) => {
  const home = tempDir(t, "ocm-home-")
  const project = tempDir(t, "ocm-project-")
  const globalDir = path.join(home, ".config", "opencode")
  fs.mkdirSync(globalDir, { recursive: true })
  fs.writeFileSync(path.join(globalDir, ".ocm-manifest.json"), JSON.stringify({ version: "0.11.9" }))
  assert.equal(installedOcmVersion(project, home), "0.11.9")
  const projectScope = path.join(project, ".opencode")
  fs.mkdirSync(projectScope, { recursive: true })
  fs.writeFileSync(path.join(projectScope, ".ocm-manifest.json"), JSON.stringify({ version: "0.11.8" }))
  assert.equal(installedOcmVersion(project, home), "0.11.8")
  assert.equal(installedOcmVersion(tempDir(t), tempDir(t)), null)
})

test("latest OCM version fetch handles success, HTTP errors and network failures", async () => {
  let seenUrl = ""
  let seenHeaders = null
  const okFetch = async (url, init) => {
    seenUrl = url
    seenHeaders = init.headers
    return { ok: true, json: async () => ({ version: "0.12.0" }) }
  }
  assert.equal(await fetchLatestOcmVersion(okFetch, "https://registry.example/ocm", 1000), "0.12.0")
  assert.equal(seenUrl, "https://registry.example/ocm")
  assert.equal(seenHeaders.accept, "application/json")
  assert.equal(await fetchLatestOcmVersion(async () => ({ ok: false, json: async () => ({}) })), null)
  assert.equal(await fetchLatestOcmVersion(async () => ({ ok: true, json: async () => ({}) })), null)
  assert.equal(await fetchLatestOcmVersion(async () => { throw new Error("offline") }), null)
})

test("ocm update --check --json prints a machine-readable check result", async (t) => {
  const project = tempDir(t, "ocm-update-project-")
  const scopeDir = path.join(project, ".opencode")
  fs.mkdirSync(scopeDir, { recursive: true })
  fs.writeFileSync(
    path.join(scopeDir, ".ocm-manifest.json"),
    JSON.stringify({ version: "0.11.8", provider: "opencode-go", files: [] }),
  )
  const lines = []
  const status = await runUpdate(
    { scope: "project", dir: project, check: true, json: true },
    {
      fetchImpl: async () => ({ ok: true, json: async () => ({ version: "0.12.0" }) }),
      log: (line) => lines.push(String(line)),
    },
  )
  assert.equal(status, 0)
  const payload = JSON.parse(lines.join("\n"))
  assert.equal(payload.scope, "project")
  assert.equal(payload.installed, "0.11.8")
  assert.equal(payload.latest, "0.12.0")
  assert.equal(payload.updateAvailable, true)
  assert.equal(payload.provider, "opencode-go")
  assert.match(payload.updateCommand, /opencode-master@0\.12\.0 install --scope project/)
})
