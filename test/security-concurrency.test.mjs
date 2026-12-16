import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawn } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"

import {
  createSecurityEngine,
  dispatchOperation,
  withFileLock,
} from "../security-engine/index.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const engineUrl = pathToFileURL(path.join(root, "security-engine", "index.mjs")).href

const HUMAN = { principal: { type: "human", id: "alice", source: "test" } }
const PLANNER = { principal: { type: "agent", agent: "security-planner", sessionID: "ses_plan" } }
const WEB = { principal: { type: "agent", agent: "security-web-worker", sessionID: "ses_web" } }

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ocm-sec-conc-"))
  t.after(() => {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore cleanup failure
    }
  })
  return dir
}

function runChild(env) {
  const script = `
const { createSecurityEngine, dispatchOperation } = await import(process.env.ENGINE_URL)
const engine = createSecurityEngine({ dataDir: process.env.DATA_DIR })
const context = { principal: { type: "agent", agent: process.env.AGENT_ID, sessionID: "ses_child" } }
const auditId = process.env.AUDIT_ID
const loops = Number(process.env.LOOPS || "4")
const claimed = []
for (let i = 0; i < loops; i++) {
  await dispatchOperation(engine, "security.consumeBudget", { auditId, tokens: 10, turns: 1, workerId: "spoofed" }, context)
  await dispatchOperation(engine, "security.recordTraffic", {
    auditId,
    workerId: "spoofed",
    request: { method: "GET", url: "http://127.0.0.1/" + process.env.AGENT_ID + "/" + i, headers: {} },
    response: { status: 200, headers: {}, body: "ok" },
    note: "concurrency",
  }, context)
  const result = await dispatchOperation(engine, "security.claimIntent", { auditId, role: "web" }, context)
  if (result && result.intent) claimed.push(result.intent.id)
}
process.stdout.write(JSON.stringify({ claimed }))
`
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: root,
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "pipe"],
      },
    )
    let stdout = ""
    let stderr = ""
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`child timed out\nstdout: ${stdout}\nstderr: ${stderr}`))
    }, 8000)
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8")
    })
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8")
    })
    child.on("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on("close", (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(`child exited ${code}\nstdout: ${stdout}\nstderr: ${stderr}`))
        return
      }
      try {
        resolve(JSON.parse(stdout))
      } catch (error) {
        reject(new Error(`invalid child output: ${error.message}\nstdout: ${stdout}\nstderr: ${stderr}`))
      }
    })
  })
}

test("two processes mutating the same audit preserve all writes and claim an intent only once", async (t) => {
  const dataDir = tempDir(t)
  const engine = createSecurityEngine({ dataDir })
  const created = await dispatchOperation(
    engine,
    "security.createAudit",
    {
      name: "Concurrency audit",
      goal: "Concurrent mutations",
      scope: { ips: ["127.0.0.1"] },
      authorization: { authorized: true, authorizedBy: "alice" },
    },
    HUMAN,
  )
  const auditId = created.auditId
  await dispatchOperation(engine, "security.startAudit", { auditId }, HUMAN)
  await dispatchOperation(
    engine,
    "security.setGoals",
    { auditId, goals: [{ id: "g1", title: "Goal" }] },
    PLANNER,
  )
  await dispatchOperation(
    engine,
    "security.addIntent",
    {
      auditId,
      goalId: "g1",
      title: "Single queued task",
      description: "race to claim",
      workerRole: "web",
      target: "http://127.0.0.1/",
    },
    PLANNER,
  )

  const loops = 4
  const [a, b] = await Promise.all([
    runChild({
      ENGINE_URL: engineUrl,
      DATA_DIR: dataDir,
      AUDIT_ID: auditId,
      AGENT_ID: "security-web-worker",
      LOOPS: String(loops),
    }),
    runChild({
      ENGINE_URL: engineUrl,
      DATA_DIR: dataDir,
      AUDIT_ID: auditId,
      AGENT_ID: "security-recon-worker",
      LOOPS: String(loops),
    }),
  ])

  const claimed = [...(a.claimed || []), ...(b.claimed || [])]
  assert.equal(claimed.length, 1, "the single queued intent must be claimed exactly once")

  const status = await dispatchOperation(engine, "security.getStatus", { auditId }, WEB)
  assert.equal(status.budgets.usage.tokens, 10 * loops * 2)
  assert.equal(status.budgets.usage.turns, loops * 2)
  assert.equal(status.counts.traffic, loops * 2)
  assert.equal(status.counts.running, 1)

  const traffic = await dispatchOperation(engine, "security.listTraffic", { auditId, limit: 50 }, WEB)
  assert.equal(traffic.traffic.length, loops * 2)
  assert.ok(traffic.traffic.every((record) => record.workerId === record.workerId.trim()))
  const workerIds = new Set(traffic.traffic.map((record) => record.workerId))
  assert.deepEqual([...workerIds].sort(), ["security-recon-worker", "security-web-worker"])
})

test("same-process concurrent dispatches serialize without deadlock or lost updates", async (t) => {
  const dataDir = tempDir(t)
  const engine = createSecurityEngine({ dataDir })
  const created = await dispatchOperation(
    engine,
    "security.createAudit",
    {
      name: "In-process concurrency",
      goal: "Parallel dispatch",
      scope: { domains: ["example.com"] },
      authorization: { authorized: true, authorizedBy: "alice" },
    },
    HUMAN,
  )
  const auditId = created.auditId
  await dispatchOperation(engine, "security.startAudit", { auditId }, HUMAN)

  await Promise.all(
    Array.from({ length: 6 }, () =>
      dispatchOperation(engine, "security.consumeBudget", { auditId, tokens: 5, turns: 1 }, WEB),
    ),
  )
  const status = await dispatchOperation(engine, "security.getStatus", { auditId }, WEB)
  assert.equal(status.budgets.usage.tokens, 30)
  assert.equal(status.budgets.usage.turns, 6)
})

test("withFileLock removes stale locks, times out cleanly, serializes async callbacks and releases on errors", async (t) => {
  const dir = tempDir(t)
  const lockPath = path.join(dir, ".lock")
  fs.writeFileSync(lockPath, "stale", "utf8")
  const old = new Date(Date.now() - 60_000)
  fs.utimesSync(lockPath, old, old)
  const result = withFileLock(lockPath, () => "acquired", { staleMs: 1000, timeoutMs: 1000 })
  assert.equal(result, "acquired")
  assert.equal(fs.existsSync(lockPath), false)

  assert.throws(
    () =>
      withFileLock(
        lockPath,
        () => {
          throw new Error("boom")
        },
        { timeoutMs: 1000 },
      ),
    /boom/,
  )
  assert.equal(fs.existsSync(lockPath), false)

  fs.writeFileSync(lockPath, "held", "utf8")
  assert.throws(
    () => withFileLock(lockPath, () => "never", { timeoutMs: 40, staleMs: 30_000 }),
    (error) => error && error.code === "LOCK_TIMEOUT",
  )
  assert.equal(fs.existsSync(lockPath), true)
  fs.unlinkSync(lockPath)

  const order = []
  await Promise.all([
    withFileLock(lockPath, async () => {
      order.push("first-start")
      await new Promise((resolve) => setTimeout(resolve, 30))
      order.push("first-end")
    }),
    withFileLock(lockPath, async () => {
      order.push("second")
    }),
  ])
  assert.deepEqual(order, ["first-start", "first-end", "second"])
})
