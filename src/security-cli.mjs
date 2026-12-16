/**
 * MultiDive Security CLI bridge (`ocm security ...`).
 *
 * Human-facing CLI over the local MultiDive Security engine
 * (`security-engine/index.mjs`). The CLI dispatches with a human principal
 * (`context.principal.type === "human"`). Human-only operations additionally
 * require an interactive TTY confirmation prompt; non-TTY invocations (for
 * example from agents or pipes) are refused without dispatching.
 *
 * Residual trust boundary: this prompt is a guardrail for normal agent/plugin
 * paths, not an OS sandbox. A process running as the same OS user can still
 * invoke Node directly or import `security-engine` with a fabricated principal.
 * Stronger isolation requires a separate OS user, filesystem permissions or a
 * remote approval UI/token.
 */
import fs from "node:fs"
import path from "node:path"

const ENGINE_MODULE = "../security-engine/index.mjs"
let engineApi = null
let engineLoadError = null
try {
  engineApi = await import(ENGINE_MODULE)
} catch (error) {
  engineLoadError = error instanceof Error ? error.message : String(error)
}

// Fail-closed contract list. The engine exports HUMAN_ONLY_OPERATIONS and the
// CLI uses the union so a stale/missing export cannot silently downgrade a
// human-only operation to non-interactive dispatch.
const REQUIRED_HUMAN_ONLY_OPERATIONS = Object.freeze([
  "security.createProject",
  "security.createAudit",
  "security.startAudit",
  "security.resumeAudit",
  "security.approveAction",
  "security.updateConfig",
])

const CONFIRM_TIMEOUT_MS = 60_000

function requireEngine() {
  if (!engineApi) {
    throw new Error(
      `MultiDive Security engine is not installed (could not load ${ENGINE_MODULE}): ${engineLoadError || "module not found"}`,
    )
  }
  if (typeof engineApi.createSecurityEngine !== "function" || typeof engineApi.dispatchOperation !== "function") {
    throw new Error(`${ENGINE_MODULE} is missing createSecurityEngine/dispatchOperation exports`)
  }
  return engineApi
}

function humanOnlyOperations(api) {
  const fromEngine =
    Array.isArray(api?.HUMAN_ONLY_OPERATIONS) &&
    api.HUMAN_ONLY_OPERATIONS.every((op) => typeof op === "string")
      ? api.HUMAN_ONLY_OPERATIONS
      : []
  const merged = [...REQUIRED_HUMAN_ONLY_OPERATIONS]
  for (const op of fromEngine) {
    if (!merged.includes(op)) merged.push(op)
  }
  return merged
}

export const SECURITY_USAGE = `MultiDive Security engine

Usage:
  ocm security operations [--json]
  ocm security call <operation> [--input <json|@file|@->] [--data <dir>] [--principal <id>] [--json]
  ocm security --help

Options:
  --input <json|@file|@->  JSON payload, @file path relative to cwd, or @- for stdin (default: {})
  --data <dir>             Data directory (default: MULTIDIVE_DATA_DIR || OCM_SECURITY_DATA_DIR || <cwd>/multidive-data/security)
  --principal <id>         Human principal id (default: USER || USERNAME || operator)
  --json                   Emit JSON (operations list is readable unless --json)

Operations:
  security.createProject, security.listProjects, security.createAudit, security.startAudit,
  security.pauseAudit, security.resumeAudit, security.getStatus, security.getAudit,
  security.listAudits, security.getFindings, security.getEvidence, security.getReport,
  security.checkScope, security.checkAction, security.registerAsset, security.listAssets,
  security.setGoals, security.addIntent, security.claimIntent, security.completeIntent,
  security.proveGoal, security.recordFact, security.recordHint, security.recordTraffic,
  security.listTraffic, security.getTraffic, security.listApprovals, security.addEvidence,
  security.addFinding, security.validateFinding, security.retestFinding, security.consumeBudget,
  security.getPlannerSnapshot, security.finalizeAudit, security.listOperations,
  security.requestApproval, security.approveAction, security.updateConfig
  Run \`ocm security operations --json\` for the authoritative list.

Human-only operations:
  security.createProject, security.createAudit, security.startAudit, security.resumeAudit,
  security.approveAction, security.updateConfig
  These require an interactive terminal: stdin must be a TTY and you must type
  "APPROVE <operation>" at the prompt (60s timeout; EOF/SIGINT/mismatch refuse the call).
  No flag or environment variable bypasses the prompt. Agents and the OpenCode plugin
  never allow human-only operations; non-TTY/pipe/agent invocations are refused.
  --principal only sets the displayed human principal id after the TTY confirmation.

  This TTY gate reduces accidental agent paths; it is not an OS sandbox. Any process
  running as the same OS user can still invoke node or import security-engine directly.
  Use a separate OS user, restrictive filesystem permissions or a remote approval UI
  when a stronger trust boundary is required.

Authorized/owned targets only. Agents use \`ocm_security_call\` and are refused for all
human-only operations.`

