function npx(pkg, args = []) {
  return ["npx", "-y", pkg, ...args]
}

export const MCP_CATALOG = {
  "dsh-cua": {
    label: "DeepSeek Computer Use (DSH cua-mcp)",
    category: "computer",
    description:
      "Official DeepSeek Harness Computer Use MCP server (dsh --profile cua-mcp). Exposes cua_get_api_reference, cua_run_code and cua_reset with per-app consent.",
    requires: ["dsh"],
    notes:
      "Install DeepSeek Harness desktop app and add the `dsh` command (Manage dsh Command). " +
      "Consent defaults to elicit; change DSH_CUA_CONSENT to allow only for unattended runs.",
    server: () => ({
      type: "local",
      command: process.platform === "win32" ? ["cmd", "/c", "dsh", "--profile", "cua-mcp"] : ["dsh", "--profile", "cua-mcp"],
      environment: { DSH_CUA_CONSENT: "elicit" },
      timeout: { startup: 120000, catalog: 120000, execution: 600000 },
    }),
  },
  "open-computer-use": {
    label: "Open Computer Use MCP",
    category: "computer",
    description:
      "Cross-platform Computer Use MCP server launcher (open-computer-use mcp). Alternative when DeepSeek Harness is not installed.",
    requires: ["npx"],
    notes: "Launcher is downloaded on first use via npx; supports Windows, macOS and Linux.",
    server: () => ({
      type: "local",
      command: npx("open-computer-use@1.1.7", ["mcp"]),
      timeout: { startup: 120000, catalog: 120000, execution: 600000 },
    }),
  },
  playwright: {
    label: "Playwright MCP (browser automation)",
    category: "browser",
    description: "Drive a real browser: navigate, click, fill forms, take accessibility snapshots and screenshots, run E2E flows.",
    requires: ["npx"],
    notes: "First run downloads Chromium if needed. Verify the pinned version periodically.",
    server: () => ({
      type: "local",
      command: npx("@playwright/mcp@0.0.87"),
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  "chrome-devtools": {
    label: "Chrome DevTools MCP (debug + performance)",
    category: "browser",
    description: "Inspect pages with Chrome DevTools: console, network, performance traces, screenshots and DOM debugging.",
    requires: ["npx"],
    notes: "Requires a Chrome/Chromium install.",
    server: () => ({
      type: "local",
      command: npx("chrome-devtools-mcp@1.16.0"),
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  context7: {
    label: "Context7 (library docs)",
    category: "docs",
    description: "Fetch current, version-aware documentation for libraries and frameworks.",
    requires: [],
    notes: "Remote MCP server; OpenCode handles OAuth/connection automatically.",
    server: () => ({
      type: "remote",
      url: "https://mcp.context7.com/mcp",
    }),
  },
  "sequential-thinking": {
    label: "Sequential Thinking",
    category: "reasoning",
    description: "Structured step-by-step reasoning scratchpad for complex planning and debugging.",
    requires: ["npx"],
    notes: "Small local stdio server; useful for planner/architect tasks.",
    server: () => ({
      type: "local",
      command: npx("@modelcontextprotocol/server-sequential-thinking@2.2.1"),
    }),
  },
  memory: {
    label: "Memory (knowledge graph)",
    category: "memory",
    description: "Persistent knowledge graph memory across sessions stored locally as JSONL.",
    requires: ["npx"],
    notes: "Data is stored locally by the server; keep secrets out of it.",
    server: () => ({
      type: "local",
      command: npx("@modelcontextprotocol/server-memory@2.2.3"),
    }),
  },
  "pentest-anything": {
    label: "Pentest Anything (scope-enforced scanners)",
    category: "security",
    description:
      "MCP + CLI orchestrating Semgrep, Trivy, SQLMap and Nuclei with authorization scope enforced in code. Active scans require a human to register the host with `pta scope add`.",
    requires: ["npx"],
    notes:
      "Passive local scans work immediately. Active target scope must be added by a human in a terminal: " +
      "`npx -y pentest-anything@2.6.0 scope add`. Agents cannot add scope (PTA_ALLOW_AGENT_SCOPE=0).",
    server: () => ({
      type: "local",
      command: npx("pentest-anything@2.6.0", ["mcp"]),
      environment: { PTA_ALLOW_AGENT_SCOPE: "0" },
      timeout: { startup: 120000, catalog: 120000, execution: 600000 },
    }),
  },
  "pentest-method": {
    label: "Pentest Methodology (offline)",
    category: "security",
    description:
      "Offline methodology engine for authorized pentesting: phased test plans, OWASP/MITRE mappings, HTTP response analysis and payload workshop with detection/mitigation notes.",
    requires: ["npx"],
    notes: "Offline server — no network activity of its own. Authorized testing only.",
    server: () => ({
      type: "local",
      command: npx("@cyanheads/pentest-mcp-server@0.4.0"),
      timeout: { startup: 120000, catalog: 60000, execution: 120000 },
    }),
  },
}

export function resolveMcpCatalogEntry(id) {
  const entry = MCP_CATALOG[id]
  if (!entry) {
    throw new Error(`Unknown MCP preset "${id}". Available: ${Object.keys(MCP_CATALOG).join(", ")}`)
  }
  return { id, ...entry, server: entry.server() }
}

export function mcpCatalogList() {
  return Object.entries(MCP_CATALOG).map(([id, entry]) => ({
    id,
    label: entry.label,
    category: entry.category,
    description: entry.description,
    requires: entry.requires || [],
    notes: entry.notes || "",
  }))
}
