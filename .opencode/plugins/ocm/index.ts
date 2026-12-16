/**
 * OCM — OpenCode Master plugin for OpenCode 2.x
 *
 * Provides:
 * - `ocm_git_summary`: compact git context for orchestrators and reviewers.
 * - `ocm_command`: list available OpenCode slash commands or queue one on the
 *   current session programmatically (so agents can invoke `/` commands
 *   themselves without the user typing them).
 * - Optional compact OCM guidance injected into every model request context
 *   (enabled by default; disable with plugin option `injectGuidance: false`).
 */
import { execFile } from "node:child_process"
import { readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { Plugin } from "@opencode/plugin"
import {
  deniesEditFromFrontmatter,
  evaluateCommandRequest,
  fetchLatestOcmVersion,
  formatOcmUpdateNotice,
  installedOcmVersion,
  isOcmUpdateCacheFresh,
  ocmUpdateCheckSettings,
  parseCommandAgent,
  readOcmUpdateCache,
  writeOcmUpdateCache,
} from "./lib.ts"

const run = promisify(execFile)

const GUIDANCE = [
  "OCM rules: verify paths/symbols before acting; never invent command results;",
  "report only checks you actually ran; read-only agents must not modify files;",
  "delegate code changes to a writing specialist and review from fresh context;",
  "never print secrets or .env values; reply in the user's language.",
  "The `ocm_command` tool only lists/queues registered OpenCode `/` slash commands and never runs shell:",
  "orchestrator/primary can list and invoke any registered slash command;",
  "read-only subagents are limited to commands targeting their own agent.",
  "Shell commands require approval via the shell tool.",
].join(" ")

function readTextFile(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return undefined
  }
}

function readAgentFile(projectDir: string, agentId: string): string | undefined {
  if (typeof agentId !== "string" || typeof projectDir !== "string") return undefined
  const id = agentId.trim()
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) return undefined
  const local = readTextFile(path.join(projectDir, ".opencode", "agents", `${id}.md`))
  if (local !== undefined) return local
  return readTextFile(path.join(os.homedir(), ".config", "opencode", "agents", `${id}.md`))
}

function resolveCallerReadOnly(projectDir: string, agentId: string): boolean {
  if (typeof agentId !== "string") return true
  const id = agentId.trim()
  if (id.toLowerCase() === "orchestrator") return false
  const content = readAgentFile(projectDir, id)
  if (content === undefined) return true
  return deniesEditFromFrontmatter(content)
}

function readCommandAgent(projectDir: string, commandName: string): string | undefined {
  if (typeof commandName !== "string" || typeof projectDir !== "string") return undefined
  const id = commandName.trim().replace(/^\/+/, "").toLowerCase()
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) return undefined
  const local = readTextFile(path.join(projectDir, ".opencode", "commands", `${id}.md`))
  const content =
    local !== undefined
      ? local
      : readTextFile(path.join(os.homedir(), ".config", "opencode", "commands", `${id}.md`))
  return content === undefined ? undefined : parseCommandAgent(content)
}

async function git(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, {
      cwd,
      timeout: 10_000,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
    })
    return stdout.trimEnd()
  } catch {
    return ""
  }
}

async function gitSummary(cwd: string, maxLines: number): Promise<string> {
  const inside = await git(cwd, ["rev-parse", "--is-inside-work-tree"])
  if (inside !== "true") {
    return "Not a git repository (or git is not available)."
  }

  const [branch, status, unstaged, staged, recent] = await Promise.all([
    git(cwd, ["branch", "--show-current"]),
    git(cwd, ["status", "--short"]),
    git(cwd, ["diff", "--stat"]),
    git(cwd, ["diff", "--staged", "--stat"]),
    git(cwd, ["log", "--oneline", "-5"]),
  ])

  const sections = [
    `Branch: ${branch || "(detached or unborn)"}`,
    `\n## Working tree\n${status || "(clean)"}`,
    `\n## Unstaged diff\n${unstaged || "(none)"}`,
    `\n## Staged diff\n${staged || "(none)"}`,
    `\n## Recent commits\n${recent || "(none)"}`,
  ]
  const lines = sections.join("\n").split(/\r?\n/)
  if (lines.length > maxLines) {
    return [...lines.slice(0, maxLines), `... truncated (${lines.length - maxLines} more lines)`].join("\n")
  }
  return lines.join("\n")
}

