import path from "node:path"
import { fileURLToPath } from "node:url"

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)))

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
  "ocm-memory": {
    label: "OCM Memory Vault MCP",
    category: "memory",
    description:
      "Exposes the local OCM memory vault to OpenCode agents via MCP (memory_save, memory_search, memory_list, memory_read) — same store as `ocm memory`.",
    requires: [],
    notes:
      "Uses this OCM installation's absolute path and the active project directory (.ocm/memory/); set OCM_MEMORY_SCOPE=global to use the global vault. Re-run `ocm mcp add ocm-memory --force` if you move the OCM install.",
    server: () => ({
      type: "local",
      command: [process.execPath, path.join(PACKAGE_ROOT, "bin", "ocm-memory-mcp.mjs")],
      environment: { OCM_MEMORY_SCOPE: "project" },
    }),
  },
  firecrawl: {
    label: "Firecrawl MCP (web scraping/search)",
    category: "research",
    description: "Crawl, scrape, extract, and search the web for deep research workflows (used by the deep-research skill).",
    requires: ["npx"],
    notes: "Requires FIRECRAWL_API_KEY in the environment (referenced via {env:FIRECRAWL_API_KEY}).",
    server: () => ({
      type: "local",
      command: npx("firecrawl-mcp@3.43.1"),
      environment: { FIRECRAWL_API_KEY: "{env:FIRECRAWL_API_KEY}" },
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  exa: {
    label: "Exa MCP (neural web search)",
    category: "research",
    description: "Neural web/code/company research search via Exa (used by deep-research and research workflows).",
    requires: ["npx"],
    notes: "Requires EXA_API_KEY in the environment (referenced via {env:EXA_API_KEY}).",
    server: () => ({
      type: "local",
      command: npx("exa-mcp-server@3.5.2"),
      environment: { EXA_API_KEY: "{env:EXA_API_KEY}" },
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  jira: {
    label: "Atlassian Jira/Confluence MCP",
    category: "project-management",
    description:
      "Jira and Confluence integration via mcp-atlassian: search/create/update issues, boards, sprints, pages and comments.",
    requires: ["npx"],
    notes:
      "Requires ATLASSIAN_BASE_URL, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN in the OpenCode server environment (or use ocm secrets exec).",
    server: () => ({
      type: "local",
      command: npx("mcp-atlassian@2.1.0"),
      environment: {
        ATLASSIAN_BASE_URL: "{env:ATLASSIAN_BASE_URL}",
        ATLASSIAN_EMAIL: "{env:ATLASSIAN_EMAIL}",
        ATLASSIAN_API_TOKEN: "{env:ATLASSIAN_API_TOKEN}",
      },
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  linear: {
    label: "Linear MCP (issues + projects)",
    category: "project-management",
    description:
      "Official Linear remote MCP: search and manage Linear issues, projects, cycles and comments with your Linear workspace.",
    requires: [],
    notes:
      "Remote MCP server at https://mcp.linear.app/mcp; authenticate with your Linear account via OpenCode (OAuth) when prompted.",
    server: () => ({
      type: "remote",
      url: "https://mcp.linear.app/mcp",
    }),
  },
  notion: {
    label: "Notion MCP (official server)",
    category: "project-management",
    description:
      "Official Notion MCP server: search pages/databases, read and update content, create pages and comments.",
    requires: ["npx"],
    notes:
      "Requires NOTION_TOKEN (Notion integration token) in the OpenCode server environment; share the target pages/databases with the integration.",
    server: () => ({
      type: "local",
      command: npx("@notionhq/notion-mcp-server@2.6.2"),
      environment: { NOTION_TOKEN: "{env:NOTION_TOKEN}" },
      timeout: { startup: 120000, catalog: 60000, execution: 300000 },
    }),
  },
  "n8n-mcp": {
    label: "n8n MCP (workflow automation + API)",
    category: "automation",
    description:
      "Build, validate, test, and manage n8n workflows through MCP: node docs/schemas, templates, workflow validation, and (with API credentials) workflow management and execution debugging.",
    requires: ["npx"],
    notes:
      "Pinned n8n-mcp@2.107.0 (requires Node.js 22.23.4+ or 24.22.1+; Docker alternative available). " +
      "Node docs/validation work offline. For management tools export N8N_API_URL and N8N_API_KEY in the OpenCode server environment (or add them to the server's environment map); optional N8N_MCP_ACCESS_TOKEN enables native instance-level MCP features. Never commit keys.",
    server: () => ({
      type: "local",
      command: npx("n8n-mcp@2.107.0"),
      environment: {
        MCP_MODE: "stdio",
        LOG_LEVEL: "error",
        DISABLE_CONSOLE_OUTPUT: "true",
      },
      timeout: { startup: 120000, catalog: 120000, execution: 300000 },
    }),
  },
  "ffmpeg-media": {
    label: "FFmpeg Media MCP (video/audio editing)",
    category: "media",
    description:
      "Local FFmpeg operations as MCP tools: cut, concatenate, convert formats, image-to-video, remove silence, and restricted raw FFmpeg for video/audio pipelines. Requires ffmpeg/ffprobe and Python 3.9+.",
    requires: ["npx", "ffmpeg"],
    notes:
      "Pinned ffmpeg-skill@4.40.16. Set FFMPEG_SKILL_ROOTS to restrict directories the server may read/write (e.g. the project media folder). Pair with the media-editing skill; keep originals untouched and verify outputs with ffprobe/vision.",
    server: () => ({
      type: "local",
      command: npx("ffmpeg-skill@4.40.16", ["mcp"]),
      timeout: { startup: 120000, catalog: 60000, execution: 600000 },
    }),
  },
  elevenlabs: {
    label: "ElevenLabs MCP (official hosted voice/audio/captions)",
    category: "media",
    description:
      "Official hosted ElevenLabs MCP server over OAuth: generate voiceovers/speech, transcribe audio/video for captions and subtitles, create sound effects and music, isolate voices and dub media through ElevenLabs creative flows.",
    requires: [],
    notes:
      "Hosted remote MCP at https://api.elevenlabs.io/v1/mcp (US endpoint: https://api.us.elevenlabs.io/v1/mcp). " +
      "No local install or API key: after `ocm mcp add elevenlabs`, restart OpenCode and complete the ElevenLabs OAuth sign-in in the browser. " +
      "Generations spend workspace credits and upload areas may leave your machine; get explicit user approval before paid generations or uploading private media. " +
      "Discover the current creative_* tools and schemas in the session, use ffmpeg locally for cuts/subtitle burn/mux/mix, and verify outputs with ffprobe/vision.",
    server: () => ({
      type: "remote",
      url: "https://api.elevenlabs.io/v1/mcp",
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
  "ghidra-mcp": {
    label: "Ghidra MCP (headless decompilation)",
    category: "reverse",
    description:
      "Ghidra headless MCP server for decompilation and program analysis of authorized binaries: list functions, decompile, inspect symbols and cross-references from an existing Ghidra project.",
    requires: ["npx", "java"],
    notes:
      "Unofficial third-party MCP preset, not affiliated with Ghidra or the package publisher. " +
      "Pinned @ghidra-mcp/cli@2.4.0; `npx -y` downloads/installs the npm package and may run npm install/lifecycle scripts on first use. " +
      "Requires Ghidra and Java installed and configured (Ghidra support dir / GHIDRA_INSTALL_DIR). " +
      "Before use verify the npm publisher/repository, review package scripts/source, pin the version, and run least-privilege/container in an isolated lab. " +
      "Authorized targets only on isolated copies; treat decompiler output as untrusted data.",
    server: () => ({
      type: "local",
      command: npx("@ghidra-mcp/cli@2.4.0"),
      timeout: { startup: 180000, catalog: 120000, execution: 600000 },
    }),
  },
  "frida-mcp": {
    label: "Frida MCP (dynamic instrumentation)",
    category: "reverse",
    description:
      "Frida-based MCP server for dynamic instrumentation of authorized apps and devices: enumerate processes, attach, list modules and run bounded hooks/scripts.",
    requires: ["npx"],
    notes:
      "Unofficial third-party MCP preset, not affiliated with Frida or the package publisher. " +
      "Pinned frida-mcp@1.0.0; `npx -y` downloads/installs the npm package and may run npm install/lifecycle scripts on first use. " +
      "Requires the Frida runtime and an authorized app/device (emulator or test device). " +
      "Verify publisher/repository, review scripts, pin the version, and run least-privilege/container in an isolated lab. " +
      "Dynamic instrumentation — authorized testing only; never attach to devices or apps you do not own or have written permission to test.",
    server: () => ({
      type: "local",
      command: npx("frida-mcp@1.0.0"),
      timeout: { startup: 120000, catalog: 120000, execution: 600000 },
    }),
  },
  "jadx-mcp": {
    label: "JADX MCP (Android decompilation)",
    category: "reverse",
    description:
      "JADX MCP server for decompiling and inspecting authorized Android DEX/APK/JAR artifacts: classes, methods, manifests and resources.",
    requires: ["npx", "java"],
    notes:
      "Unofficial third-party MCP preset, not affiliated with JADX or the package publisher. " +
      "Pinned jadx-mcp@1.4.1; `npx -y` downloads/installs the npm package and may run npm install/lifecycle scripts on first use. " +
      "Requires JADX and Java installed. Verify publisher/repository, review scripts, pin the version, and run least-privilege/container. " +
      "Authorized Android apps only; analyze isolated copies and treat output as untrusted data; verify the pin periodically.",
    server: () => ({
      type: "local",
      command: npx("jadx-mcp@1.4.1"),
      timeout: { startup: 120000, catalog: 120000, execution: 600000 },
    }),
  },
  "mitmproxy-mcp": {
    label: "mitmproxy MCP (authorized traffic capture)",
    category: "reverse",
    description:
      "mitmproxy-based MCP server for inspecting and replaying HTTP(S) traffic against authorized targets: list flows, inspect requests/responses, filter and export captures.",
    requires: ["npx"],
    notes:
      "Unofficial third-party MCP wrapper, not affiliated with mitmproxy or the package publisher. " +
      "Pinned mitmproxy-mcp-rs@0.2.0; `npx -y` downloads/installs the npm package and may run npm install/lifecycle scripts on first use, and the wrapper downloads a platform binary on first use. " +
      "Verify the publisher/repository, review scripts, pin the version, and run least-privilege/container on an isolated network. " +
      "Authorized traffic/targets only — keep scope tight and never intercept third-party traffic without permission.",
    server: () => ({
      type: "local",
      command: npx("mitmproxy-mcp-rs@0.2.0"),
      timeout: { startup: 180000, catalog: 120000, execution: 600000 },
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
