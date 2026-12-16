import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { Readable, Writable } from "node:stream"
import { fileURLToPath, pathToFileURL } from "node:url"
import { install } from "../src/install.mjs"
import { runSecurityCli } from "../src/security-cli.mjs"

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const bin = path.join(root, "bin", "ocm.mjs")
const pluginFile = path.join(root, ".opencode", "plugins", "multidive-security", "index.ts")

const HUMAN_ONLY = [
  "security.createProject",
  "security.createAudit",
  "security.startAudit",
  "security.resumeAudit",
  "security.approveAction",
  "security.updateConfig",
]

const REQUIRED_OPERATIONS = [
  "security.createProject",
  "security.listProjects",
  "security.createAudit",
  "security.startAudit",
  "security.pauseAudit",
  "security.resumeAudit",
  "security.getStatus",
  "security.getAudit",
  "security.listAudits",
  "security.getFindings",
  "security.getEvidence",
  "security.getReport",
  "security.approveAction",
  "security.updateConfig",
  "security.checkScope",
  "security.checkAction",
  "security.registerAsset",
  "security.listAssets",
  "security.setGoals",
  "security.addIntent",
  "security.claimIntent",
  "security.completeIntent",
  "security.proveGoal",
  "security.recordFact",
  "security.recordHint",
  "security.recordTraffic",
  "security.listTraffic",
  "security.getTraffic",
  "security.requestApproval",
  "security.listApprovals",
  "security.addEvidence",
  "security.addFinding",
  "security.validateFinding",
  "security.retestFinding",
  "security.consumeBudget",
  "security.getPlannerSnapshot",
  "security.finalizeAudit",
  "security.listOperations",
]

function tempDir(t, prefix = "ocm-multidive-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function runCli(args, { cwd, env } = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: cwd || root,
    env: { ...process.env, NO_COLOR: "1", ...env },
    encoding: "utf8",
    timeout: 60_000,
  })
}

