import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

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

  { name: "java", category: "reverse", purpose: "Java runtime for Ghidra, JADX and APK/JAR tooling", hint: "Install a JDK 17+ (https://adoptium.net)" },
  { name: "analyzeHeadless", category: "reverse", purpose: "Ghidra headless decompilation and analysis scripts", hint: "Install Ghidra (https://ghidra-sre.org) and add <ghidra>/support to PATH" },
  { name: "rizin", category: "reverse", purpose: "Reverse-engineering framework (disassembly, analysis)", hint: "https://rizin.re (winget install rizin.rizin / brew install rizin)" },
  { name: "radare2", category: "reverse", purpose: "Reverse-engineering framework (disassembly, patching)", hint: "https://rada.re/n/ (winget install radare.radare2 / brew install radare2)" },
  { name: "objdump", category: "reverse", purpose: "Disassemble and inspect object files", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "readelf", category: "reverse", purpose: "Inspect ELF headers, sections and symbols", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "strings", category: "reverse", purpose: "Extract printable strings from binaries", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "file", category: "reverse", purpose: "Identify file formats from magic bytes", hint: "https://www.darwinsys.com/file/ (apt install file / brew install libmagic)" },
  { name: "gdb", category: "reverse", purpose: "Debugger for ELF executables (Linux)", hint: "https://www.sourceware.org/gdb/ (apt install gdb)" },
  { name: "lldb", category: "reverse", purpose: "Debugger for Mach-O/ELF executables", hint: "Install LLDB/LLVM (https://lldb.llvm.org; apt install lldb / brew install llvm)" },
  { name: "x64dbg", category: "reverse", purpose: "Windows user-mode debugger for PE binaries", hint: "https://x64dbg.com (winget install x64dbg.x64dbg)" },
  { name: "windbg", category: "reverse", purpose: "Windows kernel/user-mode debugger", hint: "Install WinDbg from Microsoft Store or winget install Microsoft.WinDbg" },
  { name: "frida", category: "reverse", purpose: "Dynamic instrumentation toolkit", hint: "pip install frida-tools (https://frida.re)" },
  { name: "jadx", category: "reverse", purpose: "Decompile Android DEX/APK to Java source", hint: "https://github.com/skylot/jadx/releases (winget install skylot.jadx / brew install jadx)" },
  { name: "apktool", category: "reverse", purpose: "Decode and rebuild Android APK resources", hint: "https://apktool.org (winget install apktool.apktool / brew install apktool)" },
  { name: "binwalk", category: "reverse", purpose: "Firmware and embedded file extraction", hint: "pip install binwalk (https://github.com/ReFirmLabs/binwalk)" },
  { name: "unblob", category: "reverse", purpose: "Firmware extraction for embedded filesystems", hint: "pip install unblob (https://unblob.org)" },
  { name: "yara", category: "reverse", purpose: "Pattern-matching rules for malware identification", hint: "winget install VirusTotal.YARA / brew install yara (https://virustotal.github.io/yara/)" },
  { name: "capa", category: "reverse", purpose: "Identify capabilities in executable files", hint: "pip install flare-capa (https://github.com/mandiant/capa)" },
  { name: "tshark", category: "reverse", purpose: "CLI network packet capture and analysis", hint: "Install Wireshark (https://www.wireshark.org; winget install WiresharkFoundation.Wireshark)" },
  { name: "mitmproxy", category: "reverse", purpose: "Intercept and inspect HTTP(S) traffic (authorized targets only)", hint: "pip install mitmproxy (https://mitmproxy.org)" },
  { name: "qemu-system-x86_64", category: "reverse", purpose: "Emulate and isolate x86/x64 binaries", hint: "https://www.qemu.org (winget install SoftwareFreedomConservancy.QEMU / brew install qemu)" },
  { name: "upx", category: "reverse", purpose: "Pack/unpack executables (analyze packed samples)", hint: "https://upx.github.io (winget install UPX.UPX / brew install upx)" },
  { name: "ilspycmd", category: "reverse", purpose: "Decompile .NET assemblies to C#", hint: "dotnet tool install -g ilspycmd (https://github.com/icsharpcode/ILSpy)" },
  { name: "dotnet", category: "reverse", purpose: ".NET runtime and SDK for managed assemblies", hint: "https://dotnet.microsoft.com/download" },
  { name: "wasm2wat", category: "reverse", purpose: "Convert WebAssembly binaries to text", hint: "Install WABT (https://github.com/WebAssembly/wabt; winget install WebAssembly.WABT / brew install wabt)" },
  { name: "malware-analysis-anything", category: "reverse", purpose: "Automated malware analysis workflow CLI", hint: "Install the malware-analysis-anything CLI and add it to PATH (see project README)" },
]

