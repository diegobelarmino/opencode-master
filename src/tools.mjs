import { spawnSync } from "node:child_process"

export const TOOL_CATALOG = [
  { name: "node", category: "core", purpose: "JavaScript runtime for OpenCode/OCM", hint: "https://nodejs.org" },
  { name: "npm", category: "core", purpose: "Install MCP servers and packages", hint: "https://nodejs.org" },
  { name: "npx", category: "core", purpose: "Run MCP servers and CLIs on demand", hint: "https://nodejs.org" },
  { name: "git", category: "core", purpose: "Diffs, history and review context", hint: "https://git-scm.com" },
  { name: "gh", category: "core", purpose: "GitHub CLI (auth, advisories, code scanning)", hint: "https://cli.github.com" },
  { name: "python", category: "core", purpose: "Python scripts and security tooling", hint: "https://www.python.org/downloads/" },
  { name: "uvx", category: "core", purpose: "Run Python tools/MCP servers without install", hint: "pip install uv" },
  { name: "docker", category: "core", purpose: "Isolated labs and container scanning", hint: "https://docs.docker.com/get-docker/" },

  { name: "dsh", category: "computer", purpose: "Official DeepSeek Harness Computer Use MCP (cua-mcp)", hint: "DeepSeek Harness desktop app → Manage dsh Command" },
  { name: "cua-driver", category: "computer", purpose: "Cua Driver computer-use MCP server", hint: "npm install -g @trycua/cua-driver" },
  { name: "open-computer-use", category: "computer", purpose: "Open Computer Use MCP launcher", hint: "npx -y open-computer-use mcp (or npm install -g)" },

  { name: "nmap", category: "security", purpose: "Port/service discovery on authorized hosts", hint: "https://nmap.org/download" },
  { name: "nuclei", category: "security", purpose: "Template-based DAST checks", hint: "go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest" },
  { name: "ffuf", category: "security", purpose: "Content and parameter discovery", hint: "go install github.com/ffuf/ffuf/v2@latest" },
  { name: "sqlmap", category: "security", purpose: "SQL injection validation (safe mode)", hint: "pip install sqlmap" },
  { name: "nikto", category: "security", purpose: "Web server misconfiguration scanner", hint: "https://github.com/sullo/nikto" },
  { name: "semgrep", category: "security", purpose: "Static analysis (SAST)", hint: "pip install semgrep" },
  { name: "gitleaks", category: "security", purpose: "Secret scanning including git history", hint: "https://github.com/gitleaks/gitleaks" },
  { name: "trufflehog", category: "security", purpose: "Secret scanning with verification", hint: "https://github.com/trufflesecurity/trufflehog" },
  { name: "trivy", category: "security", purpose: "Dependencies, secrets and IaC scanning", hint: "https://trivy.dev" },
  { name: "osv-scanner", category: "security", purpose: "Dependency vulnerabilities via OSV", hint: "https://github.com/google/osv-scanner" },
]

function candidates(name) {
  if (process.platform !== "win32") return [name]
  if (name === "npm" || name === "npx") return [`${name}.cmd`, name]
  if (["dsh", "cua-driver", "open-computer-use"].includes(name)) return [`${name}.cmd`, `${name}.exe`, name]
  return [name]
}

export function detectTool(name) {
  if (process.platform === "win32") {
    const probe = spawnSync("where", [name], { encoding: "utf8", timeout: 5000, windowsHide: true })
    if (probe.status !== 0 || !String(probe.stdout || "").trim()) return { available: false }
  }
  for (const cmd of candidates(name)) {
    const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd)
    for (const args of [["--version"], ["-version"], ["version"]]) {
      const res = spawnSync(cmd, args, { encoding: "utf8", timeout: 5000, windowsHide: true, shell: needsShell })
      if (res.error && res.error.code === "ENOENT") break
      const output = `${res.stdout || ""}\n${res.stderr || ""}`.trim().split(/\r?\n/)[0]?.trim()
      if (!res.error && res.status === 0) {
        return { available: true, version: (output || "installed").slice(0, 100) }
      }
      if (output && !/is not recognized|n.o . reconhecido|not found/i.test(output)) {
        return { available: true, version: output.slice(0, 100) }
      }
    }
  }
  return { available: false }
}

export function detectAllTools() {
  return TOOL_CATALOG.map((tool) => ({ ...tool, ...detectTool(tool.name) }))
}
