/**
 * OCM hooks plugin — ECC-inspired pre-tool guardrails for OpenCode 2.
 *
 * Profiles (OCM_HOOK_PROFILE or plugin option `profile`):
 * - minimal: catastrophic shell guard, git force-push/reset/clean guard,
 *   .env/.git write protection.
 * - standard (default): minimal + hardcoded-secret guards for shell commands
 *   and file writes.
 * - strict: standard + recursive-delete and privilege-escalation guards.
 *
 * Disable individual hooks with OCM_DISABLED_HOOKS (comma-separated hook IDs,
 * see HOOK_CATALOG in lib.ts), e.g.:
 *   OCM_DISABLED_HOOKS=pre:shell:secret-command-guard,pre:git:force-guard
 */
import { Plugin } from "@opencode/plugin"
import { checkToolCall, formatBlockMessage } from "./lib.ts"

export default Plugin.define({
  id: "ocm.hooks",
  async setup(ctx) {
    const profile = ctx.options?.profile ?? process.env.OCM_HOOK_PROFILE
    const disabled = ctx.options?.disabled ?? process.env.OCM_DISABLED_HOOKS

    await ctx.tool.hook("execute.before", (event) => {
      const tool = String((event as unknown as { tool?: string }).tool || "")
      const input = (event as unknown as { input?: unknown }).input
      const decision = checkToolCall(tool, input, profile, disabled)
      if (decision) throw new Error(formatBlockMessage(decision))
    })
  },
})