function writeLine(stream, text = "") {
  if (stream && typeof stream.write === "function") {
    stream.write(`${text}\n`)
    return
  }
  if (typeof stream === "function") stream(`${text}\n`)
}

function writeText(stream, text) {
  if (stream && typeof stream.write === "function") {
    stream.write(text)
    return
  }
  if (typeof stream === "function") stream(text)
}

function parseArgs(args) {
  const positionals = []
  const opts = {}
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === "--help" || arg === "-h") {
      opts.help = true
      continue
    }
    if (arg === "--json") {
      opts.json = true
      continue
    }
    if (arg === "--") {
      positionals.push(...args.slice(i + 1))
      break
    }
    if (arg.startsWith("--")) {
      let key = arg.slice(2)
      let value
      const eq = key.indexOf("=")
      if (eq !== -1) {
        value = key.slice(eq + 1)
        key = key.slice(0, eq)
      }
      if (key !== "input" && key !== "data" && key !== "principal") {
        throw new Error(`Unknown option --${key}`)
      }
      if (value === undefined) {
        i++
        if (i >= args.length) throw new Error(`Missing value for --${key}`)
        value = args[i]
      }
      opts[key] = value
      continue
    }
    positionals.push(arg)
  }
  return { positionals, opts }
}

async function readStream(stream) {
  if (!stream || typeof stream.on !== "function") return ""
  const chunks = []
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
  }
  return Buffer.concat(chunks).toString("utf8")
}

/**
 * Read exactly one line from an interactive stdin stream.
 * Rejects on EOF before a complete line, stream error, SIGINT or timeout.
 */
function readInteractiveLine(stdin, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buffer = ""
    let settled = false
    let timer = null

    const cleanup = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (typeof stdin.removeListener === "function") {
        stdin.removeListener("data", onData)
        stdin.removeListener("end", onEnd)
        stdin.removeListener("close", onEnd)
        stdin.removeListener("error", onError)
      }
      if (typeof process.removeListener === "function") {
        process.removeListener("SIGINT", onSigint)
      }
    }

    const finish = (fn, value) => {
      if (settled) return
      settled = true
      cleanup()
      fn(value)
    }

    const onData = (chunk) => {
      buffer += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk)
      const match = /[\r\n]/.exec(buffer)
      if (match) {
        finish(resolve, buffer.slice(0, match.index))
      }
    }
    const onEnd = () => {
      finish(reject, new Error("stdin closed (EOF) before human confirmation was provided"))
    }
    const onError = (error) => {
      finish(reject, error instanceof Error ? error : new Error(String(error)))
    }
    const onSigint = () => {
      finish(reject, new Error("human confirmation interrupted (SIGINT)"))
    }

    timer = setTimeout(() => {
      finish(
        reject,
        new Error(`human confirmation timed out after ${Math.round(timeoutMs / 1000)}s`),
      )
    }, timeoutMs)
    if (typeof timer.unref === "function") timer.unref()

    if (typeof stdin.on === "function") {
      stdin.on("data", onData)
      stdin.on("end", onEnd)
      stdin.on("close", onEnd)
      stdin.on("error", onError)
    } else {
      finish(reject, new Error("stdin is not readable"))
      return
    }
    if (typeof process.once === "function") process.once("SIGINT", onSigint)
    if (typeof stdin.resume === "function") stdin.resume()
  })
}

async function confirmHumanOnlyOperation({ operation, stdin, stderr, timeoutMs }) {
  if (!stdin || stdin.isTTY !== true) {
    throw new Error(
      `Refused: ${operation} is human-only and requires an interactive terminal (stdin.isTTY). ` +
        "Agents and non-TTY/pipe invocations cannot run human-only operations.",
    )
  }
  const prompt = `Human-only operation ${operation}. Type "APPROVE ${operation}" to confirm: `
  writeText(stderr, prompt)
  const line = await readInteractiveLine(stdin, timeoutMs)
  const answer = line.trim()
  const expected = `APPROVE ${operation}`
  if (answer !== expected) {
    throw new Error(
      `Refused: confirmation mismatch for human-only operation ${operation}; expected "${expected}".`,
    )
  }
}