export default Plugin.define({
  id: "ocm.opencode-master",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "ocm_git_summary",
        description:
          "Return a compact git summary for the current repository: branch, status, unstaged and staged diff stats, and recent commits.",
        input: {
          type: "object",
          properties: {
            maxLines: {
              type: "integer",
              description: "Maximum number of output lines (default 120).",
              minimum: 20,
              maximum: 1000,
            },
          },
          additionalProperties: false,
        },
        async execute(input) {
          const raw = (input as { maxLines?: number } | undefined)?.maxLines
          const maxLines = typeof raw === "number" && Number.isFinite(raw) ? Math.min(1000, Math.max(20, Math.trunc(raw))) : 120
          const text = await gitSummary(ctx.location.directory, maxLines)
          return { content: text }
        },
      })

      editor.add({
        name: "ocm_command",
        description:
          "List or invoke registered OpenCode slash commands programmatically. " +
          "Omit `command` to list available commands. Pass `command` (with or without the leading `/`) and optional `arguments` (`$ARGUMENTS` text) to queue it on this session through the OpenCode command API. " +
          "The orchestrator/primary agent can list and invoke any registered slash command; read-only subagents are limited to commands targeting their own agent. " +
          "It only queues registered slash commands and never runs shell; shell commands require approval via the shell tool.",
        input: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "Slash command name to invoke, with or without leading `/` (omit to list all available commands).",
            },
            arguments: {
              type: "string",
              description: "Optional `$ARGUMENTS` text passed to the command.",
            },
          },
          additionalProperties: false,
        },
        async execute(input, context) {
          const args = (input as { command?: string; arguments?: string } | undefined) || {}
          try {
            const listed = await ctx.command.list()
            const rows = (listed.data || []).map((command) => ({ name: command.name, description: command.description }))
            const projectDir = ctx.location.directory
            const callerAgent = typeof context.agent === "string" ? context.agent : ""
            const callerReadOnly = resolveCallerReadOnly(projectDir, callerAgent)
            const result = evaluateCommandRequest({
              requested: args.command,
              arguments: args.arguments,
              commands: rows,
              callerAgent,
              callerReadOnly,
              commandAgentFor: (name) => readCommandAgent(projectDir, name),
            })
            if (result.kind === "invoke") {
              await ctx.session.command({
                sessionID: context.sessionID,
                name: result.name,
                text: result.text,
                delivery: "queue",
              })
            }
            return { content: result.content }
          } catch (error) {
            return { content: `Slash command failed: ${(error as Error).message}` }
          }
        },
      })
    })

    const injectGuidance = ctx.options?.injectGuidance !== false
    const updateCheckEnabled = ctx.options?.updateCheck !== false
    const updateSettings = ocmUpdateCheckSettings()
    const installedVersion =
      updateCheckEnabled && updateSettings.enabled ? installedOcmVersion(ctx.location.directory) : null
    let updateNote: string | null = null
    if (installedVersion) {
      const cached = readOcmUpdateCache(updateSettings.cacheFile)
      if (isOcmUpdateCacheFresh(cached, Date.now(), updateSettings.ttlMs)) {
        updateNote = formatOcmUpdateNotice(installedVersion, cached?.latest)
      } else {
        void fetchLatestOcmVersion(undefined, updateSettings.registryUrl, updateSettings.timeoutMs)
          .then((latest) => {
            if (!latest) return
            writeOcmUpdateCache(updateSettings.cacheFile, latest)
            updateNote = formatOcmUpdateNotice(installedVersion, latest)
          })
          .catch(() => {})
      }
    }
    if (injectGuidance || updateCheckEnabled) {
      await ctx.session.hook("context", (event) => {
        if (injectGuidance) event.system.push({ type: "text", text: GUIDANCE })
        if (updateNote) event.system.push({ type: "text", text: updateNote })
      })
    }
  },
})
