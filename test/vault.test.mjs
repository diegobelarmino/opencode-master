import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-vault-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function cli(args, { cwd, env } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1", ...(env || {}) },
    encoding: "utf8",
  })
}

test("memory vault saves, searches, shows and removes entries", (t) => {
  const project = tempDir(t)
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home }
  const dirArgs = ["--scope", "project", "--dir", project]

  const save = cli(
    ["memory", "save", "--title", "Auth design", "--content", "Use JWT with rotating keys and short expiry.", "--kind", "decision", "--tags", "auth,decision", ...dirArgs],
    { env },
  )
  assert.equal(save.status, 0, save.stderr)
  assert.match(save.stdout, /memory saved: mem-/)
  assert.ok(fs.existsSync(path.join(project, ".ocm", "memory")))

  const list = cli(["memory", "list", "--json", ...dirArgs], { env })
  assert.equal(list.status, 0, list.stderr)
  const entries = JSON.parse(list.stdout)
  assert.equal(entries.length, 1)
  assert.equal(entries[0].title, "Auth design")
  assert.equal(entries[0].kind, "decision")
  assert.match(entries[0].tags, /auth/)
  const id = entries[0].id

  const search = cli(["memory", "search", "rotating keys", "--json", ...dirArgs], { env })
  assert.equal(search.status, 0, search.stderr)
  const results = JSON.parse(search.stdout)
  assert.equal(results.length, 1)
  assert.match(results[0].snippet, /rotating keys/i)

  const none = cli(["memory", "search", "nonexistent-term", "--scope", "project", "--dir", project], { env })
  assert.equal(none.status, 0)
  assert.match(none.stdout, /0 result/)

  const show = cli(["memory", "show", id, ...dirArgs], { env })
  assert.equal(show.status, 0, show.stderr)
  assert.match(show.stdout, /Use JWT with rotating keys/)

  const remove = cli(["memory", "remove", id, ...dirArgs], { env })
  assert.equal(remove.status, 0, remove.stderr)
  const listAfter = cli(["memory", "list", "--json", ...dirArgs], { env })
  assert.equal(JSON.parse(listAfter.stdout).length, 0)

  const bad = cli(["memory", "save", "--title", "No body", ...dirArgs], { env })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /Missing memory content/)
})

test("session checkpoints save, list, resume latest and remove", (t) => {
  const project = tempDir(t)
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home }
  const dirArgs = ["--scope", "project", "--dir", project]

  const first = cli(["sessions", "save", "--title", "OAuth part 1", "--content", "Done: login endpoint. Pending: refresh token tests.", ...dirArgs], { env })
  assert.equal(first.status, 0, first.stderr)
  const second = cli(["sessions", "save", "--title", "OAuth part 2", "--content", "Added refresh token rotation; tests green.", ...dirArgs], { env })
  assert.equal(second.status, 0, second.stderr)

  const list = cli(["sessions", "list", "--json", ...dirArgs], { env })
  assert.equal(list.status, 0, list.stderr)
  const sessions = JSON.parse(list.stdout)
  assert.equal(sessions.length, 2)

  const resume = cli(["sessions", "resume", "latest", ...dirArgs], { env })
  assert.equal(resume.status, 0, resume.stderr)
  assert.match(resume.stdout, /refresh token rotation/)
  assert.match(resume.stdout, /Resuming session checkpoint/)

  const id = sessions.find((s) => s.title === "OAuth part 1").id
  const show = cli(["sessions", "show", id, ...dirArgs], { env })
  assert.equal(show.status, 0)
  assert.match(show.stdout, /login endpoint/)

  const remove = cli(["sessions", "remove", id, ...dirArgs], { env })
  assert.equal(remove.status, 0)
  const missing = cli(["sessions", "show", id, ...dirArgs], { env })
  assert.equal(missing.status, 1)
})