function parseJson(result, label) {
  assert.equal(
    result.status,
    0,
    `${label} failed (exit ${result.status})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
  )
  try {
    return JSON.parse(result.stdout)
  } catch (error) {
    assert.fail(`${label}: invalid JSON stdout (${error.message})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`)
  }
}

function runCall(cwd, operation, input, extraArgs = [], env) {
  const result = runCli(
    [
      "security",
      "call",
      operation,
      "--input",
      JSON.stringify(input),
      "--principal",
      "tester",
      ...extraArgs,
    ],
    { cwd, env },
  )
  return parseJson(result, operation)
}

async function runSecurityCliLocal(args, options = {}) {
  const out = []
  const err = []
  const stdout = new Writable({
    write(chunk, _encoding, callback) {
      out.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk))
      callback()
    },
  })
  const stderr = new Writable({
    write(chunk, _encoding, callback) {
      err.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk))
      callback()
    },
  })
  const stdin = Readable.from(options.stdinLine ? [options.stdinLine] : [])
  if (options.isTTY !== false) stdin.isTTY = true
  const code = await runSecurityCli(args, {
    cwd: options.cwd || root,
    env: { ...process.env, NO_COLOR: "1", ...(options.env || {}) },
    stdin,
    stdout,
    stderr,
    confirmTimeoutMs: options.confirmTimeoutMs || 2_000,
  })
  return { code, stdout: out.join(""), stderr: err.join("") }
}

function parseLocalJson(result, label) {
  assert.equal(result.code, 0, `${label} failed (exit ${result.code})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`)
  try {
    return JSON.parse(result.stdout)
  } catch (error) {
    assert.fail(`${label}: invalid JSON stdout (${error.message})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`)
  }
}

async function runHumanCall(cwd, operation, input, { confirmText, extraArgs = [], env, inputArg } = {}) {
  const line =
    confirmText !== undefined ? confirmText : `APPROVE ${operation}\n`
  const rawInput = inputArg !== undefined ? inputArg : JSON.stringify(input)
  const result = await runSecurityCliLocal(
    [
      "call",
      operation,
      "--input",
      rawInput,
      "--principal",
      "tester",
      ...extraArgs,
    ],
    { cwd, env, stdinLine: line },
  )
  return result
}

test("ocm security operations --json lists required operations, humanOnly, and excludes human-only from agents", () => {
  const result = runCli(["security", "operations", "--json"])
  const data = parseJson(result, "security operations --json")
  assert.ok(Array.isArray(data.operations), "operations must be an array")
  assert.ok(Array.isArray(data.allowedForAgents), "allowedForAgents must be an array")
  assert.ok(Array.isArray(data.humanOnly), "humanOnly must be an array")
  for (const op of REQUIRED_OPERATIONS) {
    assert.ok(data.operations.includes(op), `missing operation: ${op}`)
  }
  for (const op of HUMAN_ONLY) {
    assert.ok(data.humanOnly.includes(op), `humanOnly must include ${op}`)
    assert.ok(!data.allowedForAgents.includes(op), `${op} must not be allowed for agents`)
  }
  assert.ok(data.allowedForAgents.includes("security.checkScope"), "checkScope must be allowed for agents")
})

test("ocm security operations (readable) includes human-only markers and TTY note", () => {
  const result = runCli(["security", "operations"])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /security\.createAudit/)
  assert.match(result.stdout, /security\.createAudit \[human-only\]/)
  assert.match(result.stdout, /security\.approveAction \[human-only\]/)
  assert.match(result.stdout, /interactive TTY confirmation/i)
})

test("ocm security --help documents interactive TTY human-only gate and trust boundary", () => {
  const help = runCli(["security", "--help"])
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /Human-only operations:/)
  assert.match(help.stdout, /APPROVE <operation>/)
  assert.match(help.stdout, /non-TTY/i)
  assert.match(help.stdout, /not an OS sandbox|same OS user/i)
})

test("ocm security CLI refuses human-only operations without TTY and dispatches nothing", (t) => {
  const project = tempDir(t)
  const cases = [
    ["security.createProject", { name: "no-tty-project" }],
    ["security.createAudit", { name: "no-tty-audit" }],
    ["security.startAudit", { auditId: "aud_example" }],
    ["security.resumeAudit", { auditId: "aud_example" }],
    [
      "security.approveAction",
      { auditId: "aud_example", approvalId: "apr_example", decision: "approve" },
    ],
    ["security.updateConfig", { config: {} }],
  ]
  for (const [operation, input] of cases) {
    const result = runCli(
      [
        "security",
        "call",
        operation,
        "--input",
        JSON.stringify(input),
        "--principal",
        "tester",
        "--json",
      ],
      { cwd: project },
    )
    assert.equal(result.status, 1, `${operation} must be refused without TTY`)
    assert.match(result.stderr, /human-only|interactive terminal|TTY/i, operation)
    assert.equal(result.stdout.trim(), "", `${operation} must not dispatch or print a result`)
  }
  assert.equal(
    fs.existsSync(path.join(project, "multidive-data")),
    false,
    "refused human-only calls must not create state",
  )
})

test("ocm security CLI still works non-interactively for non-human-only operations", (t) => {
  const project = tempDir(t)
  const projects = runCall(project, "security.listProjects", {})
  assert.ok(Array.isArray(projects.projects), `listProjects must return projects: ${JSON.stringify(projects)}`)
  const operations = runCall(project, "security.listOperations", {})
  assert.ok(Array.isArray(operations.operations), "listOperations must return operations")
})

test("human TTY confirmation rejects wrong confirmation and EOF without dispatching", async (t) => {
  const project = tempDir(t)
  const wrong = await runHumanCall(project, "security.createProject", { name: "wrong-confirm" }, {
    confirmText: "APPROVE security.createAudit\n",
  })
  assert.equal(wrong.code, 1)
  assert.match(
    wrong.stderr,
    /Human-only operation security\.createProject\. Type "APPROVE security\.createProject" to confirm: /,
  )
  assert.match(wrong.stderr, /confirmation mismatch|Refused/i)
  assert.equal(wrong.stdout.trim(), "")

  const eof = await runHumanCall(project, "security.createProject", { name: "eof" }, {
    confirmText: "",
  })
  assert.equal(eof.code, 1)
  assert.match(eof.stderr, /EOF|closed|confirmation/i)
  assert.equal(eof.stdout.trim(), "")

  const nonTtyResult = await runSecurityCliLocal(
    [
      "call",
      "security.createProject",
      "--input",
      JSON.stringify({ name: "non-tty" }),
      "--principal",
      "tester",
    ],
    { cwd: project, stdinLine: "APPROVE security.createProject\n", isTTY: false },
  )
  assert.equal(nonTtyResult.code, 1)
  assert.match(nonTtyResult.stderr, /requires an interactive terminal|TTY/i)
  assert.equal(fs.existsSync(path.join(project, "multidive-data")), false)
})

test("ocm security CLI end-to-end with TTY confirmations: project, audit, scope, status and approval", async (t) => {
  const project = tempDir(t)
  const dataDir = path.join(project, "multidive-data", "security")

  const createdProject = parseLocalJson(
    await runHumanCall(project, "security.createProject", { name: "multidive-cli-test" }),
    "security.createProject",
  )
  const projectId = createdProject.projectId ?? createdProject.id
  assert.ok(projectId, `createProject must return a project id: ${JSON.stringify(createdProject)}`)
  assert.ok(fs.existsSync(dataDir), "default data dir must be created under <cwd>/multidive-data/security")

  const auditInput = {
    projectId,
    name: "authorized example audit",
    // Literal public IP avoids depending on DNS availability in CLI tests;
    // engine DNS validation has dedicated coverage in security-engine tests.
    scope: { ips: ["93.184.216.34"], ports: [443] },
    authorization: { authorized: true, authorizedBy: "tester" },
  }
  fs.writeFileSync(path.join(project, "audit-input.json"), JSON.stringify(auditInput), "utf8")
  const createdAudit = parseLocalJson(
    await runHumanCall(project, "security.createAudit", auditInput, {
      inputArg: "@audit-input.json",
    }),
    "security.createAudit (@file)",
  )
  const auditId = createdAudit.auditId ?? createdAudit.id
  assert.ok(auditId, `createAudit must return an audit id: ${JSON.stringify(createdAudit)}`)

  const started = parseLocalJson(
    await runHumanCall(project, "security.startAudit", { auditId }),
    "security.startAudit",
  )
  assert.ok(started.status, `startAudit must return a status: ${JSON.stringify(started)}`)

  const status = runCall(project, "security.getStatus", { auditId })
  assert.ok(status.status, `getStatus must return a status: ${JSON.stringify(status)}`)

  const allowed = runCall(project, "security.checkScope", {
    auditId,
    target: "https://93.184.216.34",
  })
  assert.equal(allowed.allowed, true, `in-scope target must be allowed: ${JSON.stringify(allowed)}`)

  const outOfScope = runCall(project, "security.checkScope", {
    auditId,
    target: "https://evil.test",
  })
  assert.equal(outOfScope.allowed, false, `out-of-scope target must be denied: ${JSON.stringify(outOfScope)}`)

  const metadata = runCall(project, "security.checkScope", {
    auditId,
    target: "http://169.254.169.254/latest/meta-data",
  })
  assert.equal(metadata.allowed, false, `metadata endpoint must be denied: ${JSON.stringify(metadata)}`)

  const approvalReq = runCall(project, "security.requestApproval", {
    auditId,
    action: "http.request",
    target: "https://93.184.216.34",
    reason: "validate pending approval flow",
  })
  const approvalId = approvalReq.approvalId ?? approvalReq.requestId ?? approvalReq.id
  assert.ok(approvalId, `requestApproval must return an approval id: ${JSON.stringify(approvalReq)}`)

  const approvals = runCall(project, "security.listApprovals", { auditId })
  assert.ok(approvals !== undefined && approvals !== null, "listApprovals must return a result")

  const approved = parseLocalJson(
    await runHumanCall(project, "security.approveAction", {
      auditId,
      approvalId,
      decision: "approve",
      reason: "approved by human tester",
    }),
    "security.approveAction",
  )
  assert.ok(approved, "approveAction must return a result for a human principal after TTY confirmation")
})

test("ocm security call --data resolves relative to cwd", async (t) => {
  const project = tempDir(t)
  const dataDir = path.join(project, "rel-data")
  const created = parseLocalJson(
    await runHumanCall(
      project,
      "security.createProject",
      { name: "relative-data" },
      { extraArgs: ["--data", "rel-data"] },
    ),
    "security.createProject --data",
  )
  assert.ok(created.projectId ?? created.id)
  assert.ok(fs.existsSync(dataDir), "--data must resolve relative to cwd")
})

test("ocm security help and unknown command exit codes", () => {
  const help = runCli(["security", "--help"])
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /ocm security call/)
  assert.match(help.stdout, /ocm security operations/)

  const unknown = runCli(["security", "not-a-command"])
  assert.equal(unknown.status, 1)
  assert.match(unknown.stderr, /Unknown security command/)
})

test("multidive security plugin source exposes only ocm_security_call and guards human-only operations", () => {
  assert.ok(fs.existsSync(pluginFile), "multidive-security plugin index.ts must exist")
  const source = fs.readFileSync(pluginFile, "utf8")
  for (const needle of [
    "multidive.security",
    "ocm_security_call",
    "AGENT_ALLOWED_OPERATIONS",
    "HUMAN_ONLY_OPERATIONS",
    "security.approveAction",
    "security.createAudit",
    "security.startAudit",
    "security.resumeAudit",
    "security.updateConfig",
    "security.listOperations",
    "authorized/owned targets only",
  ]) {
    assert.ok(source.includes(needle), `plugin source must include ${needle}`)
  }
  assert.ok(!source.includes("ocm_security_approve"), "plugin must not expose an approval tool")
  assert.match(source, /human-only/i)
})

test("multidive security plugin resolves only trusted engine paths (no project-root fallback)", async (t) => {
  const plugin = await import(pathToFileURL(pluginFile).href)
  assert.equal(typeof plugin.engineCandidates, "function")
  assert.equal(typeof plugin.loadEngineModule, "function")

  const project = tempDir(t)
  // Plant project-controlled engines that must never be loaded implicitly.
  const fakeBody = 'throw new Error("project-controlled engine must not be imported")'
  for (const fakeDir of [
    path.join(project, "security-engine"),
    path.join(project, ".opencode", "security-engine"),
  ]) {
    fs.mkdirSync(fakeDir, { recursive: true })
    fs.writeFileSync(path.join(fakeDir, "index.mjs"), fakeBody, "utf8")
  }

  const candidates = plugin.engineCandidates(project, {})
  assert.ok(candidates.length >= 1, "must have a plugin-relative candidate")
  for (const candidate of candidates) {
    assert.ok(
      !candidate.startsWith(project),
      `must not resolve project-controlled engine paths: ${candidate}`,
    )
    assert.ok(!candidate.includes("../../../security-engine"), `no repo-root fallback: ${candidate}`)
  }
  assert.equal(
    candidates[candidates.length - 1],
    path.resolve(path.dirname(pluginFile), "../../security-engine/index.mjs"),
    "plugin-relative candidate must be ../../security-engine/index.mjs",
  )

  const customDir = path.join(project, "custom-engine")
  fs.mkdirSync(customDir, { recursive: true })
  fs.writeFileSync(path.join(customDir, "index.mjs"), fakeBody, "utf8")
  const envCandidates = plugin.engineCandidates(project, {
    OCM_SECURITY_ENGINE: customDir,
  })
  assert.equal(envCandidates[0], path.join(customDir, "index.mjs"), "OCM_SECURITY_ENGINE directory resolves to index.mjs")

  await assert.rejects(
    () => plugin.loadEngineModule(project, {}),
    /engine module not found|failed to load/i,
    "must not fall back to project-root engines",
  )

  const mod = await plugin.loadEngineModule(project, {
    OCM_SECURITY_ENGINE: path.join(root, "security-engine", "index.mjs"),
  })
  assert.equal(typeof mod.createSecurityEngine, "function")
  assert.equal(typeof mod.dispatchOperation, "function")
  assert.ok(Array.isArray(mod.HUMAN_ONLY_OPERATIONS))
  for (const op of HUMAN_ONLY) {
    assert.ok(mod.HUMAN_ONLY_OPERATIONS.includes(op), `plugin humanOnly must include ${op}`)
    assert.ok(!mod.AGENT_ALLOWED_OPERATIONS.includes(op), `plugin agent allowlist must exclude ${op}`)
  }
})

test("multidive security plugin tool lists humanOnly and refuses human-only operations early", async (t) => {
  const plugin = (await import(pathToFileURL(pluginFile).href)).default
  const project = tempDir(t)
  const dataDir = path.join(project, "data")
  const prevEngine = process.env.OCM_SECURITY_ENGINE
  const prevData = process.env.MULTIDIVE_DATA_DIR
  process.env.OCM_SECURITY_ENGINE = path.join(root, "security-engine", "index.mjs")
  process.env.MULTIDIVE_DATA_DIR = dataDir
  try {
    let tool
    await plugin.setup({
      location: { directory: project },
      tool: {
        transform: async (callback) => {
          callback({
            add: (definition) => {
              tool = definition
            },
          })
        },
      },
    })
    assert.ok(tool, "plugin must register a tool")
    assert.equal(tool.name, "ocm_security_call")

    const listing = await tool.execute({}, { agent: "orchestrator", sessionID: "ses_test" })
    const data = JSON.parse(listing.content)
    assert.ok(Array.isArray(data.humanOnly), "listing must include humanOnly")
    for (const op of HUMAN_ONLY) {
      assert.ok(data.humanOnly.includes(op), `listing humanOnly must include ${op}`)
      assert.ok(!data.allowedForAgents.includes(op), `listing allowedForAgents must exclude ${op}`)
    }

    for (const operation of HUMAN_ONLY) {
      const refused = await tool.execute(
        { operation, input: {} },
        { agent: "orchestrator", sessionID: "ses_test" },
      )
      assert.match(refused.content, /Refused/i, operation)
      assert.match(refused.content, /human-only/i, operation)
      assert.match(refused.content, /interactive terminal|TTY|MultiDive UI/i, operation)
    }
  } finally {
    if (prevEngine === undefined) delete process.env.OCM_SECURITY_ENGINE
    else process.env.OCM_SECURITY_ENGINE = prevEngine
    if (prevData === undefined) delete process.env.MULTIDIVE_DATA_DIR
    else process.env.MULTIDIVE_DATA_DIR = prevData
  }
})

test("project install ships security-engine and the multidive-security plugin with plugin-relative resolution", async (t) => {
  const project = tempDir(t)
  install({ scope: "project", dir: project })

  const engineFile = path.join(project, ".opencode", "security-engine", "index.mjs")
  const installedPlugin = path.join(project, ".opencode", "plugins", "multidive-security", "index.ts")
  assert.ok(fs.existsSync(engineFile), "installed project must include .opencode/security-engine/index.mjs")
  assert.ok(fs.existsSync(installedPlugin), "installed project must include multidive-security plugin")
  assert.equal(
    path.resolve(path.dirname(installedPlugin), "../../security-engine/index.mjs"),
    engineFile,
    "installed plugin-relative engine path must resolve to .opencode/security-engine/index.mjs",
  )

  const manifest = JSON.parse(
    fs.readFileSync(path.join(project, ".opencode", ".ocm-manifest.json"), "utf8"),
  )
  assert.ok(
    manifest.files.some((file) => file.kind === "engine" && file.path === "security-engine/index.mjs"),
    "manifest must track the installed security engine",
  )

  const mod = await import(pathToFileURL(engineFile).href)
  assert.equal(typeof mod.createSecurityEngine, "function")
  assert.equal(typeof mod.dispatchOperation, "function")
  assert.ok(Array.isArray(mod.OPERATIONS) && mod.OPERATIONS.includes("security.createAudit"))
  assert.ok(
    Array.isArray(mod.AGENT_ALLOWED_OPERATIONS) &&
      !mod.AGENT_ALLOWED_OPERATIONS.includes("security.approveAction"),
  )
})
