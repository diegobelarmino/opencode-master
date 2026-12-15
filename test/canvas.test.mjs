import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-canvas-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("plan/ui canvas scripts and CLI wrapper work", (t) => {
  const home = tempDir(t, "ocm-canvas-home-")
  const project = tempDir(t, "ocm-canvas-proj-")
  const env = { ...process.env, USERPROFILE: home, HOME: home, NO_COLOR: "1" }

  const planHelp = spawnSync(process.execPath, [path.join(root, "scripts", "plan-canvas.js"), "--help"], {
    cwd: project,
    env,
    encoding: "utf8",
  })
  assert.equal(planHelp.status, 0, planHelp.stderr)
  assert.match(planHelp.stdout, /Plan Canvas/)
  assert.match(planHelp.stdout, /plan-canvas\.js open/)

  const uiHelp = spawnSync(process.execPath, [path.join(root, "scripts", "ui-canvas.js"), "--help"], {
    cwd: project,
    env,
    encoding: "utf8",
  })
  assert.equal(uiHelp.status, 0, uiHelp.stderr)
  assert.match(uiHelp.stdout, /UI Canvas/)

  const status = spawnSync(process.execPath, [path.join(root, "scripts", "plan-canvas.js")], {
    cwd: project,
    env,
    encoding: "utf8",
  })
  assert.equal(status.status, 0, status.stderr)
  const parsed = JSON.parse(status.stdout)
  assert.equal(parsed.server, "not running")

  const wrapped = spawnSync(process.execPath, [bin, "canvas", "plan", "--help"], {
    cwd: project,
    env,
    encoding: "utf8",
  })
  assert.equal(wrapped.status, 0, wrapped.stderr)
  assert.match(wrapped.stdout, /Plan Canvas/)

  const bad = spawnSync(process.execPath, [bin, "canvas", "nope"], { cwd: project, env, encoding: "utf8" })
  assert.equal(bad.status, 2)
})

test("plan-canvas command/skill use OCM binary names", () => {
  for (const rel of [".opencode/commands/plan-canvas.md", ".opencode/skills/plan-canvas/SKILL.md"]) {
    const text = fs.readFileSync(path.join(root, rel), "utf8")
    assert.match(text, /ocm-plan-canvas/)
    assert.ok(!text.includes("ecc-plan-canvas"), `${rel} should not reference ecc-plan-canvas`)
  }
  for (const rel of [".opencode/commands/ui-canvas.md", ".opencode/skills/ui-canvas/SKILL.md"]) {
    const text = fs.readFileSync(path.join(root, rel), "utf8")
    assert.match(text, /ocm-ui-canvas/)
    assert.ok(!text.includes("ecc-ui-canvas"), `${rel} should not reference ecc-ui-canvas`)
  }
})