test("instincts add/list/reinforce/promote/export/import/evolve work end to end", (t) => {
  const project = tempDir(t)
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home }
  const dirArgs = ["--scope", "project", "--dir", project]

  const add1 = cli(
    [
      "instincts", "add", "Validate input at boundaries",
      "--trigger", "when handling external input",
      "--action", "validate and reject invalid shapes at the boundary",
      "--confidence", "0.6", "--domain", "security", "--evidence", "seen in reviews",
      "--json", ...dirArgs,
    ],
    { env },
  )
  assert.equal(add1.status, 0, add1.stderr)
  const inst1 = JSON.parse(add1.stdout).instinct
  assert.equal(inst1.id, "validate-input-at-boundaries")
  assert.equal(inst1.confidence, 0.6)
  assert.equal(inst1.domain, "security")

  const add2 = cli(
    [
      "instincts", "add", "Prefer tests first",
      "--trigger", "when fixing a bug",
      "--action", "write a failing regression test first",
      "--confidence", "0.7", "--domain", "testing",
      "--json", ...dirArgs,
    ],
    { env },
  )
  assert.equal(add2.status, 0, add2.stderr)

  const list = cli(["instincts", "list", "--json", ...dirArgs], { env })
  assert.equal(list.status, 0, list.stderr)
  const rows = JSON.parse(list.stdout)
  assert.equal(rows.filter((r) => r.scope === "project").length, 2)

  const reinforce = cli(["instincts", "reinforce", inst1.id, ...dirArgs], { env })
  assert.equal(reinforce.status, 0, reinforce.stderr)
  assert.match(reinforce.stdout, /confidence 0\.65/)
  const after = JSON.parse(cli(["instincts", "list", "--json", ...dirArgs], { env }).stdout)
  assert.equal(after.find((r) => r.id === inst1.id).confidence, 0.65)
  assert.equal(after.find((r) => r.id === inst1.id).uses, 1)

  const exportFile = path.join(project, "instincts-export.json")
  const exported = cli(["instincts", "export", "--file", exportFile, ...dirArgs], { env })
  assert.equal(exported.status, 0, exported.stderr)
  const exportedData = JSON.parse(fs.readFileSync(exportFile, "utf8"))
  assert.equal(exportedData.instincts.length, 2)

  const promote = cli(["instincts", "promote", inst1.id, "--dir", project], { env })
  assert.equal(promote.status, 0, promote.stderr)
  assert.match(promote.stdout, /promoted to global scope/)
  assert.ok(fs.existsSync(path.join(home, ".config", "opencode", "ocm", "instincts.json")))
  const globalRows = JSON.parse(cli(["instincts", "list", "--json", "--dir", project], { env }).stdout).filter((r) => r.scope === "global")
  assert.equal(globalRows.length, 1)
  assert.equal(globalRows[0].id, inst1.id)
  const promoteAgain = cli(["instincts", "promote", inst1.id, "--dir", project], { env })
  assert.equal(promoteAgain.status, 1)

  const remove = cli(["instincts", "remove", "prefer-tests-first", ...dirArgs], { env })
  assert.equal(remove.status, 0)
  const imported = cli(["instincts", "import", exportFile, ...dirArgs], { env })
  assert.equal(imported.status, 0, imported.stderr)
  assert.match(imported.stdout, /\+1 added/)
  const afterImport = JSON.parse(cli(["instincts", "list", "--json", ...dirArgs], { env }).stdout)
  assert.ok(afterImport.some((r) => r.id === "prefer-tests-first" && r.scope === "project"))

  const evolve = cli(["instincts", "evolve", "--json", "--dir", project], { env })
  assert.equal(evolve.status, 0, evolve.stderr)
  const clusters = JSON.parse(evolve.stdout)
  assert.ok(clusters.some((c) => c.domain === "security" && c.suggestedSkill === "learned-security"))
  assert.ok(clusters.some((c) => c.domain === "testing"))

  const bad = cli(["instincts", "add", "No trigger", "--action", "x", ...dirArgs], { env })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /Missing --trigger/)
})

test("global memory scope uses the OpenCode config home", (t) => {
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home }
  const save = cli(["memory", "save", "--title", "Global preference", "--content", "Prefer concise answers.", "--scope", "global"], { env })
  assert.equal(save.status, 0, save.stderr)
  assert.ok(fs.existsSync(path.join(home, ".config", "opencode", "ocm", "memory")))
  const list = cli(["memory", "list", "--json", "--scope", "global"], { env })
  assert.equal(JSON.parse(list.stdout).length, 1)
})
