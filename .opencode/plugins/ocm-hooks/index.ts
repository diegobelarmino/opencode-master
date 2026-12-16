/**
 * OCM hooks plugin — OCM-inspired pre/post tool guardrails for OpenCode 2.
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
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  checkEditInput,
  checkHookifyCall,
  checkHookifyPrompt,
  checkHookifyStop,
  checkReadBeforeEdit,
  checkShellCommand,
  collectEditWarnings,
  collectPostEditWarnings,
  evaluateContextMonitor,
  extractCommand,
  extractPaths,
  extractPromptText,
  filterTypecheckErrors,
  findLatestSessionCheckpoint,
  formatBlockMessage,
  formatObservationLine,
  isEditTool,
  isHookActive,
  isShellTool,
  loadHookifyRules,
  renderAutoSessionCheckpoint,
  resolveFormatterInvocation,
  resolveTypecheckInvocation,
  summarizeObservation,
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
    const startupChecked = new Set<string>()
    const contextWarned = new Map<string, number | null>()
    const stats = new Map<
      string,
      { tools: number; filesEdited: Set<string>; reads: Set<string>; commands: string[] }
    >()
    const envInt = (name: string, fallback: number) => {
      const parsed = Number.parseInt(process.env[name] || "", 10)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
    }
    const getStats = (sessionID: string) => {
      let entry = stats.get(sessionID)
      if (!entry) {
        entry = { tools: 0, filesEdited: new Set<string>(), reads: new Set<string>(), commands: [] }
        stats.set(sessionID, entry)
      }
      return entry
    }
    const appendJsonl = (file: string, line: string, maxBytes = 2_000_000) => {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        if (fs.existsSync(file) && fs.statSync(file).size > maxBytes) {
          fs.renameSync(file, `${file}.old`)
        }
        fs.appendFileSync(file, `${line}\n`, "utf8")
      } catch {
        // hooks must fail open
      }
    }
    const logGovernance = (sessionID: string, tool: string, decision: { hookId: string; reason: string }) => {
      if (process.env.OCM_GOVERNANCE_CAPTURE !== "1") return
      if (!isHookActive("governance:capture", profile, disabled)) return
      appendJsonl(
        path.join(root, ".ocm", "governance.jsonl"),
        JSON.stringify({
          ts: new Date().toISOString(),
          hookId: decision.hookId,
          reason: String(decision.reason || "").slice(0, 300),
          tool: String(tool || "").slice(0, 60),
          session: String(sessionID || "").slice(0, 80),
        }),
      )
    }
    const writeAutoCheckpoint = (sessionID: string, reason: string) => {
      try {
        if (!isHookActive("session:session-end-checkpoint", profile, disabled)) return
        if (!sessionID) return
        const st = getStats(sessionID)
        if (st.tools === 0) return
        const rendered = renderAutoSessionCheckpoint({
          sessionID,
          reason,
          stats: {
            toolCount: st.tools,
            filesEdited: [...st.filesEdited],
            reads: [...st.reads],
            commands: st.commands,
          },
        })
        const sessionsDir = path.join(root, ".ocm", "sessions")
        fs.mkdirSync(sessionsDir, { recursive: true })
        fs.writeFileSync(path.join(sessionsDir, rendered.fileName), rendered.content, "utf8")
      } catch {
        // hooks must fail open
      }
    }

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
      if (decision) {
        logGovernance(sessionID, tool, decision)
        throw new Error(formatBlockMessage(decision))
      }

      // 2. Strict gateguard: existing files must be read before editing.
      const readDecision = checkReadBeforeEdit(tool, input, getReadSet(sessionID), root, profile, disabled)
      if (readDecision) {
        logGovernance(sessionID, tool, readDecision)
        throw new Error(formatBlockMessage(readDecision))
      }

      // 3. Project-local Hookify rules (loaded live from the project directory).
      const rules = loadHookifyRules(root)
      const hookify = checkHookifyCall(tool, input, rules, profile, disabled)
      if (hookify.decision) {
        logGovernance(sessionID, tool, hookify.decision)
        throw new Error(formatBlockMessage(hookify.decision))
      }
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
      const st = getStats(sessionID)
      st.tools++

      if (isHookActive("post:tool:observation-capture", profile, disabled)) {
        appendJsonl(
          path.join(root, ".ocm", "observations.jsonl"),
          formatObservationLine({
            sessionID,
            tool,
            summary: summarizeObservation(tool, input),
          }),
        )
      }

      if (name === "read") {
        for (const rawPath of extractPaths(input)) {
          getReadSet(sessionID).add(path.resolve(root, rawPath))
          st.reads.add(rawPath)
        }
        return
      }
      if (isShellTool(tool)) {
        const command = summarizeObservation(tool, input)
        if (command) {
          st.commands.push(command)
          if (st.commands.length > 30) st.commands.shift()
        }
      }
      if (isEditTool(tool)) {
        for (const rawPath of extractPaths(input)) st.filesEdited.add(rawPath)
      }
      addNotes(sessionID, collectPostEditWarnings(tool, input, profile, disabled))

      if (isEditTool(tool)) {
        for (const rawPath of extractPaths(input)) {
          const resolved = path.resolve(root, rawPath)
          if (!fs.existsSync(resolved)) continue
          if (isHookActive("post:edit:format", profile, disabled)) {
            const invocation = resolveFormatterInvocation(root, resolved, process.platform)
            if (invocation) {
              spawnSync(invocation.command, invocation.args, {
                cwd: root,
                timeout: 10_000,
                windowsHide: true,
                shell: process.platform === "win32" && /\.cmd$/i.test(invocation.command),
              })
            }
          }
          if (isHookActive("post:edit:typecheck", profile, disabled)) {
            const invocation = resolveTypecheckInvocation(root, resolved, process.platform)
            if (invocation) {
              const res = spawnSync(invocation.command, invocation.args, {
                cwd: root,
                timeout: 20_000,
                windowsHide: true,
                encoding: "utf8",
                maxBuffer: 2 * 1024 * 1024,
                shell: process.platform === "win32" && /\.cmd$/i.test(invocation.command),
              })
              const output = `${res.stdout || ""}\n${res.stderr || ""}`
              const errors = filterTypecheckErrors(output, resolved)
              if (errors.length > 0) {
                addNotes(sessionID, [
                  `typecheck: ${errors.length} error(s) in ${rawPath}: ${errors.slice(0, 2).join(" | ")}`,
                ])
              }
            }
          }
        }
      }
    })

    await ctx.session.hook("prompt", (event) => {
      const ev = event as unknown as { sessionID?: string; prompt?: unknown }
      const sessionID = String(ev.sessionID || "")
      const text = extractPromptText(ev.prompt)
      if (!text) return
      const result = checkHookifyPrompt(text, loadHookifyRules(root), profile, disabled)
      if (result.decision) {
        logGovernance(sessionID, "prompt", result.decision)
        throw new Error(formatBlockMessage(result.decision))
      }
      addNotes(sessionID, result.warnings)
    })

    await ctx.session.hook("compaction", (event) => {
      const ev = event as unknown as { sessionID?: string; system?: Array<{ type: "text"; text: string }> }
      const sessionID = String(ev.sessionID || "")
      if (sessionID) writeAutoCheckpoint(sessionID, "pre-compact")
      if (!isHookActive("pre:session:compaction-checkpoint", profile, disabled)) return
      if (!Array.isArray(ev.system)) return
      ev.system.push({
        type: "text",
        text: "OCM compaction checkpoint: preserve the goal, decisions, files changed, checks run, pending tasks and next steps. After compaction, save/update a session checkpoint (/save-session or `ocm sessions save`) so work can be resumed cleanly.",
      })
    })

    await ctx.session.hook("context", (event) => {
      const ev = event as unknown as {
        sessionID?: string
        system?: Array<{ type: "text"; text: string }>
        messages?: unknown[]
      }
      const sessionID = String(ev.sessionID || "")
      if (!startupChecked.has(sessionID)) {
        startupChecked.add(sessionID)
        if (isHookActive("session:session-start-checkpoint", profile, disabled)) {
          const latest = findLatestSessionCheckpoint(root)
          if (latest) {
            addNotes(sessionID, [
              `session-start: previous session checkpoint "${latest.title}" (${latest.id}) found — run \`ocm sessions resume latest\` or /resume-session to continue.`,
            ])
          }
        }
      }
      if (isHookActive("context:context-monitor", profile, disabled) && Array.isArray(ev.messages)) {
        let messageChars = 0
        try {
          messageChars = JSON.stringify(ev.messages).length
        } catch {
          messageChars = 0
        }
        const monitor = evaluateContextMonitor({
          messageChars,
          messageCount: ev.messages.length,
          threshold: envInt("OCM_CONTEXT_WARN_CHARS", 250_000),
          interval: envInt("OCM_CONTEXT_WARN_INTERVAL", 100_000),
          lastWarned: contextWarned.get(sessionID) ?? null,
          mode: process.env.OCM_CONTEXT_GATE_MODE === "enforce" ? "enforce" : "advisory",
        })
        if (monitor.nextWarned !== (contextWarned.get(sessionID) ?? null)) {
          contextWarned.set(sessionID, monitor.nextWarned)
        }
        if (monitor.note) addNotes(sessionID, [monitor.note])
      }
      const sessionNotes = pending.get(sessionID) || []
      const globalNotes = pending.get("*") || []
      const notes = [...sessionNotes, ...globalNotes]
      if (notes.length === 0 || !Array.isArray(ev.system)) return
      const unique = [...new Set(notes)].slice(0, 12)
      ev.system.push({
        type: "text",
        text: `OCM hook notes (${profile || "standard"} profile):\n- ${unique.join("\n- ")}`,
      })
      pending.delete(sessionID)
      pending.delete("*")
    })

    if (!ctx.event || typeof ctx.event.subscribe !== "function") return
    const controller = new AbortController()
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          const evt = event as unknown as Record<string, unknown>
          if (evt.type !== "session.idle") continue
          const properties = (evt.properties || {}) as Record<string, unknown>
          const data = (evt.data || {}) as Record<string, unknown>
          const info = (data.info || {}) as Record<string, unknown>
          const sessionID = String(
            evt.sessionID ||
              evt.sessionId ||
              properties.sessionID ||
              properties.sessionId ||
              data.sessionID ||
              data.sessionId ||
              info.sessionID ||
              info.id ||
              "",
          )
          const rules = loadHookifyRules(root)
          const stop = checkHookifyStop(rules, profile, disabled)
          if (stop.warnings.length > 0) {
            addNotes(sessionID || "*", stop.warnings)
            if (stop.blocked) {
              logGovernance(sessionID || "*", "stop", {
                hookId: "stop:hookify",
                reason: stop.warnings.join("; "),
              })
            }
          }
          if (sessionID) writeAutoCheckpoint(sessionID, "idle")
        }
      } catch {
        // subscription aborted or unavailable
      }
    })()

    return () => controller.abort()
  },
})