async function resolveInput(raw, { cwd, stdin }) {
  if (raw === undefined || raw === null || raw === "") return {}
  let text = String(raw)
  if (text.startsWith("@")) {
    const ref = text.slice(1)
    if (!ref) throw new Error("Invalid --input @: missing file path")
    if (ref === "-") {
      text = await readStream(stdin)
    } else {
      const file = path.resolve(cwd, ref)
      text = fs.readFileSync(file, "utf8")
    }
  }
  if (!text.trim()) return {}
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new Error(`Invalid JSON in --input: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function resolveDataDir(cwd, opts, env) {
  const configured = opts.data || env.MULTIDIVE_DATA_DIR || env.OCM_SECURITY_DATA_DIR
  if (configured && String(configured).trim()) {
    return path.resolve(cwd, String(configured).trim())
  }
  return path.join(cwd, "multidive-data", "security")
}

function formatOperations(operations, allowed, humanOnly) {
  const allowedSet = new Set(allowed)
  const humanOnlySet = new Set(humanOnly)
  const lines = ["MultiDive Security operations:"]
  for (const op of operations) {
    let scope
    if (humanOnlySet.has(op)) scope = "human-only"
    else if (allowedSet.has(op)) scope = "agent + human"
    else scope = "human-only"
    lines.push(`- ${op} [${scope}]`)
  }
  lines.push("", "Agent-allowed operations:")
  if (allowed.length === 0) lines.push("- (none)")
  else for (const op of allowed) lines.push(`- ${op}`)
  lines.push(
    "",
    "Human-only operations (require interactive TTY confirmation; agents/non-TTY refused):",
  )
  if (humanOnly.length === 0) lines.push("- (none)")
  else for (const op of humanOnly) lines.push(`- ${op}`)
  return lines.join("\n")
}

/**
 * Run the `ocm security` CLI.
 *
 * @param {string[]} args arguments after the `security` command
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, stdout?: NodeJS.WritableStream, stderr?: NodeJS.WritableStream, stdin?: NodeJS.ReadableStream, confirmTimeoutMs?: number }} [options]
 * @returns {Promise<number>} process exit code
 */
export async function runSecurityCli(args = [], options = {}) {
  const cwd = options.cwd || process.cwd()
  const env = options.env || process.env
  const stdout = options.stdout || process.stdout
  const stderr = options.stderr || process.stderr
  const stdin = options.stdin || process.stdin

  let parsed
  try {
    parsed = parseArgs(Array.isArray(args) ? args : [])
  } catch (error) {
    writeLine(stderr, `Security CLI error: ${error instanceof Error ? error.message : String(error)}`)
    writeLine(stderr, SECURITY_USAGE)
    return 1
  }
  const { positionals, opts } = parsed

  if (opts.help || positionals[0] === "help") {
    writeLine(stdout, SECURITY_USAGE)
    return 0
  }

  const command = positionals[0]
  if (!command) {
    writeLine(stderr, SECURITY_USAGE)
    return 1
  }

  try {
    if (command === "operations" || command === "ops" || command === "list") {
      const api = requireEngine()
      const { OPERATIONS, AGENT_ALLOWED_OPERATIONS } = api
      const operations = Array.isArray(OPERATIONS) ? OPERATIONS : []
      const humanOnly = humanOnlyOperations(api)
      const humanOnlySet = new Set(humanOnly)
      const allowed = (Array.isArray(AGENT_ALLOWED_OPERATIONS) ? AGENT_ALLOWED_OPERATIONS : []).filter(
        (op) => !humanOnlySet.has(op),
      )
      if (opts.json) {
        writeLine(
          stdout,
          JSON.stringify({ operations, allowedForAgents: allowed, humanOnly }, null, 2),
        )
      } else {
        writeLine(stdout, formatOperations(operations, allowed, humanOnly))
      }
      return 0
    }

    if (command === "call" || command === "invoke") {
      const operation = positionals[1]
      if (!operation) {
        writeLine(stderr, "Missing operation. Example: ocm security call security.listOperations")
        return 1
      }
      const input = await resolveInput(opts.input, { cwd, stdin })
      const dataDir = resolveDataDir(cwd, opts, env)
      const principal =
        (opts.principal && String(opts.principal).trim()) ||
        env.USER ||
        env.USERNAME ||
        "operator"
      const api = requireEngine()
      const humanOnly = new Set(humanOnlyOperations(api))
      if (humanOnly.has(operation)) {
        const timeoutMs =
          Number.isFinite(options.confirmTimeoutMs) && options.confirmTimeoutMs > 0
            ? options.confirmTimeoutMs
            : CONFIRM_TIMEOUT_MS
        await confirmHumanOnlyOperation({ operation, stdin, stderr, timeoutMs })
      }
      const { createSecurityEngine, dispatchOperation } = api
      const engine = createSecurityEngine({ dataDir })
      const result = await dispatchOperation(engine, operation, input, {
        principal: { type: "human", id: principal },
      })
      writeLine(stdout, JSON.stringify(result === undefined ? null : result, null, 2))
      return 0
    }

    writeLine(stderr, `Unknown security command "${command}".`)
    writeLine(stderr, SECURITY_USAGE)
    return 1
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    writeLine(stderr, `Security engine error: ${message}`)
    return 1
  }
}