const WINDOWS_SCRIPT_TOOLS = new Set([
  "dsh",
  "cua-driver",
  "open-computer-use",
  "analyzeHeadless",
  "ilspycmd",
  "frida",
  "mitmproxy",
  "jadx",
  "apktool",
  "wasm2wat",
  "malware-analysis-anything",
])

function candidates(name) {
  if (process.platform !== "win32") return [name]
  if (name === "npm" || name === "npx") return [`${name}.cmd`, name]
  if (WINDOWS_SCRIPT_TOOLS.has(name)) return [`${name}.cmd`, `${name}.exe`, `${name}.bat`, name]
  return [name]
}

export function isPathInsideDirectory(root, candidate) {
  if (typeof root !== "string" || typeof candidate !== "string") return false
  if (!root.trim() || !candidate.trim()) return false
  try {
    const caseInsensitive = process.platform === "win32"
    const resolvedRoot = caseInsensitive ? path.resolve(root).toLowerCase() : path.resolve(root)
    const resolvedCandidate = caseInsensitive ? path.resolve(candidate).toLowerCase() : path.resolve(candidate)
    const rel = path.relative(resolvedRoot, resolvedCandidate)
    return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
  } catch {
    return false
  }
}

export function parseTrustedWhereOutput(output, cwd = process.cwd()) {
  const trusted = []
  if (typeof output !== "string") return trusted
  const root = typeof cwd === "string" && cwd.trim() ? cwd : process.cwd()
  const tempRoot = os.tmpdir()
  for (const rawLine of output.split(/\r?\n/)) {
    let candidate = rawLine.trim()
    if (!candidate) continue
    if (
      candidate.length >= 2 &&
      ((candidate.startsWith('"') && candidate.endsWith('"')) ||
        (candidate.startsWith("'") && candidate.endsWith("'")))
    ) {
      candidate = candidate.slice(1, -1).trim()
    }
    if (!candidate || !path.isAbsolute(candidate)) continue
    if (isPathInsideDirectory(root, candidate)) continue
    if (isPathInsideDirectory(tempRoot, candidate)) continue
    try {
      if (!fs.statSync(candidate).isFile()) continue
    } catch {
      continue
    }
    const resolved = path.resolve(candidate)
    if (!trusted.includes(resolved)) trusted.push(resolved)
  }
  return trusted
}

function whereExePath() {
  const root = process.env.SystemRoot || process.env.windir || "C:\\Windows"
  return path.join(root, "System32", "where.exe")
}

function safeSpawn(command, args, options) {
  try {
    return spawnSync(command, args, options)
  } catch (error) {
    return { error, status: null, stdout: "", stderr: "" }
  }
}

function resolveWindowsCommands(name, projectCwd) {
  const resolved = []
  for (const candidate of candidates(name)) {
    const probe = safeSpawn(whereExePath(), [candidate], {
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
      cwd: os.tmpdir(),
    })
    if (!probe || probe.error || probe.status !== 0) continue
    for (const found of parseTrustedWhereOutput(probe.stdout, projectCwd)) {
      if (!resolved.includes(found)) resolved.push(found)
    }
  }
  return resolved
}

export function detectTool(name) {
  try {
    if (typeof name !== "string" || !/^[A-Za-z0-9._-]+$/.test(name)) return { available: false }
    const projectCwd = process.cwd()
    const commands = process.platform === "win32" ? resolveWindowsCommands(name, projectCwd) : candidates(name)
    for (const cmd of commands) {
      if (process.platform === "win32" && !path.isAbsolute(cmd)) continue
      const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(cmd)
      const command = needsShell ? `"${cmd}"` : cmd
      for (const args of [["--version"], ["-version"], ["version"]]) {
        const res = safeSpawn(command, args, {
          encoding: "utf8",
          timeout: 5000,
          windowsHide: true,
          cwd: os.tmpdir(),
          ...(needsShell ? { shell: true } : {}),
        })
        if (!res) continue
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
  } catch {
    return { available: false }
  }
}

export function detectAllTools() {
  return TOOL_CATALOG.map((tool) => ({ ...tool, ...detectTool(tool.name) }))
}
