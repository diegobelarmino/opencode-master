/**
 * OCM security plugin — built-in, dependency-free security tools for OpenCode.
 *
 * Tools:
 * - ocm_security_audit   local secrets scan + dependency audit + detected tools
 * - ocm_security_secrets secret scan (report file:line:kind only, values redacted)
 * - ocm_security_deps    dependency audit (npm audit + other ecosystem hints)
 * - ocm_security_headers HTTP security header + cookie flag analysis (allowlisted hosts)
 * - ocm_pentest_recon    DNS/HTTP/TLS/well-known recon on allowlisted hosts
 * - ocm_security_tools   detect installed security and computer-use CLI tools
 */
import { Plugin } from "@opencode/plugin"
import { auditAgentConfig, formatAuditReport } from "./agentshield.mjs"
import {
  COMPUTER_TOOL_CATALOG,
  SECURITY_TOOL_CATALOG,
  checkUrlHeaders,
  detectCatalogTools,
  formatHeaderReport,
  formatReconReport,
  reconHost,
  runDependencyAudit,
  scanRepository,
  type ToolInfo,
} from "./lib.ts"

function allowlist(): string | undefined {
  return process.env.OCM_SECURITY_ALLOWLIST || process.env.OCM_PENTEST_ALLOWLIST || undefined
}

function formatToolList(tools: ToolInfo[]): string {
  return tools
    .map((t) => `- ${t.available ? "OK " : "-- "} ${t.name}: ${t.purpose}${t.version ? ` (${t.version})` : ""}${t.available ? "" : ` — install: ${t.hint}`}`)
    .join("\n")
}

function formatSecrets(result: ReturnType<typeof scanRepository>): string {
  const lines = [
    `# Secret scan — ${result.root}`,
    `Scanned files: ${result.scannedFiles} | Findings: ${result.findings.length}` +
      (result.truncated ? " (truncated)" : "") +
      (result.skippedLarge ? ` | skipped large files: ${result.skippedLarge}` : ""),
  ]
  if (result.findings.length === 0) {
    lines.push("", "No hardcoded secrets found by the built-in patterns.")
  } else {
    lines.push("", "Values are intentionally redacted — only location and kind are reported.", "")
    for (const f of result.findings) {
      lines.push(`- [${f.severity.toUpperCase()}] ${f.file}:${f.line}:${f.column} — ${f.kind}`)
    }
    lines.push("", "If a real secret was committed, rotate it and purge it from git history (e.g. git filter-repo / BFG).")
  }
  return lines.join("\n")
}

