/**
 * OCM reverse-engineering plugin — static, read-only binary triage and isolated workspaces.
 *
 * Tools:
 * - ocm_re_triage    static binary triage (format, arch, sections, imports, entropy, redacted strings, markers).
 *                    Read-only: the target is never executed, loaded or debugged.
 * - ocm_re_workspace copy the target artifact into an isolated workspace directory with a manifest and sha256.
 *                    The original file is never modified.
 * - ocm_re_tools     detect installed reverse-engineering CLIs and print install hints.
 *
 * Reverse engineering is only permitted on artifacts you own or have explicit written authorization to analyze.
 */
import path from "node:path"
import { Plugin } from "@opencode/plugin"
import {
  createWorkspace,
  detectReverseTools,
  formatReverseTools,
  formatTriageReport,
  formatWorkspaceResult,
  triageFile,
} from "./lib.ts"

export default Plugin.define({
  id: "ocm.re",
  async setup(ctx) {
    const cwd = ctx.location.directory

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "ocm_re_triage",
        description:
          "Static, read-only binary triage for an authorized artifact: format/magic identification, architecture, PE/ELF/Mach-O headers, sections, imports, entropy/packing markers, redacted strings excerpt and next-step hints. " +
          "Never executes or loads the target (no dynamic analysis). Only analyze files you own or have explicit authorization to reverse engineer.",
        input: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Path to the artifact (absolute or relative to the project directory).",
            },
            maxStrings: {
              type: "integer",
              description: "Maximum number of extracted ASCII strings to include (default 80).",
              minimum: 1,
              maximum: 500,
            },
          },
          required: ["path"],
          additionalProperties: false,
        },
        async execute(input) {
          const args = (input as { path?: string; maxStrings?: number } | undefined) || {}
          if (!args.path) return { content: "Missing required `path` argument." }
          try {
            const resolved = path.resolve(cwd, args.path)
            const result = triageFile(resolved, { maxStrings: args.maxStrings })
            return { content: formatTriageReport(result) }
          } catch (error) {
            return { content: `RE triage failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_re_workspace",
        description:
          "Create an isolated reverse-engineering workspace for an authorized target: validates the target is a regular file, copies it byte-for-byte into a unique workspace directory (default .ocm/re, override with OCM_RE_ROOT), computes sha256/size and writes manifest.json. " +
          "The original file is never modified. Use the isolated copy for any dynamic or destructive tooling; only analyze artifacts you are authorized to test.",
        input: {
          type: "object",
          properties: {
            target: {
              type: "string",
              description: "Path to the artifact to copy (absolute or relative to the project directory).",
            },
            caseName: {
              type: "string",
              description: "Optional human-friendly workspace/case name (sanitized; collisions get -2, -3, ...).",
            },
          },
          required: ["target"],
          additionalProperties: false,
        },
        async execute(input) {
          const args = (input as { target?: string; caseName?: string } | undefined) || {}
          if (!args.target) return { content: "Missing required `target` argument." }
          try {
            const result = createWorkspace(cwd, args.target, args.caseName)
            return { content: formatWorkspaceResult(result) }
          } catch (error) {
            return { content: `RE workspace failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_re_tools",
        description:
          "Detect which reverse-engineering CLIs are installed (Ghidra analyzeHeadless, rizin, radare2, objdump, readelf, strings, file, gdb, lldb, x64dbg, windbg, frida, jadx, apktool, binwalk, unblob, yara, capa, tshark, mitmproxy, qemu, upx, ilspycmd, dotnet, wasm2wat and more) with version and install hints. " +
          "Resolves executables from PATH only and skips any candidate inside the project directory; detection only runs version probes and never executes the analyzed targets. Use these tools exclusively on authorized artifacts in an isolated workspace.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const rows = await detectReverseTools({ cwd })
          return { content: [`# Reverse-engineering tools`, formatReverseTools(rows)].join("\n") }
        },
      })
    })
  },
})
