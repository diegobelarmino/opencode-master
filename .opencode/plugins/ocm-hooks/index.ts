/**
 * OCM hooks plugin — ECC-inspired pre/post tool guardrails for OpenCode 2.
 *
 * Profiles (OCM_HOOK_PROFILE or plugin option `profile`):
 * - minimal: catastrophic shell guard, git force-push/reset/clean guard,
 *   .env/.git write protection, project Hookify rules.
 * - standard (default): minimal + hardcoded-secret guards, doc-file warning,
 *   compact suggestion, debug-code warning.
 * - strict: standard + recursive-delete/privilege guards, config-file
 *   protection and read-before-edit gateguard.
 *
 * Disable individual hooks with OCM_DISABLED_HOOKS (comma-separated hook IDs,
 * see HOOK_CATALOG in lib.ts), e.g.:
 *   OCM_DISABLED_HOOKS=pre:shell:secret-command-guard,pre:git:force-guard
 */
import path from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  checkEditInput,
  checkHookifyCall,
  checkReadBeforeEdit,
  checkShellCommand,
  collectEditWarnings,
  collectPostEditWarnings,
  extractCommand,
  extractPaths,
  formatBlockMessage,
  isEditTool,
  isHookActive,
  isShellTool,
  loadHookifyRules,
} from "./lib.ts"

export default Plugin.define({
  id: "ocm.hooks",
  async setup(ctx) {
    const root = ctx.location.directory
    const profile = ctx.options?.profile ?? process.env.OCM_HOOK_PROFILE
    const disabled = ctx.options?.disabled ?? process.env.OCM_DISABLED_HOOKS

    const pending = new Map<string, string[]>()
    const readPaths = new Map<string, Set<string>>()
    const editCounts = new Map<string, number>()

    const addNotes = (sessionID: string, notes: string[]) => {
      if (notes.length === 0) return
      const current = pending.get(sessionID) || []
      pending.set(sessionID, [...current, ...notes])
    }

    const getReadSet = (sessionID: string): Set<string> => {
      let set = readPaths.get(sessionID)
      if (!set) {
        set = new Set<string>()
        readPaths.set(sessionID, set)
      }
      return set
    }

    await ctx.tool.hook("execute.before", (event) => {
      const ev = event as unknown as { tool?: string; input?: unknown; sessionID?: string }
      const tool = String(ev.tool || "")
      const input = ev.input
      const sessionID = String(ev.sessionID || "")

      // 1. Built-in profile guards (throws to block).
      let decision = null as ReturnType<typeof checkShellCommand> | ReturnType<typeof checkEditInput>
      if (isShellTool(tool)) {
        const command = extractCommand(input)
        if (command) decision = checkShellCommand(command, profile, disabled)
      } else if (isEditTool(tool)) {
        decision = checkEditInput(tool, input, profile, disabled)
      }
      if (decision) throw new Error(formatBlockMessage(decision))

      // 2. Strict gateguard: existing files must be read before editing.
      const readDecision = checkReadBeforeEdit(tool, input, getReadSet(sessionID), root, profile, disabled)
      if (readDecision) throw new Error(formatBlockMessage(readDecision))

      // 3. Project-local Hookify rules (loaded live from the project directory).
      const rules = loadHookifyRules(root)
      const hookify = checkHookifyCall(tool, input, rules, profile, disabled)
      if (hookify.decision) throw new Error(formatBlockMessage(hookify.decision))
      addNotes(sessionID, hookify.warnings)

      // 4. Advisory hooks collected for the next model context.
      addNotes(sessionID, collectEditWarnings(tool, input, profile, disabled))
      if (isEditTool(tool) && isHookActive("pre:edit:suggest-compact", profile, disabled)) {
        const next = (editCounts.get(sessionID) || 0) + 1
        editCounts.set(sessionID, next)
        if (next > 0 && next % 40 === 0) {
          addNotes(sessionID, [
            `suggest-compact: ${next} edit operations this session — consider checkpointing or compacting context (/compact or /save-session).`,
          ])
        }
      }
    })

    await ctx.tool.hook("execute.after", (event) => {
      const ev = event as unknown as { tool?: string; input?: unknown; sessionID?: string }
      const tool = String(ev.tool || "")
      const input = ev.input
      const sessionID = String(ev.sessionID || "")
      const name = tool.toLowerCase()
      if (name === "read") {
        for (const rawPath of extractPaths(input)) {
          getReadSet(sessionID).add(path.resolve(root, rawPath))
        }
        return
      }
      addNotes(sessionID, collectPostEditWarnings(tool, input, profile, disabled))
    })

    await ctx.session.hook("context", (event) => {
      const ev = event as unknown as { sessionID?: string; system?: Array<{ type: "text"; text: string }> }
      const sessionID = String(ev.sessionID || "")
      const notes = pending.get(sessionID)
      if (!notes || notes.length === 0 || !Array.isArray(ev.system)) return
      const unique = [...new Set(notes)].slice(0, 12)
      ev.system.push({
        type: "text",
        text: `OCM hook notes (${profile || "standard"} profile):\n- ${unique.join("\n- ")}`,
      })
      pending.delete(sessionID)
    })
  },
})