export default Plugin.define({
  id: "ocm.security",
  async setup(ctx) {
    const cwd = ctx.location.directory

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "ocm_security_audit",
        description:
          "Run a local security audit: secret scan of the project, dependency audit (npm audit when available, hints for other stacks), and a summary of installed security tools.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const secrets = scanRepository(cwd)
          const deps = await runDependencyAudit(cwd)
          const tools = await detectCatalogTools(SECURITY_TOOL_CATALOG)
          const sections = [formatSecrets(secrets)]
          sections.push("\n# Dependency audit", `Ecosystems: ${deps.ecosystems.join(", ") || "(none)"}`)
          if (deps.npm) {
            if (deps.npm.error) {
              sections.push(`- npm: unavailable (${deps.npm.error})`)
            } else if (deps.npm.total === 0) {
              sections.push("- npm: no vulnerabilities reported")
            } else {
              const sev = deps.npm.bySeverity || {}
              sections.push(
                `- npm: ${deps.npm.total} vulnerabilities — critical ${sev.critical ?? 0}, high ${sev.high ?? 0}, moderate ${sev.moderate ?? 0}, low ${sev.low ?? 0}`,
              )
              for (const item of deps.npm.top || []) {
                sections.push(`  - [${item.severity}] ${item.name}${item.via ? ` — ${item.via}` : ""}`)
              }
            }
          }
          for (const note of deps.notes) sections.push(`- ${note}`)
          sections.push("\n# Installed security tools", formatToolList(tools))
          return { content: sections.join("\n") }
        },
      })

      editor.add({
        name: "ocm_security_secrets",
        description:
          "Scan files under the project directory for hardcoded secrets (API keys, tokens, private keys, credentials). Reports only file:line:kind, never the value.",
        input: {
          type: "object",
          properties: {
            path: { type: "string", description: "Optional subdirectory or file inside the project (default: project root)." },
            maxResults: { type: "integer", description: "Maximum findings to report (default 200).", minimum: 1, maximum: 1000 },
          },
          additionalProperties: false,
        },
        async execute(input) {
          const args = (input as { path?: string; maxResults?: number } | undefined) || {}
          const result = scanRepository(cwd, { subPath: args.path, maxFindings: args.maxResults })
          return { content: formatSecrets(result) }
        },
      })

      editor.add({
        name: "ocm_security_deps",
        description: "Audit project dependencies. Runs `npm audit --json` when a lockfile exists and reports hints/commands for Python, Go and Rust projects.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const deps = await runDependencyAudit(cwd)
          const lines = [`# Dependency audit — ${cwd}`, `Ecosystems: ${deps.ecosystems.join(", ") || "(none)"}`]
          if (deps.npm) {
            if (deps.npm.error) lines.push(`- npm: unavailable (${deps.npm.error})`)
            else if (deps.npm.total === 0) lines.push("- npm: no vulnerabilities reported")
            else {
              const sev = deps.npm.bySeverity || {}
              lines.push(
                `- npm: ${deps.npm.total} vulnerabilities — critical ${sev.critical ?? 0}, high ${sev.high ?? 0}, moderate ${sev.moderate ?? 0}, low ${sev.low ?? 0}`,
              )
              for (const item of deps.npm.top || []) lines.push(`  - [${item.severity}] ${item.name}${item.via ? ` — ${item.via}` : ""}`)
            }
          }
          for (const note of deps.notes) lines.push(`- ${note}`)
          return { content: lines.join("\n") }
        },
      })

      editor.add({
        name: "ocm_security_headers",
        description:
          "Fetch an allowlisted URL and analyze HTTP security headers (CSP, HSTS, XCTO, frame protection, referrer/permissions policy, cookie flags, banners). Requires OCM_SECURITY_ALLOWLIST unless targeting localhost.",
        input: {
          type: "object",
          properties: { url: { type: "string", description: "http(s) URL on an allowlisted host." } },
          required: ["url"],
          additionalProperties: false,
        },
        async execute(input) {
          const url = (input as { url?: string } | undefined)?.url
          if (!url) return { content: "Missing required `url` argument." }
          try {
            const report = await checkUrlHeaders(url, allowlist())
            return { content: formatHeaderReport(report) }
          } catch (error) {
            return { content: `Security header check failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_pentest_recon",
        description:
          "Passive-ish recon for an allowlisted host: DNS records, HTTPS/HTTP header findings, TLS certificate details, robots.txt and security.txt presence. Requires OCM_SECURITY_ALLOWLIST unless targeting localhost.",
        input: {
          type: "object",
          properties: {
            target: { type: "string", description: "Allowlisted hostname or URL (e.g. localhost:3000 or https://staging.example.com)." },
          },
          required: ["target"],
          additionalProperties: false,
        },
        async execute(input) {
          const target = (input as { target?: string } | undefined)?.target
          if (!target) return { content: "Missing required `target` argument." }
          try {
            const report = await reconHost(target, allowlist())
            return { content: formatReconReport(report) }
          } catch (error) {
            return { content: `Recon failed: ${(error as Error).message}` }
          }
        },
      })

      editor.add({
        name: "ocm_security_agent_config",
        description:
          "AgentShield-style audit of OpenCode agent/config surfaces: .opencode agents/commands/skills/plugins, AGENTS.md, opencode.jsonc and MCP servers (secrets redacted, hidden Unicode, prompt-injection phrases, unpinned npx MCPs, literal MCP credentials, missing permissions).",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const result = auditAgentConfig(cwd)
          return { content: formatAuditReport(result) }
        },
      })

      editor.add({
        name: "ocm_security_tools",
        description:
          "Detect which security CLIs (nmap, nuclei, ffuf, sqlmap, nikto, semgrep, gitleaks, trufflehog, trivy, osv-scanner, docker, gh, python, uvx) and computer-use commands (dsh, cua-driver, open-computer-use) are installed.",
        input: { type: "object", properties: {}, additionalProperties: false },
        async execute() {
          const [security, computer] = await Promise.all([
            detectCatalogTools(SECURITY_TOOL_CATALOG),
            detectCatalogTools(COMPUTER_TOOL_CATALOG),
          ])
          return {
            content: [
              "# Security tools",
              formatToolList(security),
              "",
              "# Computer-use tools",
              formatToolList(computer),
            ].join("\n"),
          }
        },
      })
    })
  },
})
