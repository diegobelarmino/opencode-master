/**
 * OCM — OpenCode Master plugin for OpenCode 2.x
 *
 * Provides:
 * - `ocm_git_summary`: compact git context for orchestrators and reviewers.
 * - Optional compact OCM guidance injected into every model request context
 *   (enabled by default; disable with plugin option `injectGuidance: false`).
 */
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Plugin } from "@opencode/plugin"

const run = promisify(execFile)

const GUIDANCE = [
  "OCM rules: verify paths/symbols before acting; never invent command results;",
  "report only checks you actually ran; read-only agents must not modify files;",
  "delegate code changes to a writing specialist and review from fresh context;",
  "never print secrets or .env values; reply in the user's language.",
].join(" ")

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
    })

    if (ctx.options?.injectGuidance !== false) {
      await ctx.session.hook("context", (event) => {
        event.system.push({ type: "text", text: GUIDANCE })
      })
    }
  },
})
