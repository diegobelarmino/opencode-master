import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import {
  checkHookifyStop,
  formatObservationLine,
  parseHookifyRule,
  renderAutoSessionCheckpoint,
  summarizeObservation,
} from "../.opencode/plugins/ocm-hooks/lib.ts"
import {
  applyInstinctSuggestions,
  observationsFile,
  readObservations,
  suggestInstincts,
} from "../src/vault.mjs"
import { formatOpenCodeDbReport, formatOpenCodeStatsReport, inspectOpenCodeSessions } from "../src/opencode-db.mjs"
import {
  buildOrchestrationPlan,
  buildWorktreeReport,
  cleanupMergedWorktrees,
  createWorktree,
  executeOrchestrationPlan,
  listWorktrees,
  materializeOrchestrationPlan,
  planCleanup,
  removeWorktree,
} from "../src/worktrees.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")

function tempDir(t, prefix = "ocm-phase4-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function cli(args, { cwd, env } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1", ...(env || {}) },
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  })
}

function git(args, cwd) {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true })
  if (res.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${res.stderr || res.stdout}`)
  return (res.stdout || "").trim()
}

function initRepo(t) {
  const dir = tempDir(t, "ocm-wt-")
  git(["init", "-b", "main"], dir)
  git(["config", "user.email", "ocm-test@example.com"], dir)
  git(["config", "user.name", "OCM Test"], dir)
  git(["config", "core.autocrlf", "false"], dir)
  fs.writeFileSync(path.join(dir, "README.md"), "# test\n")
  git(["add", "README.md"], dir)
  git(["commit", "-m", "init"], dir)
  return dir
}

test("hookify stop rules, observation summaries, jsonl lines and auto checkpoints", () => {
  const stopRule = parseHookifyRule(
    "---\nname: require-handoff\nenabled: true\nevent: stop\naction: block\npattern: \".*\"\n---\nWrite a handoff summary before stopping.\n",
    "require-handoff.md",
  )
  assert.ok(stopRule)
  const stop = checkHookifyStop([stopRule], "standard")
  assert.equal(stop.blocked, true)
  assert.equal(stop.warnings.length, 1)
  assert.match(stop.warnings[0], /require-handoff/)
  assert.equal(checkHookifyStop([stopRule], "standard", "stop:hookify").warnings.length, 0)

  const promptOnly = parseHookifyRule(
    "---\nname: prompt-only\nenabled: true\nevent: prompt\naction: warn\npattern: deploy\n---\nNo deploy.\n",
    "prompt-only.md",
  )
  assert.deepEqual(checkHookifyStop([promptOnly], "standard"), { warnings: [], blocked: false })

  const secretCmd = "export GITHUB_TOKEN=ghp_aB3dE5fG7hI9jK1lM2nO4pQ6rS8tU0vW1xY2z"
  assert.equal(summarizeObservation("Bash", { command: secretCmd }), "[redacted secret command]")
  assert.equal(summarizeObservation("Bash", { command: "npm   test --watch=false" }), "npm test --watch=false")
  assert.equal(summarizeObservation("Edit", { filePath: "src/a.ts" }), "src/a.ts")
  assert.equal(summarizeObservation("Read", { file_path: "README.md" }), "README.md")

  const line = formatObservationLine({
    sessionID: "ses-123",
    tool: "Bash",
    summary: "npm test",
    ts: "2026-01-01T00:00:00.000Z",
  })
  assert.deepEqual(JSON.parse(line), {
    ts: "2026-01-01T00:00:00.000Z",
    session: "ses-123",
    tool: "Bash",
    summary: "npm test",
  })

  const checkpoint = renderAutoSessionCheckpoint({
    sessionID: "ses_abc/../def",
    reason: "idle",
    now: "2026-01-02T03:04:05.000Z",
    stats: {
      toolCount: 4,
      filesEdited: ["src/a.ts"],
      reads: ["src/a.ts", "README.md"],
      commands: ["npm test"],
    },
  })
  assert.equal(checkpoint.fileName, "auto-ses_abcdef.md")
  assert.match(checkpoint.id, /^ses-auto-ses_abcdef-20260102030405$/)
  assert.match(checkpoint.content, /Files edited:/)
  assert.match(checkpoint.content, /src\/a\.ts/)
  assert.match(checkpoint.content, /npm test/)
})

test("tool observations produce instinct suggestions and can be applied once", (t) => {
  const project = tempDir(t)
  const home = tempDir(t, "ocm-home-")
  const env = { USERPROFILE: home, HOME: home }
  const obsFile = observationsFile(project)
  fs.mkdirSync(path.dirname(obsFile), { recursive: true })
  const rows = [
    { ts: "2026-01-01T00:00:00Z", session: "s1", tool: "Bash", summary: "npm test" },
    { ts: "2026-01-01T00:01:00Z", session: "s1", tool: "Bash", summary: "npm test" },
    { ts: "2026-01-01T00:02:00Z", session: "s1", tool: "Bash", summary: "git status --short" },
    { ts: "2026-01-01T00:03:00Z", session: "s1", tool: "Bash", summary: "git status --short" },
    { ts: "2026-01-01T00:04:00Z", session: "s1", tool: "Edit", summary: "src/a.ts" },
    { ts: "2026-01-01T00:05:00Z", session: "s1", tool: "Edit", summary: "src/a.ts" },
    { ts: "2026-01-01T00:06:00Z", session: "s1", tool: "Edit", summary: "src/a.ts" },
    "not json",
  ]
  fs.writeFileSync(obsFile, rows.map((row) => (typeof row === "string" ? row : JSON.stringify(row))).join("\n") + "\n")
  assert.equal(readObservations(project).length, 7)

  const analysis = suggestInstincts(project, { minCount: 2 })
  const ids = analysis.suggestions.map((s) => s.id)
  assert.ok(ids.includes("run-tests-after-changes"))
  assert.ok(ids.includes("inspect-git-state"))
  assert.ok(ids.includes("frequent-edits-src"))
  const testSuggestion = analysis.suggestions.find((s) => s.id === "run-tests-after-changes")
  assert.equal(testSuggestion.count, 2)
  assert.match(testSuggestion.evidence, /2x/)
  assert.equal(testSuggestion.existing, false)

  const applied = applyInstinctSuggestions("project", project, analysis.suggestions)
  assert.equal(applied.skipped, 0)
  assert.equal(applied.applied.length, analysis.suggestions.length)
  assert.ok(applied.applied.every((instinct) => instinct.source === "observations"))
  const second = applyInstinctSuggestions("project", project, analysis.suggestions)
  assert.equal(second.applied.length, 0)
  assert.equal(second.skipped, analysis.suggestions.length)

  const suggestCli = cli(["instincts", "suggest", "--json", "--scope", "project", "--dir", project], { env })
  assert.equal(suggestCli.status, 0, suggestCli.stderr)
  const parsed = JSON.parse(suggestCli.stdout)
  assert.equal(parsed.observations, 7)
  assert.ok(parsed.suggestions.every((s) => s.existing === true))

  const applyCli = cli(
    ["instincts", "suggest", "--apply", "--json", "--scope", "project", "--dir", project],
    { env },
  )
  assert.equal(applyCli.status, 0, applyCli.stderr)
  assert.equal(JSON.parse(applyCli.stdout).applied.applied.length, 0)

  const listCli = cli(["instincts", "list", "--json", "--scope", "project", "--dir", project], { env })
  assert.equal(listCli.status, 0, listCli.stderr)
  const instincts = JSON.parse(listCli.stdout)
  assert.ok(instincts.some((i) => i.id === "run-tests-after-changes" && i.source === "observations"))
})

test("OpenCode session database introspection handles real schema and missing databases", async (t) => {
  const dir = tempDir(t)
  const dbPath = path.join(dir, "opencode.db")
  const { DatabaseSync } = await import("node:sqlite")
  const db = new DatabaseSync(dbPath)
  db.exec(`
    CREATE TABLE session_v2 (
      id TEXT PRIMARY KEY, title TEXT, parent_id TEXT, directory TEXT, agent TEXT, model TEXT,
      cost REAL, tokens_input INTEGER, tokens_output INTEGER, tokens_reasoning INTEGER,
      tokens_cache_read INTEGER, tokens_cache_write INTEGER, time_created INTEGER, time_updated INTEGER
    );
    CREATE TABLE session_message (
      id TEXT PRIMARY KEY, session_id TEXT, type TEXT, seq INTEGER, time_created INTEGER, time_updated INTEGER, data TEXT
    );
  `)
  const insertSession = db.prepare(
    "INSERT INTO session_v2 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
  insertSession.run(
    "ses_old",
    "Older session",
    null,
    "/project/a",
    "orchestrator",
    JSON.stringify({ id: "deepseek-v4.1-flash", providerID: "opencode-go" }),
    0.25,
    1000,
    200,
    50,
    300,
    0,
    1700000000000,
    1700000001000,
  )
  insertSession.run(
    "ses_new",
    "Newest session",
    null,
    "/project/b",
    "build",
    JSON.stringify({ id: "deepseek-v4.1-flash", providerID: "opencode-go" }),
    1.5,
    5000,
    900,
    100,
    2000,
    10,
    1700000005000,
    1700000009000,
  )
  insertSession.run(
    "ses_child",
    "Child session",
    "ses_new",
    "/project/b",
    "explorer",
    "{\"providerID\":\"deepseek\",\"id\":\"deepseek-chat\"}",
    0,
    100,
    10,
    0,
    0,
    0,
    1700000006000,
    1700000007000,
  )
  const insertMessage = db.prepare("INSERT INTO session_message VALUES (?, ?, ?, ?, ?, ?, ?)")
  insertMessage.run("msg_1", "ses_new", "user", 0, 1, 1, "{}")
  insertMessage.run("msg_2", "ses_new", "assistant", 1, 2, 2, "{}")
  insertMessage.run("msg_3", "ses_old", "user", 0, 1, 1, "{}")
  db.close()

  const report = await inspectOpenCodeSessions({ dbPath, limit: 2 })
  assert.equal(report.available, true)
  assert.equal(report.table, "session_v2")
  assert.equal(report.sessions.length, 2)
  assert.equal(report.sessions[0].id, "ses_new")
  assert.equal(report.sessions[0].model.label, "opencode-go/deepseek-v4.1-flash")
  assert.equal(report.sessions[0].messageCount, 2)
  assert.equal(report.sessions[0].tokens.input, 5000)
  assert.equal(report.stats.sessionCount, 3)
  assert.equal(report.stats.rootCount, 2)
  assert.equal(report.stats.childCount, 1)
  assert.equal(report.stats.cost, 1.75)
  assert.equal(report.stats.tokens.cacheWrite, 10)
  assert.equal(report.stats.totalTokens, 9670)
  assert.equal(report.stats.cacheHitRate, 0.2735)
  assert.equal(report.stats.topAgents.length, 3)
  assert.ok(report.stats.byAgent.some((row) => row.agent === "orchestrator" && row.count === 1))
  assert.equal(report.stats.byModel.length, 2)
  assert.ok(report.stats.byModel.some((row) => row.model === "opencode-go/deepseek-v4.1-flash" && row.count === 2))
  assert.ok(report.stats.byModel.some((row) => row.model === "deepseek/deepseek-chat" && row.count === 1))
  assert.match(formatOpenCodeDbReport(report), /OpenCode sessions database/)
  assert.match(formatOpenCodeDbReport(report), /Newest session/)
  assert.match(formatOpenCodeDbReport(report), /cache hit 27\.4%/)

  const cliInspect = cli(["sessions", "inspect", "--db", dbPath, "--limit", "5", "--json"])
  assert.equal(cliInspect.status, 0, cliInspect.stderr)
  const stdoutReport = JSON.parse(cliInspect.stdout)
  assert.equal(stdoutReport.available, true)
  assert.equal(stdoutReport.sessions.length, 3)

  const queried = cli(["sessions", "inspect", "--db", dbPath, "--query", "Older", "--json"])
  assert.equal(queried.status, 0, queried.stderr)
  const queriedReport = JSON.parse(queried.stdout)
  assert.equal(queriedReport.sessions.length, 1)
  assert.equal(queriedReport.sessions[0].id, "ses_old")

  const missing = cli(["sessions", "inspect", "--db", path.join(dir, "missing.db"), "--json"])
  assert.equal(missing.status, 1)
  const missingReport = JSON.parse(missing.stdout)
  assert.equal(missingReport.available, false)
  assert.match(missingReport.reason, /not found/)

  const statsCli = cli(["sessions", "stats", "--db", dbPath, "--json"])
  assert.equal(statsCli.status, 0, statsCli.stderr)
  const statsReport = JSON.parse(statsCli.stdout)
  assert.equal(statsReport.available, true)
  assert.equal(statsReport.sessions.length, 0)
  assert.equal(statsReport.stats.sessionCount, 3)
  assert.equal(statsReport.stats.childCount, 1)
  assert.equal(statsReport.stats.tokens.cacheWrite, 10)
  assert.equal(statsReport.stats.totalTokens, 9670)
  assert.equal(statsReport.stats.cacheHitRate, 0.2735)
  assert.equal(statsReport.stats.byModel.length, 2)
  assert.match(formatOpenCodeStatsReport(statsReport), /OpenCode sessions stats/)
  assert.match(formatOpenCodeStatsReport(statsReport), /cache hit rate: 27\.4%/)
  assert.match(formatOpenCodeStatsReport(statsReport), /by agent/)
  assert.match(formatOpenCodeStatsReport(statsReport), /by model/)

  const humanStats = cli(["sessions", "stats", "--db", dbPath])
  assert.equal(humanStats.status, 0, humanStats.stderr)
  assert.match(humanStats.stdout, /OpenCode sessions stats/)
  assert.match(humanStats.stdout, /cache hit rate: 27\.4%/)
  assert.match(humanStats.stdout, /by agent \(3\)/)
  assert.match(humanStats.stdout, /by model \(2\)/)
  assert.doesNotMatch(humanStats.stdout, /Newest session/)
})

test("native worktree create/status/cleanup and orchestration plan work end to end", (t) => {
  const repo = initRepo(t)
  const base = tempDir(t, "ocm-wt-out-")

  const created = createWorktree(repo, { name: "feature-one", path: path.join(base, "feature-one") })
  assert.equal(created.branch, "ocm/feature-one")
  assert.equal(created.base, "main")
  assert.ok(fs.existsSync(created.path))
  assert.equal(listWorktrees(repo).length, 2)

  // Fresh branch has no unique commits yet: looks merged, clean.
  let report = buildWorktreeReport(repo, { repoRoot: repo, baseBranch: "main" })
  const feature = report.worktrees.find((w) => w.branch === "ocm/feature-one")
  assert.equal(feature.state, "merged")
  assert.deepEqual(planCleanup(report).remove.map((r) => r.branch), ["ocm/feature-one"])

  // Uncommitted work marks it dirty and protects it from cleanup.
  fs.writeFileSync(path.join(created.path, "work.txt"), "dirty\n")
  report = buildWorktreeReport(repo, { repoRoot: repo, baseBranch: "main" })
  assert.equal(report.worktrees.find((w) => w.branch === "ocm/feature-one").state, "dirty")
  assert.equal(planCleanup(report).remove.length, 0)
  assert.throws(() => removeWorktree(repo, "feature-one"), /uncommitted changes/)

  fs.rmSync(path.join(created.path, "work.txt"))
  assert.equal(removeWorktree(repo, "feature-one").removed, true)
  assert.equal(listWorktrees(repo).length, 1)

  // Committed work -> merge-ready, kept by cleanup, then merged -> safe to remove.
  const second = createWorktree(repo, { name: "feature-two", path: path.join(base, "feature-two") })
  fs.writeFileSync(path.join(second.path, "feature.txt"), "hello\n")
  git(["add", "feature.txt"], second.path)
  git(["commit", "-m", "add feature"], second.path)
  report = buildWorktreeReport(repo, { repoRoot: repo, baseBranch: "main" })
  assert.equal(report.worktrees.find((w) => w.branch === "ocm/feature-two").state, "merge-ready")
  assert.equal(report.aggregates.mergeReadyCount, 1)
  assert.ok(planCleanup(report).keep.some((k) => k.branch === "ocm/feature-two"))

  git(["merge", "--no-edit", "ocm/feature-two"], repo)
  report = buildWorktreeReport(repo, { repoRoot: repo, baseBranch: "main" })
  assert.equal(report.worktrees.find((w) => w.branch === "ocm/feature-two").state, "merged")
  const cleanup = cleanupMergedWorktrees(repo, { repoRoot: repo, baseBranch: "main", apply: true })
  assert.equal(cleanup.removed.length, 1)
  assert.equal(cleanup.removed[0].branch, "ocm/feature-two")
  assert.equal(listWorktrees(repo).length, 1)

  // Orchestration plan materializes task/handoff/status files and creates worktrees.
  const plan = buildOrchestrationPlan({
    repoRoot: repo,
    sessionName: "demo session",
    baseRef: "HEAD",
    worktreeRoot: path.join(base, "orchestrated"),
    workers: [
      { name: "alpha", task: "Implement the alpha slice" },
      { name: "beta", task: "Implement the beta slice" },
    ],
  })
  assert.equal(plan.workerPlans.length, 2)
  const written = materializeOrchestrationPlan(plan)
  assert.equal(written.length, 6)
  assert.ok(fs.existsSync(plan.workerPlans[0].taskFile))
  assert.match(fs.readFileSync(plan.workerPlans[0].taskFile, "utf8"), /Implement the alpha slice/)
  const execution = executeOrchestrationPlan(plan)
  assert.equal(execution.workers.length, 2)
  assert.ok(execution.workers.every((w) => w.worktree === "created" && fs.existsSync(w.worktreePath)))
  assert.equal(listWorktrees(repo).length, 3)

  const statusCli = cli(["worktree", "status", "--repo", repo, "--base", "main", "--json"])
  assert.equal(statusCli.status, 0, statusCli.stderr)
  const statusReport = JSON.parse(statusCli.stdout)
  assert.equal(statusReport.aggregates.worktreeCount, 3)
  assert.ok(statusReport.worktrees.some((w) => w.branch === "orchestrator-demo-session-alpha"))

  const planFile = path.join(base, "plan.json")
  fs.writeFileSync(
    planFile,
    JSON.stringify({
      sessionName: "cli-plan",
      worktreeRoot: path.join(base, "cli-orchestrated"),
      coordinationRoot: path.join(repo, ".ocm", "orchestration"),
      workers: [{ name: "gamma", task: "Run gamma task" }],
    }),
  )
  const planCli = cli(["worktree", "plan", planFile, "--execute", "--json"], { cwd: repo })
  assert.equal(planCli.status, 0, planCli.stderr)
  const planOut = JSON.parse(planCli.stdout)
  assert.equal(planOut.execution.workers[0].worktree, "created")
  assert.ok(fs.existsSync(planOut.plan.workerPlans[0].taskFile))
})
