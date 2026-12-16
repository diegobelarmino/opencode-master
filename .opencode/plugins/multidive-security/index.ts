/**
 * MultiDive Security plugin — agent-facing bridge to the local MultiDive
 * Security engine (`security-engine/index.mjs`).
 *
 * Storage layout:
 * - Engine state is stored under `dataDir` (JSON files managed by the engine):
 *   default `<project>/multidive-data/security`, overridable with
 *   `MULTIDIVE_DATA_DIR` or `OCM_SECURITY_DATA_DIR`.
 *
 * Trusted engine resolution order:
 * 1. `OCM_SECURITY_ENGINE` when explicitly set by the user (file or directory
 *    containing `index.mjs`).
 * 2. Plugin-relative installed engine:
 *    `path.resolve(PLUGIN_DIR, "../../security-engine/index.mjs")`
 *    (project install: `<project>/.opencode/security-engine/index.mjs`;
 *    global install: `~/.config/opencode/security-engine/index.mjs`).
 *
 * Project-root fallbacks such as `<project>/security-engine/index.mjs` or
 * `<project>/.opencode/security-engine/index.mjs` are intentionally NOT used.
 * In a repository development checkout (where `.opencode/security-engine` is
 * not installed next to the plugin), set `OCM_SECURITY_ENGINE` or run
 * `ocm install` for the project/global target.
 *
 * Human-only rule:
 * - `security.createProject`, `security.createAudit`, `security.startAudit`,
 *   `security.resumeAudit`, `security.approveAction` and
 *   `security.updateConfig` are human-only. They are never in
 *   `AGENT_ALLOWED_OPERATIONS`, this plugin refuses them early for agents,
 *   and no approval/administration tool is registered. Humans use the
 *   interactive TTY CLI (`ocm security call ...`) or the MultiDive UI.
 * - The engine independently enforces the principal role allowlist; the plugin
 *   allowlist is defense in depth, not the only gate.
 *
 * Tool:
 * - `ocm_security_call`  dispatch local MultiDive Security engine operations
 *   for authorized/owned targets only. Omit `operation` to list operations,
 *   the agent-allowed subset and the human-only list.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Plugin } from "@opencode/plugin"

type SecurityEngine = unknown

interface SecurityEngineModule {
  createSecurityEngine: (options: { dataDir: string }) => SecurityEngine
  dispatchOperation: (
    engine: SecurityEngine,
    operation: string,
    input: unknown,
    context: unknown,
  ) => unknown | Promise<unknown>
  OPERATIONS: string[]
  AGENT_ALLOWED_OPERATIONS: string[]
  HUMAN_ONLY_OPERATIONS: string[]
}

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))

const REQUIRED_HUMAN_ONLY_OPERATIONS = [
  "security.createProject",
  "security.createAudit",
  "security.startAudit",
  "security.resumeAudit",
  "security.approveAction",
  "security.updateConfig",
]

function resolveDataDir(projectDir: string, env: NodeJS.ProcessEnv): string {
  const configured = env.MULTIDIVE_DATA_DIR || env.OCM_SECURITY_DATA_DIR
  if (configured && configured.trim()) {
    const raw = configured.trim()
    return path.isAbsolute(raw) ? raw : path.resolve(projectDir, raw)
  }
  return path.join(projectDir, "multidive-data", "security")
}

export function engineCandidates(projectDir: string, env: NodeJS.ProcessEnv): string[] {
  const candidates: string[] = []
  const add = (candidate: string) => {
    if (!candidates.includes(candidate)) candidates.push(candidate)
  }
  const fromEnv = env.OCM_SECURITY_ENGINE
  if (fromEnv && fromEnv.trim()) {
    const raw = fromEnv.trim()
    const resolved = path.isAbsolute(raw) ? raw : path.resolve(projectDir, raw)
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        add(path.join(resolved, "index.mjs"))
      }
    } catch {
      // Ignore unreadable env path; import loop reports the error.
    }
    add(resolved)
  }
  add(path.resolve(PLUGIN_DIR, "../../security-engine/index.mjs"))
  return candidates
}

function humanOnlyOperations(imported: Partial<SecurityEngineModule>): string[] {
  const fromEngine =
    Array.isArray(imported.HUMAN_ONLY_OPERATIONS) &&
    imported.HUMAN_ONLY_OPERATIONS.every((op) => typeof op === "string")
      ? imported.HUMAN_ONLY_OPERATIONS
      : []
  const merged = [...REQUIRED_HUMAN_ONLY_OPERATIONS]
  for (const op of fromEngine) {
    if (!merged.includes(op)) merged.push(op)
  }
  return merged
}

export async function loadEngineModule(
  projectDir: string,
  env: NodeJS.ProcessEnv,
): Promise<SecurityEngineModule> {
  const candidates = engineCandidates(projectDir, env)
  const errors: string[] = []
  for (const candidate of candidates) {
    let isFile = false
    try {
      isFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile()
    } catch {
      isFile = false
    }
    if (!isFile) {
      errors.push(`${candidate}: not found`)
      continue
    }
    try {
      const imported = (await import(pathToFileURL(candidate).href)) as Partial<SecurityEngineModule>
      if (typeof imported.createSecurityEngine !== "function") {
        errors.push(`${candidate}: missing createSecurityEngine()`)
        continue
      }
      if (typeof imported.dispatchOperation !== "function") {
        errors.push(`${candidate}: missing dispatchOperation()`)
        continue
      }
      const humanOnly = humanOnlyOperations(imported)
      const agentAllowed = Array.isArray(imported.AGENT_ALLOWED_OPERATIONS)
        ? imported.AGENT_ALLOWED_OPERATIONS.filter((op) => !humanOnly.includes(op))
        : []
      return {
        createSecurityEngine: imported.createSecurityEngine,
        dispatchOperation: imported.dispatchOperation,
        OPERATIONS: Array.isArray(imported.OPERATIONS) ? imported.OPERATIONS : [],
        AGENT_ALLOWED_OPERATIONS: agentAllowed,
        HUMAN_ONLY_OPERATIONS: humanOnly,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push(`${candidate}: ${message}`)
    }
  }
  throw new Error(
    `engine module not found or failed to load (trusted paths only; tried: ${errors.join("; ")})`,
  )
}

const TOOL_DESCRIPTION =
  "Local MultiDive Security engine operations for authorized/owned targets only: " +
  "projects and audits, two graphs, planner/workers, traffic/evidence/findings/retests/reports, " +
  "and scope/approval/budget enforcement. " +
  "Human-only operations (security.createProject, security.createAudit, security.startAudit, " +
  "security.resumeAudit, security.approveAction, security.updateConfig) are always refused to agents; " +
  "a human must run them through the interactive TTY CLI (`ocm security call ...`) or the MultiDive UI. " +
  "Omit `operation` (or call `security.listOperations`) to list operations, the human-only list and the agent-allowed subset."

const TOOL_INPUT = {
  type: "object",
  properties: {
    operation: {
      type: "string",
      description:
        "Security engine operation name (e.g. security.getStatus, security.checkScope). Omit to list operations.",
    },
    input: {
      type: "object",
      description: "Operation-specific input payload. Optional; defaults to {}.",
    },
  },
  additionalProperties: false,
} as const

export default Plugin.define({
  id: "multidive.security",
  async setup(ctx) {
    const projectDir = ctx.location.directory
    const env = process.env
    const dataDir = resolveDataDir(projectDir, env)

    let engineModule: SecurityEngineModule | undefined
    let engine: SecurityEngine | undefined
    let loadError: string | undefined

    try {
      engineModule = await loadEngineModule(projectDir, env)
      engine = engineModule.createSecurityEngine({ dataDir })
    } catch (error) {
      loadError = error instanceof Error ? error.message : String(error)
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "ocm_security_call",
        description: loadError
          ? `${TOOL_DESCRIPTION} Engine unavailable: ${loadError}.`
          : TOOL_DESCRIPTION,
        input: TOOL_INPUT,
        async execute(input, context) {
          try {
            if (!engineModule || !engine) {
              return {
                content:
                  `MultiDive Security engine is not installed: ${loadError || "engine module not found"}. ` +
                  "Install OCM (which ships security-engine/) or set OCM_SECURITY_ENGINE to security-engine/index.mjs. " +
                  "No operation was executed.",
              }
            }

            const args =
              (input as { operation?: string; input?: Record<string, unknown> } | undefined) || {}
            const operation = typeof args.operation === "string" ? args.operation.trim() : ""

            if (!operation) {
              return {
                content: JSON.stringify(
                  {
                    operations: engineModule.OPERATIONS,
                    allowedForAgents: engineModule.AGENT_ALLOWED_OPERATIONS,
                    humanOnly: engineModule.HUMAN_ONLY_OPERATIONS,
                    dataDir,
                  },
                  null,
                  2,
                ),
              }
            }

            if (engineModule.HUMAN_ONLY_OPERATIONS.includes(operation)) {
              return {
                content:
                  `Refused: ${operation} is human-only and cannot be called by agents. ` +
                  "A human must run it in an interactive terminal with a TTY confirmation " +
                  `(\`ocm security call ${operation} ...\`) or through the MultiDive UI. No operation was executed.`,
              }
            }

            if (!engineModule.AGENT_ALLOWED_OPERATIONS.includes(operation)) {
              return {
                content:
                  `Refused: operation "${operation}" is not in AGENT_ALLOWED_OPERATIONS. ` +
                  "Omit `operation` (or call security.listOperations) to list operations allowed for agents.",
              }
            }

            const payload =
              args.input && typeof args.input === "object" && !Array.isArray(args.input)
                ? args.input
                : {}
            const result = await engineModule.dispatchOperation(engine, operation, payload, {
              principal: {
                type: "agent",
                agent: context.agent,
                sessionID: context.sessionID,
              },
            })
            return { content: JSON.stringify(result === undefined ? null : result, null, 2) }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            return { content: `Security engine error: ${message}` }
          }
        },
      })
    })
  },
})
