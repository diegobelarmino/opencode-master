import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { secretsBackendInfo } from "../src/secrets.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-secrets-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function cli(args, { input, cwd } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    input,
    env: { ...process.env, NO_COLOR: "1" },
    encoding: "utf8",
  })
}

test("secrets backend reports platform backend and availability", () => {
  const info = secretsBackendInfo()
  assert.ok(["windows-dpapi", "macos-keychain", "linux-libsecret"].includes(info.id))
  assert.equal(typeof info.available, "boolean")
  if (!info.available) assert.ok(info.reason, "unavailable backend needs a reason")
})

test("ocm secrets uses OS backend, keeps values out of metadata/output, and injects env", (t) => {
  const info = secretsBackendInfo()
  if (!info.available) {
    t.skip(`OS secret backend unavailable: ${info.reason}`)
    return
  }
  const project = tempDir(t)
  const scope = ["--scope", "project", "--dir", project]
  const id = `test-cred-${Date.now()}`
  const secret = "sk-test-super-secret-value-12345-ç"
  const envName = "OCM_TEST_SECRET_KEY"

  const added = cli(
    [
      "secrets",
      "add",
      id,
      "--env",
      envName,
      "--label",
      "Test credential",
      "--provider",
      "unit-test",
      "--purpose",
      "Prove the OS vault flow works",
      "--source",
      "test/secrets.test.mjs",
      "--value-stdin",
      ...scope,
    ],
    { input: `${secret}\n` },
  )
  assert.equal(added.status, 0, added.stderr)
  assert.ok(!added.stdout.includes(secret), "add output must not reveal the secret")

  const metaFile = path.join(project, ".ocm", "secrets.json")
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"))
  const entry = meta.entries.find((item) => item.id === id)
  assert.ok(entry, "metadata entry missing")
  assert.equal(entry.env, envName)
  assert.equal(entry.purpose, "Prove the OS vault flow works")
  assert.equal(entry.source, "test/secrets.test.mjs")
  assert.equal(entry.backend, info.id)
  assert.ok(!("value" in entry), "metadata must not contain value")
  assert.ok(!fs.readFileSync(metaFile, "utf8").includes(secret), "metadata file leaked plaintext secret")
  if (process.platform === "win32") {
    const dpapiFile = path.join(project, ".ocm", "secrets.dpapi.json")
    const dpapi = fs.readFileSync(dpapiFile, "utf8")
    assert.ok(dpapi.length > 0)
    assert.ok(!dpapi.includes(secret), "DPAPI store must not contain plaintext")
  }

  const listed = cli(["secrets", "list", "--json", ...scope])
  assert.equal(listed.status, 0, listed.stderr)
  assert.ok(!listed.stdout.includes(secret), "list must not reveal the secret")
  const rows = JSON.parse(listed.stdout)
  const row = rows.find((item) => item.id === id)
  assert.equal(row.maskedValue, "********")
  assert.ok(!("value" in row))

  const shown = cli(["secrets", "show", id, "--json", ...scope])
  assert.equal(shown.status, 0, shown.stderr)
  assert.ok(!shown.stdout.includes(secret), "show must not reveal the secret without --reveal")
  assert.equal(JSON.parse(shown.stdout).maskedValue, "********")

  const revealed = cli(["secrets", "reveal", id, ...scope])
  assert.equal(revealed.status, 0, revealed.stderr)
  assert.equal(revealed.stdout, secret)

  const executed = cli([
    "secrets",
    "exec",
    id,
    ...scope,
    "--",
    process.execPath,
    "-e",
    `process.stdout.write(process.env.${envName} || "")`,
  ])
  assert.equal(executed.status, 0, executed.stderr)
  assert.equal(executed.stdout, secret)

  const afterExec = JSON.parse(cli(["secrets", "show", id, "--json", ...scope]).stdout)
  assert.ok(afterExec.lastUsedAt, "exec should record lastUsedAt")

  const duplicate = cli(
    [
      "secrets",
      "add",
      id,
      "--purpose",
      "dup",
      "--source",
      "test",
      "--value-stdin",
      ...scope,
    ],
    { input: "other" },
  )
  assert.notEqual(duplicate.status, 0)
  assert.match(duplicate.stderr, /already exists/i)
  assert.ok(!duplicate.stderr.includes(secret))

  const updated = cli(["secrets", "update", id, "--purpose", "Updated purpose", ...scope], {})
  assert.equal(updated.status, 0, updated.stderr)
  assert.equal(JSON.parse(cli(["secrets", "show", id, "--json", ...scope]).stdout).purpose, "Updated purpose")

  const newSecret = "rotated-secret-value-67890"
  const rotated = cli(["secrets", "update", id, "--value-stdin", ...scope], { input: newSecret })
  assert.equal(rotated.status, 0, rotated.stderr)
  assert.ok(!rotated.stdout.includes(newSecret))
  assert.equal(cli(["secrets", "reveal", id, ...scope]).stdout, newSecret)

  const removed = cli(["secrets", "remove", id, ...scope])
  assert.equal(removed.status, 0, removed.stderr)
  const missing = cli(["secrets", "show", id, ...scope])
  assert.notEqual(missing.status, 0)
  const execMissing = cli([
    "secrets",
    "exec",
    id,
    ...scope,
    "--",
    process.execPath,
    "-e",
    "process.exit(0)",
  ])
  assert.notEqual(execMissing.status, 0)
})
