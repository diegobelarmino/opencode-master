import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { demoPlan, detectProject, formatDetection } from "../src/detect.mjs"
import { collectSetupOptions, runSetup } from "../src/setup.mjs"

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-detect-"))
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  return dir
}

test("detect: Next.js + TypeScript + Prisma + Playwright", () => {
  const dir = fixture({
    "package.json": JSON.stringify({
      dependencies: { next: "^15.0.0", react: "^19.0.0", "@prisma/client": "^6.0.0" },
      devDependencies: { typescript: "^5.0.0", "@playwright/test": "^1.0.0", prisma: "^6.0.0" },
    }),
    "tsconfig.json": "{}",
    "prisma/schema.prisma": "datasource db { provider = \"postgresql\" }",
  })
  const result = detectProject(dir)
  assert.equal(result.detected, true)
  assert.ok(result.languages.includes("TypeScript"))
  assert.ok(result.frameworks.includes("Next.js"))
  assert.ok(result.databases.includes("Prisma"))
  assert.ok(result.testing.includes("Playwright"))
  assert.equal(result.suggestions.scope, "project")
  assert.ok(result.suggestions.rulesPacks.includes("typescript"))
  assert.ok(result.suggestions.rulesPacks.includes("react"))
  assert.ok(result.suggestions.rulesPacks.includes("web"))
  const mcpIds = result.suggestions.mcps.map((m) => m.id)
  assert.ok(mcpIds.includes("context7"))
  assert.ok(mcpIds.includes("playwright"))
  assert.ok(mcpIds.includes("chrome-devtools"))
  assert.match(result.suggestions.firstTask, /Next\.js/)
  assert.match(result.suggestions.setupCommand, /ocm setup --scope project/)
  assert.match(formatDetection(result), /Sugestão OCM/)
})

test("detect: Python FastAPI + data stack", () => {
  const dir = fixture({
    "pyproject.toml": "[project]\ndependencies = [\"fastapi\", \"pandas\", \"scikit-learn\", \"pytest\", \"sqlalchemy\"]\n",
  })
  const result = detectProject(dir)
  assert.ok(result.languages.includes("Python"))
  assert.ok(result.frameworks.includes("FastAPI"))
  assert.ok(result.testing.includes("pytest"))
  assert.ok(result.suggestions.rulesPacks.includes("python"))
  assert.match(result.suggestions.firstTask, /FastAPI/)
})

test("detect: Go service", () => {
  const dir = fixture({ "go.mod": "module example.com/api\n\ngo 1.23\n", Dockerfile: "FROM golang:1.23\n" })
  const result = detectProject(dir)
  assert.ok(result.languages.includes("Go"))
  assert.ok(result.infra.includes("Docker"))
  assert.ok(result.suggestions.rulesPacks.includes("golang"))
})

test("detect: empty directory falls back to generic suggestion", () => {
  const dir = fixture({})
  const result = detectProject(dir)
  assert.equal(result.detected, false)
  assert.equal(result.suggestions.scope, "global")
  assert.equal(result.suggestions.skillsProfile, "minimal")
  assert.match(formatDetection(result), /Nenhum manifesto/)
})

test("detect: never reads .env content as evidence", () => {
  const dir = fixture({ ".env": "FASTAPI_SECRET=should-not-appear\n" })
  const result = detectProject(dir)
  assert.equal(result.detected, false)
  assert.ok(!JSON.stringify(result).includes("should-not-appear"))
})

test("demo: plan carries detection, command and first task", () => {
  const dir = fixture({ "package.json": JSON.stringify({ dependencies: { express: "^4.0.0" } }) })
  const plan = demoPlan(dir)
  assert.match(plan.text, /primeira vitória/)
  assert.match(plan.text, /ocm setup/)
  assert.match(plan.text, /doctor --ping/)
})

test("setup --detect --yes: detection fills scope and MCPs", async () => {
  const dir = fixture({
    "package.json": JSON.stringify({ dependencies: { next: "^15.0.0", react: "^19.0.0" } }),
  })
  const logs = []
  const opts = await runSetup({ yes: true, detect: true, dir }, { log: (line) => logs.push(line) })
  assert.equal(opts.scope, "project")
  assert.match(opts.mcp, /context7/)
  assert.match(opts.mcp, /playwright/)
  assert.ok(logs.some((line) => line.includes("Detected project stack")))
})

test("setup wizard --detect: Enter accepts suggested MCPs", async () => {
  const dir = fixture({
    "package.json": JSON.stringify({ dependencies: { vue: "^3.0.0" } }),
  })
  const answers = ["", "", "", "", "", ""]
  const ask = async () => answers.shift() ?? ""
  const opts = await collectSetupOptions(ask, { detect: true, dir, say: () => {} })
  assert.equal(opts.scope, "project")
  assert.match(opts.mcp, /context7/)
})
