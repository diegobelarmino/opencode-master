/**
 * OCM reverse-engineering toolkit — pure helpers used by the ocm-re plugin and tests.
 *
 * Safety model:
 * - Static triage only reads bytes. It never executes, loads or detaches into the target.
 * - Extracted strings are redacted before being returned so secrets are never emitted.
 * - Workspaces copy the artifact into an isolated directory; the original is never modified.
 * - Reverse engineering must only be performed on artifacts you own or are explicitly authorized to analyze.
 */
import { execFile } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

// ---------------------------------------------------------------------------
// External tool catalog
// ---------------------------------------------------------------------------

export interface ReverseToolEntry {
  name: string
  purpose: string
  hint: string
}

export interface ReverseToolInfo extends ReverseToolEntry {
  available: boolean
  version?: string
}

export const REVERSE_TOOL_CATALOG: ReverseToolEntry[] = [
  { name: "java", purpose: "Java runtime for Ghidra, JADX and APK/JAR tooling", hint: "Install a JDK 17+ (Temurin: https://adoptium.net)" },
  { name: "analyzeHeadless", purpose: "Ghidra headless decompilation and analysis scripts", hint: "Install Ghidra (https://ghidra-sre.org) and add <ghidra>/support to PATH" },
  { name: "rizin", purpose: "Reverse-engineering framework (disassembly, analysis)", hint: "https://rizin.re (winget install rizin.rizin / brew install rizin)" },
  { name: "radare2", purpose: "Reverse-engineering framework (disassembly, patching)", hint: "https://rada.re/n/ (winget install radare.radare2 / brew install radare2)" },
  { name: "objdump", purpose: "Disassemble and inspect object files", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "readelf", purpose: "Inspect ELF headers, sections and symbols", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "strings", purpose: "Extract printable strings from binaries", hint: "Install GNU binutils (apt install binutils / brew install binutils)" },
  { name: "file", purpose: "Identify file formats from magic bytes", hint: "https://www.darwinsys.com/file/ (apt install file / brew install libmagic)" },
  { name: "gdb", purpose: "Debugger for ELF executables (Linux)", hint: "https://www.sourceware.org/gdb/ (apt install gdb)" },
  { name: "lldb", purpose: "Debugger for Mach-O/ELF executables", hint: "Install LLDB/LLVM (https://lldb.llvm.org; apt install lldb / brew install llvm)" },
  { name: "x64dbg", purpose: "Windows user-mode debugger for PE binaries", hint: "https://x64dbg.com (winget install x64dbg.x64dbg)" },
  { name: "windbg", purpose: "Windows kernel/user-mode debugger", hint: "Install WinDbg from Microsoft Store or winget install Microsoft.WinDbg" },
  { name: "frida", purpose: "Dynamic instrumentation toolkit", hint: "pip install frida-tools (https://frida.re)" },
  { name: "jadx", purpose: "Decompile Android DEX/APK to Java source", hint: "https://github.com/skylot/jadx/releases (winget install skylot.jadx / brew install jadx)" },
  { name: "apktool", purpose: "Decode and rebuild Android APK resources", hint: "https://apktool.org (winget install apktool.apktool / brew install apktool)" },
  { name: "binwalk", purpose: "Firmware and embedded file extraction", hint: "pip install binwalk (https://github.com/ReFirmLabs/binwalk)" },
  { name: "unblob", purpose: "Firmware extraction for embedded filesystems", hint: "pip install unblob (https://unblob.org)" },
  { name: "yara", purpose: "Pattern-matching rules for malware identification", hint: "winget install VirusTotal.YARA / brew install yara (https://virustotal.github.io/yara/)" },
  { name: "capa", purpose: "Identify capabilities in executable files", hint: "pip install flare-capa (https://github.com/mandiant/capa)" },
  { name: "tshark", purpose: "CLI network packet capture and analysis", hint: "Install Wireshark (https://www.wireshark.org; winget install WiresharkFoundation.Wireshark)" },
  { name: "mitmproxy", purpose: "Intercept and inspect HTTP(S) traffic (authorized targets only)", hint: "pip install mitmproxy (https://mitmproxy.org)" },
  { name: "qemu-system-x86_64", purpose: "Emulate and isolate x86/x64 binaries", hint: "https://www.qemu.org (winget install SoftwareFreedomConservancy.QEMU / brew install qemu)" },
  { name: "upx", purpose: "Pack/unpack executables (analyze packed samples)", hint: "https://upx.github.io (winget install UPX.UPX / brew install upx)" },
  { name: "ilspycmd", purpose: "Decompile .NET assemblies to C#", hint: "dotnet tool install -g ilspycmd (https://github.com/icsharpcode/ILSpy)" },
  { name: "dotnet", purpose: ".NET runtime and SDK for managed assemblies", hint: "https://dotnet.microsoft.com/download" },
  { name: "wasm2wat", purpose: "Convert WebAssembly binaries to text", hint: "Install WABT (https://github.com/WebAssembly/wabt; winget install WebAssembly.WABT / brew install wabt)" },
  { name: "malware-analysis-anything", purpose: "Automated malware analysis workflow CLI", hint: "Install the malware-analysis-anything CLI and add it to PATH (see project README)" },
]

function candidateExecutables(name: string): string[] {
  if (process.platform !== "win32") return [name]
  if (name === "npm" || name === "npx") return [`${name}.cmd`, name]
  return [name, `${name}.cmd`, `${name}.bat`, `${name}.exe`]
}

function windowsSystemRoot(): string {
  return process.env.SystemRoot || process.env.windir || "C:\\Windows"
}

function resolveWhereExecutable(): string {
  if (process.platform !== "win32") return "where"
  const absolute = path.join(windowsSystemRoot(), "System32", "where.exe")
  try {
    if (fs.statSync(absolute).isFile()) return absolute
  } catch {
    // fall through to PATH lookup
  }
  return "where.exe"
}

/** True when `candidate` resolves to `root` itself or a path beneath it. */
export function isPathInsideDirectory(root: string, candidate: string): boolean {
  if (!root || !candidate) return false
  const fold = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value)
  const resolvedRoot = fold(path.resolve(root))
  const resolvedCandidate = fold(path.resolve(candidate))
  if (resolvedCandidate === resolvedRoot) return true
  const relative = path.relative(resolvedRoot, resolvedCandidate)
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

/**
 * Filter `where` output to trusted absolute files outside the project and the
 * current process directory. Relative names and non-files are discarded.
 */
export function parseTrustedWhereOutput(output: string, cwd: string): string[] {
  const projectRoot = path.resolve(cwd)
  const processRoot = path.resolve(process.cwd())
  const tempRoot = path.resolve(os.tmpdir())
  const trusted: string[] = []
  const seen = new Set<string>()
  for (const rawLine of String(output || "").split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^"|"$/g, "")
    if (!line || !path.isAbsolute(line)) continue
    let stat: fs.Stats
    try {
      stat = fs.statSync(line)
    } catch {
      continue
    }
    if (!stat.isFile()) continue
    if (isPathInsideDirectory(projectRoot, line)) continue
    if (isPathInsideDirectory(processRoot, line)) continue
    if (isPathInsideDirectory(tempRoot, line)) continue
    const key = process.platform === "win32" ? line.toLowerCase() : line
    if (seen.has(key)) continue
    seen.add(key)
    trusted.push(line)
  }
  return trusted
}

const VERSION_PROBE_ARGS: string[][] = [["--version"], ["-version"], ["version"]]

async function runShellVersionProbe(command: string, args: string[]) {
  // The command path is an absolute, already-validated executable outside the project.
  return execFileAsync(`"${command}"`, args, {
    cwd: os.tmpdir(),
    timeout: 5000,
    windowsHide: true,
    maxBuffer: 512 * 1024,
    shell: true,
  })
}

async function probeExecutablePath(executable: string): Promise<{ available: boolean; version?: string }> {
  const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(executable)
  for (const args of VERSION_PROBE_ARGS) {
    try {
      const { stdout, stderr } = needsShell
        ? await runShellVersionProbe(executable, args)
        : await execFileAsync(executable, args, {
            cwd: os.tmpdir(),
            timeout: 5000,
            windowsHide: true,
            maxBuffer: 512 * 1024,
          })
      const line = `${stdout}\n${stderr}`.trim().split(/\r?\n/)[0]?.trim()
      return { available: true, version: line?.slice(0, 120) || "installed" }
    } catch (error) {
      const err = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string; code?: unknown }
      if (err.code === "ENOENT") break
      const line = `${err.stdout || ""}\n${err.stderr || ""}`.trim().split(/\r?\n/)[0]?.trim()
      if (line && !/is not recognized|n.o . reconhecido|not found/i.test(line)) {
        return { available: true, version: line.slice(0, 120) }
      }
    }
  }
  return { available: false }
}

/**
 * Detect a single CLI without ever throwing. On Windows, executables are
 * resolved through absolute System32\where.exe and any candidate inside the
 * project/cwd directory is rejected (never executing project-local binaries).
 */
export async function detectReverseTool(
  name: string,
  options: { cwd?: string } = {},
): Promise<{ available: boolean; version?: string }> {
  const cwd = path.resolve(options.cwd || process.cwd())
  try {
    const candidates = candidateExecutables(name)
    if (process.platform === "win32") {
      const whereExe = resolveWhereExecutable()
      const resolvedPaths: string[] = []
      const seen = new Set<string>()
      for (const candidate of candidates) {
        let stdout = ""
        try {
          const probe = await execFileAsync(whereExe, [candidate], {
            cwd: os.tmpdir(),
            timeout: 5000,
            windowsHide: true,
          })
          stdout = String(probe.stdout || "")
        } catch {
          continue
        }
        for (const trustedPath of parseTrustedWhereOutput(stdout, cwd)) {
          const key = trustedPath.toLowerCase()
          if (seen.has(key)) continue
          seen.add(key)
          resolvedPaths.push(trustedPath)
        }
      }
      for (const executablePath of resolvedPaths) {
        const result = await probeExecutablePath(executablePath)
        if (result.available) return result
      }
      return { available: false }
    }
    for (const candidate of candidates) {
      const result = await probeExecutablePath(candidate)
      if (result.available) return result
    }
  } catch {
    // never throw on detection failures
  }
  return { available: false }
}

export async function detectReverseTools(options: { cwd?: string } = {}): Promise<ReverseToolInfo[]> {
  return Promise.all(
    REVERSE_TOOL_CATALOG.map(async (tool) => {
      const detected = await detectReverseTool(tool.name, options)
      return { ...tool, ...detected }
    }),
  )
}

export function formatReverseTools(rows: ReverseToolInfo[]): string {
  return rows
    .map((row) => {
      const version = row.version ? ` (${row.version})` : ""
      if (row.available) return `OK ${row.name}${version} — ${row.purpose}`
      return `-- ${row.name} — ${row.purpose} — install: ${row.hint}`
    })
    .join("\n")
}

// ---------------------------------------------------------------------------
// Bounds-safe binary readers
// ---------------------------------------------------------------------------

function inBounds(buf: Buffer, offset: number, size: number): boolean {
  return Number.isInteger(offset) && offset >= 0 && size >= 0 && offset + size <= buf.length
}

function u16(buf: Buffer, offset: number, endian: "le" | "be" = "le"): number | undefined {
  if (!inBounds(buf, offset, 2)) return undefined
  return endian === "be" ? buf.readUInt16BE(offset) : buf.readUInt16LE(offset)
}

function u32(buf: Buffer, offset: number, endian: "le" | "be" = "le"): number | undefined {
  if (!inBounds(buf, offset, 4)) return undefined
  return endian === "be" ? buf.readUInt32BE(offset) : buf.readUInt32LE(offset)
}

function u64hex(buf: Buffer, offset: number, endian: "le" | "be" = "le"): string | undefined {
  if (!inBounds(buf, offset, 8)) return undefined
  const value = endian === "be" ? buf.readBigUInt64BE(offset) : buf.readBigUInt64LE(offset)
  return `0x${value.toString(16)}`
}

function matchesAt(buf: Buffer, offset: number, bytes: number[]): boolean {
  if (!inBounds(buf, offset, bytes.length)) return false
  for (let i = 0; i < bytes.length; i++) {
    if (buf[offset + i] !== bytes[i]) return false
  }
  return true
}

function matchesText(buf: Buffer, offset: number, text: string): boolean {
  return matchesAt(buf, offset, [...Buffer.from(text, "latin1")])
}

function readCString(buf: Buffer, offset: number, maxLen = 256): string | undefined {
  if (offset < 0 || offset >= buf.length) return undefined
  const end = Math.min(buf.length, offset + maxLen)
  let out = ""
  for (let i = offset; i < end; i++) {
    const byte = buf[i]
    if (byte === 0) break
    if (byte < 0x20 || byte > 0x7e) return undefined
    out += String.fromCharCode(byte)
  }
  return out.length > 0 ? out : undefined
}

// ---------------------------------------------------------------------------
// Format identification
// ---------------------------------------------------------------------------

function looksLikeJavaClass(buf: Buffer): boolean {
  // Java class: CA FE BA BE, minor (u16be) then major (u16be, >= 45).
  const major = u16(buf, 6, "be")
  return major !== undefined && major >= 45 && major <= 120
}

function zipContains(buf: Buffer, needle: string): boolean {
  const limit = Math.min(buf.length, 128 * 1024)
  return buf.subarray(0, limit).includes(needle)
}

function identifyZip(buf: Buffer, hintName?: string): string {
  if (zipContains(buf, "AndroidManifest.xml") || zipContains(buf, "classes.dex")) return "APK"
  if (zipContains(buf, "META-INF/MANIFEST.MF")) return "JAR"
  const lower = (hintName || "").toLowerCase()
  if (lower.endsWith(".apk")) return "APK"
  if (lower.endsWith(".jar")) return "JAR"
  return "ZIP"
}

interface PeHeaderOffsets {
  machine: number
  numberOfSections: number
  sizeOfOptionalHeader: number
  characteristics: number
  optionalOffset: number
  magic: number | undefined
}

function readPeOffsets(buf: Buffer): PeHeaderOffsets | null {
  if (buf.length < 2 || buf[0] !== 0x4d || buf[1] !== 0x5a) return null
  const peOffset = u32(buf, 0x3c, "le")
  if (peOffset === undefined || !matchesText(buf, peOffset, "PE\0\0")) return null
  const coffOffset = peOffset + 4
  return {
    machine: u16(buf, coffOffset, "le") ?? 0,
    numberOfSections: u16(buf, coffOffset + 2, "le") ?? 0,
    sizeOfOptionalHeader: u16(buf, coffOffset + 16, "le") ?? 0,
    characteristics: u16(buf, coffOffset + 18, "le") ?? 0,
    optionalOffset: coffOffset + 20,
    magic: u16(buf, coffOffset + 20, "le"),
  }
}

function peDotnetInfo(buf: Buffer): { dotnet: boolean; importRva?: number } {
  const header = readPeOffsets(buf)
  if (!header) return { dotnet: false }
  const isPe32Plus = header.magic === 0x20b
  const isPe32 = header.magic === 0x10b
  if (!isPe32Plus && !isPe32) return { dotnet: false }
  const dirCountOffset = header.optionalOffset + (isPe32Plus ? 108 : 92)
  const dirOffset = header.optionalOffset + (isPe32Plus ? 112 : 96)
  const count = u32(buf, dirCountOffset, "le") ?? 0
  const importRva = count > 1 ? u32(buf, dirOffset + 8, "le") : undefined
  const clrRva = count > 14 ? u32(buf, dirOffset + 14 * 8, "le") : undefined
  const clrSize = count > 14 ? u32(buf, dirOffset + 14 * 8 + 4, "le") : undefined
  return { dotnet: Boolean(clrRva && clrSize), importRva }
}

export function identifyFormat(buf: Buffer, hintName?: string): string {
  if (!buf || buf.length === 0) return "unknown"
  const lowerHint = (hintName || "").toLowerCase()

  // ASAR (Electron archive): Chromium pickle header + JSON `"files":` payload.
  if (lowerHint.endsWith(".asar")) return "ASAR"
  if (buf.length >= 16 && u32(buf, 0, "le") === 4) {
    const head = buf.toString("latin1", 0, Math.min(buf.length, 128))
    if (/"files"\s*:/.test(head)) return "ASAR"
  }

  // ELF
  if (matchesAt(buf, 0, [0x7f, 0x45, 0x4c, 0x46])) return "ELF"

  // PE / DOS
  if (buf[0] === 0x4d && buf[1] === 0x5a) {
    const header = readPeOffsets(buf)
    if (header) return peDotnetInfo(buf).dotnet ? "PE/.NET" : "PE"
    if (lowerHint.endsWith(".msi")) return "OLE/MSI"
    return "DOS/MZ"
  }

  // Mach-O vs Java class (CA FE BA BE overlaps)
  const magicLe = u32(buf, 0, "le")
  if (magicLe !== undefined) {
    if (magicLe === 0xfeedfacf || magicLe === 0xfeedface || magicLe === 0xcffaedfe || magicLe === 0xcefaedfe) {
      return "Mach-O"
    }
    if (magicLe === 0xbebafeca) {
      // bytes CA FE BA BE: fat Mach-O has a small nfat_arch (<45); Java class has major version >= 45
      const nfat = u32(buf, 4, "be")
      if (nfat !== undefined && nfat >= 45) return "Java class"
      return "Mach-O"
    }
  }
  if (buf.length >= 8 && matchesAt(buf, 0, [0xca, 0xfe, 0xba, 0xbe]) && looksLikeJavaClass(buf)) return "Java class"

  // DEX / CDEX (compact DEX magic is `cdex0...`)
  if (buf.length >= 4 && matchesText(buf, 0, "cdex0")) return "CDEX"
  if (buf.length >= 4 && matchesText(buf, 0, "dex\n")) return "DEX"

  // ZIP family
  if (matchesAt(buf, 0, [0x50, 0x4b, 0x03, 0x04]) || matchesAt(buf, 0, [0x50, 0x4b, 0x05, 0x06]) || matchesAt(buf, 0, [0x50, 0x4b, 0x07, 0x08])) {
    return identifyZip(buf, hintName)
  }

  if (matchesText(buf, 0, "%PDF-")) return "PDF"
  if (matchesText(buf, 0, "SQLite format 3\0")) return "SQLite"
  if (matchesAt(buf, 0, [0x00, 0x61, 0x73, 0x6d])) return "WASM"
  if (matchesAt(buf, 0, [0x1f, 0x8b])) return "gzip"
  if (matchesAt(buf, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return "xz"
  if (matchesAt(buf, 0, [0x42, 0x5a, 0x68])) return "bzip2"
  if (matchesAt(buf, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return "7z"
  if (matchesAt(buf, 0, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) return "RAR"
  if (matchesAt(buf, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "PNG"
  if (matchesAt(buf, 0, [0xff, 0xd8, 0xff])) return "JPEG"
  if (matchesText(buf, 0, "GIF87a") || matchesText(buf, 0, "GIF89a")) return "GIF"
  if (matchesAt(buf, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return lowerHint.endsWith(".msi") ? "OLE/MSI" : "OLE"
  }
  if (buf[0] === 0x23 && buf[1] === 0x21) return "shell script"
  return "unknown"
}

// ---------------------------------------------------------------------------
// Executable header parsers (bounds-safe, never throw)
// ---------------------------------------------------------------------------

export interface SectionInfo {
  name: string
  rawOffset: number
  rawSize: number
  entropy?: number
  virtualAddress?: number
  virtualSize?: number
}

export interface PeInfo {
  arch: string
  bits: number
  endian: "little"
  type: string
  sections: SectionInfo[]
  imports: string[]
  dotnet: boolean
  subsystem?: string
  dll: boolean
}

const PE_MACHINES: Record<number, string> = {
  0x014c: "x86",
  0x8664: "x64",
  0xaa64: "ARM64",
  0x01c0: "ARM",
  0x01c4: "ARM",
  0x0200: "IA64",
}

const PE_SUBSYSTEMS: Record<number, string> = {
  1: "native",
  2: "Windows GUI",
  3: "Windows CUI",
  7: "POSIX CUI",
  9: "Windows CE",
  10: "EFI application",
  11: "EFI boot service driver",
  12: "EFI runtime driver",
  14: "Xbox",
  16: "Windows boot application",
}

const PE_ENTROPY_SECTION_CAP = 1024 * 1024
const PE_ENTROPY_GLOBAL_BUDGET = 4 * 1024 * 1024

function parsePeSections(buf: Buffer, tableOffset: number, sectionCount: number): SectionInfo[] {
  const sections: SectionInfo[] = []
  const limit = Math.min(sectionCount, 96)
  const seenRanges = new Map<string, number | undefined>()
  let entropyBudget = PE_ENTROPY_GLOBAL_BUDGET
  for (let i = 0; i < limit; i++) {
    const off = tableOffset + i * 40
    if (!inBounds(buf, off, 40)) break
    const rawName = buf.toString("latin1", off, off + 8)
    const name = rawName.replace(/\0.*$/, "").trim() || `section_${i}`
    const virtualSize = u32(buf, off + 8, "le") ?? 0
    const virtualAddress = u32(buf, off + 12, "le") ?? 0
    const rawSize = u32(buf, off + 16, "le") ?? 0
    const rawOffset = u32(buf, off + 20, "le") ?? 0
    let entropy: number | undefined
    if (rawOffset < buf.length && rawSize > 0) {
      const end = Math.min(buf.length, rawOffset + rawSize)
      if (end > rawOffset) {
        const rangeKey = `${rawOffset}:${end}`
        if (seenRanges.has(rangeKey)) {
          entropy = seenRanges.get(rangeKey)
        } else if (entropyBudget > 0) {
          // Cap bytes per section and globally so overlapping/crafted sections cannot blow up CPU.
          const sampleLength = Math.min(end - rawOffset, PE_ENTROPY_SECTION_CAP, entropyBudget)
          entropy = shannonEntropy(buf.subarray(rawOffset, rawOffset + sampleLength))
          entropyBudget -= sampleLength
          seenRanges.set(rangeKey, entropy)
        } else {
          seenRanges.set(rangeKey, undefined)
        }
      }
    }
    sections.push({ name, rawOffset, rawSize, entropy, virtualAddress, virtualSize })
  }
  return sections
}

function rvaToOffset(rva: number, sections: SectionInfo[]): number | undefined {
  for (const section of sections) {
    const va = section.virtualAddress ?? 0
    const span = Math.max(section.virtualSize ?? 0, section.rawSize ?? 0)
    if (rva >= va && rva < va + span) {
      return section.rawOffset + (rva - va)
    }
  }
  return undefined
}

function parsePeImports(buf: Buffer, sections: SectionInfo[], importRva: number): string[] {
  const out: string[] = []
  if (!importRva) return out
  const base = rvaToOffset(importRva, sections)
  if (base === undefined) return out
  const seen = new Set<string>()
  for (let i = 0; i < 64; i++) {
    const desc = base + i * 20
    if (!inBounds(buf, desc, 20)) break
    const originalFirstThunk = u32(buf, desc, "le") ?? 0
    const nameRva = u32(buf, desc + 12, "le") ?? 0
    const firstThunk = u32(buf, desc + 16, "le") ?? 0
    if (!originalFirstThunk && !nameRva && !firstThunk) break
    if (nameRva) {
      const nameOffset = rvaToOffset(nameRva, sections)
      const name = nameOffset !== undefined ? readCString(buf, nameOffset, 128) : undefined
      if (name && !seen.has(name)) {
        seen.add(name)
        out.push(name)
        if (out.length >= 64) break
      }
    }
  }
  return out
}

export function inspectPe(buf: Buffer): PeInfo | null {
  if (!buf || buf.length < 2 || buf[0] !== 0x4d || buf[1] !== 0x5a) return null
  const header = readPeOffsets(buf)
  if (!header) return null
  const isPe32Plus = header.magic === 0x20b
  const isPe32 = header.magic === 0x10b
  const bits = isPe32Plus ? 64 : isPe32 ? 32 : 0
  const type = isPe32Plus ? "PE32+" : isPe32 ? "PE32" : "PE"
  const arch = PE_MACHINES[header.machine] ?? "unknown"
  const subsystemNum = u16(buf, header.optionalOffset + 68, "le")
  const subsystem = subsystemNum !== undefined ? PE_SUBSYSTEMS[subsystemNum] ?? `#${subsystemNum}` : undefined
  const dll = (header.characteristics & 0x2000) !== 0
  const dotnetInfo = peDotnetInfo(buf)
  const sectionTableOffset = header.optionalOffset + header.sizeOfOptionalHeader
  const sections =
    header.numberOfSections > 0 && inBounds(buf, sectionTableOffset, 40)
      ? parsePeSections(buf, sectionTableOffset, header.numberOfSections)
      : []
  const imports = dotnetInfo.importRva ? parsePeImports(buf, sections, dotnetInfo.importRva) : []
  return { arch, bits, endian: "little", type, sections, imports, dotnet: dotnetInfo.dotnet, subsystem, dll }
}

export interface ElfInfo {
  arch: string
  bits: number
  endian: "little" | "big"
  type: string
  machine: string
  machineId: number
  class: string
  entry: string
}

const ELF_MACHINES: Record<number, string> = {
  3: "x86",
  8: "MIPS",
  20: "PowerPC",
  21: "PowerPC",
  40: "ARM",
  62: "x64",
  183: "ARM64",
  243: "RISC-V",
}

const ELF_TYPES: Record<number, string> = {
  1: "relocatable",
  2: "executable",
  3: "shared",
  4: "core",
}

export function inspectElf(buf: Buffer): ElfInfo | null {
  if (!buf || !matchesAt(buf, 0, [0x7f, 0x45, 0x4c, 0x46])) return null
  const cls = buf.length > 4 ? buf[4] : undefined
  const data = buf.length > 5 ? buf[5] : undefined
  const bits = cls === 2 ? 64 : cls === 1 ? 32 : 0
  const endian: "little" | "big" = data === 2 ? "big" : "little"
  const ord = endian === "big" ? "be" : "le"
  const typeNum = u16(buf, 16, ord)
  const machineNum = u16(buf, 18, ord) ?? 0
  const arch = ELF_MACHINES[machineNum] ?? (machineNum ? `machine-${machineNum}` : "unknown")
  const entry = bits === 64 ? u64hex(buf, 24, ord) : u32(buf, 24, ord) !== undefined ? `0x${(u32(buf, 24, ord) as number).toString(16)}` : undefined
  return {
    arch,
    bits,
    endian,
    type: typeNum !== undefined ? ELF_TYPES[typeNum] ?? `type-${typeNum}` : "unknown",
    machine: arch,
    machineId: machineNum,
    class: cls === 2 ? "ELF64" : cls === 1 ? "ELF32" : "ELF",
    entry: entry ?? "0x0",
  }
}

export interface MachOInfo {
  arch: string
  bits: number
  endian: "little" | "big"
  type: string
  cputype: number
  filetype: number
  magic: string
}

const MACHO_CPUS: Record<number, string> = {
  7: "x86",
  0x01000007: "x64",
  12: "ARM",
  0x0100000c: "ARM64",
  18: "PowerPC",
  0x01000012: "PowerPC64",
}

const MACHO_FILETYPES: Record<number, string> = {
  1: "object",
  2: "executable",
  4: "core",
  6: "dylib",
  8: "bundle",
  9: "dylib_stub",
}

export function inspectMachO(buf: Buffer): MachOInfo | null {
  if (!buf || buf.length < 4) return null
  const magicLe = u32(buf, 0, "le")
  if (magicLe === undefined) return null
  let bits = 0
  let endian: "little" | "big" = "little"
  let ord: "le" | "be" = "le"
  let magic = "0x0"
  if (magicLe === 0xfeedfacf) {
    bits = 64
    magic = "0xFEEDFACF"
  } else if (magicLe === 0xfeedface) {
    bits = 32
    magic = "0xFEEDFACE"
  } else if (magicLe === 0xcffaedfe) {
    bits = 64
    endian = "big"
    ord = "be"
    magic = "0xCFFAEDFE"
  } else if (magicLe === 0xcefaedfe) {
    bits = 32
    endian = "big"
    ord = "be"
    magic = "0xCEFAEDFE"
  } else if (magicLe === 0xbebafeca) {
    const nfat = u32(buf, 4, "be")
    if (nfat !== undefined && nfat >= 45) return null // Java class
    return { arch: "fat", bits: 0, endian: "big", type: "fat", cputype: 0, filetype: 0, magic: "0xCAFEBABE" }
  } else {
    return null
  }
  const cputype = u32(buf, 4, ord) ?? 0
  const filetype = u32(buf, 12, ord) ?? 0
  const arch = MACHO_CPUS[cputype] ?? "unknown"
  return {
    arch,
    bits,
    endian,
    type: MACHO_FILETYPES[filetype] ?? `filetype-${filetype}`,
    cputype,
    filetype,
    magic,
  }
}

export interface EntropyProfile {
  overall: number
  windowSize: number
  windows: number
  highEntropyWindows: number
  maxWindowEntropy: number
  suspicious: boolean
}

export function shannonEntropy(buf: Buffer): number {
  if (!buf || buf.length === 0) return 0
  const counts = new Array<number>(256).fill(0)
  for (let i = 0; i < buf.length; i++) counts[buf[i]]++
  let entropy = 0
  for (const count of counts) {
    if (count === 0) continue
    const p = count / buf.length
    entropy -= p * Math.log2(p)
  }
  return entropy
}

export const HIGH_ENTROPY_THRESHOLD = 7.2

export function entropyProfile(buf: Buffer, windowSize = 4096): EntropyProfile {
  const overall = shannonEntropy(buf)
  const size = Math.max(1, Math.trunc(windowSize))
  if (!buf || buf.length === 0) {
    return { overall: 0, windowSize: size, windows: 0, highEntropyWindows: 0, maxWindowEntropy: 0, suspicious: false }
  }
  let windows = 0
  let highEntropyWindows = 0
  let maxWindowEntropy = 0
  for (let offset = 0; offset < buf.length; offset += size) {
    const slice = buf.subarray(offset, Math.min(buf.length, offset + size))
    if (slice.length === 0) break
    const entropy = shannonEntropy(slice)
    windows++
    if (entropy > maxWindowEntropy) maxWindowEntropy = entropy
    if (entropy >= HIGH_ENTROPY_THRESHOLD && slice.length >= 256) highEntropyWindows++
  }
  const suspicious = overall >= HIGH_ENTROPY_THRESHOLD && highEntropyWindows > 0
  return { overall, windowSize: size, windows, highEntropyWindows, maxWindowEntropy, suspicious }
}

// ---------------------------------------------------------------------------
// Strings + secret redaction
// ---------------------------------------------------------------------------

export interface ExtractStringsOptions {
  minLength?: number
  maxLength?: number
  maxAscii?: number
  maxUtf16?: number
  redact?: boolean
}

export interface ExtractedStrings {
  ascii: string[]
  utf16: string[]
  totalAscii: number
  totalUtf16: number
  truncated: boolean
  redacted: number
}

interface RedactionRule {
  kind: string
  pattern: RegExp
  keepPrefix?: boolean
  /** Optional predicate: return false to leave the match untouched. */
  accept?: (match: string, prefix: string) => boolean
  /** Optional custom replacement using the first capture group. */
  render?: (match: string, prefix: string) => string
}

const REDACTION_RULES: RedactionRule[] = [
  {
    kind: "private-key",
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  },
  { kind: "private-key", pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g },
  { kind: "github-token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/g },
  { kind: "aws-access-key", pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: "slack-token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { kind: "google-api-key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "openai-style-key", pattern: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/g },
  { kind: "jwt", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  {
    kind: "aws-secret-key",
    pattern: /((?:aws_)?secret[_-]?access[_-]?key["']?\s*[:=]\s*["']?)[A-Za-z0-9/+=]{16,}/gi,
    keepPrefix: true,
  },
  {
    kind: "authorization",
    pattern: /((?:proxy-)?authorization["']?\s*[:=]\s*["']?(?:bearer|basic)\s+)[A-Za-z0-9._~+/=-]{8,}/gi,
    keepPrefix: true,
  },
  {
    kind: "authorization",
    pattern: /\b(bearer\s+)[A-Za-z0-9._~+/-]{16,}={0,2}/gi,
    keepPrefix: true,
  },
  {
    kind: "credentials",
    pattern: /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi,
    render: (_match, prefix) => `${prefix}[REDACTED:credentials]@`,
  },
  {
    kind: "api-key",
    pattern: /((?:x-api-key|api-key|apikey)["']?\s*[:=]\s*["']?)[A-Za-z0-9._-]{8,}/gi,
    keepPrefix: true,
  },
  {
    kind: "credential",
    pattern: /((?:api[_-]?key|secret|password|passwd|pwd|token|client[_-]?secret|access[_-]?token)["']?\s*[:=]\s*["']?)[^\s"']{8,}/gi,
    keepPrefix: true,
  },
  {
    kind: "base64",
    pattern: /[A-Za-z0-9+/]{40,}={0,2}/g,
    accept: (match) => {
      if (/^[0-9a-fA-F]+$/.test(match)) return false // plain hex hashes are not secrets
      if (!/[A-Za-z0-9]/.test(match)) return false
      const hasUpper = /[A-Z]/.test(match)
      const hasLower = /[a-z]/.test(match)
      const hasDigit = /[0-9]/.test(match)
      const hasSymbol = /[+/=]/.test(match)
      return (hasUpper && hasLower && hasDigit) || hasSymbol
    },
  },
]

export function redactSecrets(text: string): { text: string; count: number } {
  let output = text
  let count = 0
  for (const rule of REDACTION_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags)
    output = output.replace(re, (match: string, ...args: unknown[]) => {
      const prefix = typeof args[0] === "string" ? args[0] : ""
      if (match.includes("[REDACTED:")) return match
      if (rule.accept && !rule.accept(match, prefix)) return match
      count++
      if (rule.render) return rule.render(match, prefix)
      if (rule.keepPrefix && prefix) return `${prefix}[REDACTED:${rule.kind}]`
      return `[REDACTED:${rule.kind}]`
    })
  }
  return { text: output, count }
}

function isPrintableAscii(byte: number): boolean {
  return byte >= 0x20 && byte <= 0x7e
}

const PEM_BEGIN_PATTERN = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/
const PEM_END_PATTERN = /-----END [A-Z0-9 ]*PRIVATE KEY-----/
const PRE_REDACT_READ_LIMIT = 4096

export function extractStrings(buf: Buffer, opts: ExtractStringsOptions = {}): ExtractedStrings {
  const minLength = Math.max(1, opts.minLength ?? 5)
  const maxLength = Math.max(minLength, opts.maxLength ?? 300)
  const maxAscii = Math.max(0, opts.maxAscii ?? 80)
  const maxUtf16 = Math.max(0, opts.maxUtf16 ?? 40)
  const shouldRedact = opts.redact !== false
  const ascii: string[] = []
  const utf16: string[] = []
  let totalAscii = 0
  let totalUtf16 = 0
  let redacted = 0
  const asciiPem = { active: false }
  const utf16Pem = { active: false }

  const push = (target: string[], raw: string, pemState: { active: boolean }): string => {
    let value = raw
    if (shouldRedact) {
      if (pemState.active) {
        if (PEM_END_PATTERN.test(raw)) pemState.active = false
        value = "[REDACTED:private-key-body]"
        redacted++
      } else {
        const beginsPem = PEM_BEGIN_PATTERN.test(raw)
        const endsPem = PEM_END_PATTERN.test(raw)
        const result = redactSecrets(raw)
        value = result.text
        redacted += result.count
        if (beginsPem && !endsPem) pemState.active = true
      }
    }
    if (value.length > maxLength) value = value.slice(0, maxLength)
    target.push(value)
    return value
  }

  if (buf && buf.length > 0) {
    // ASCII printable runs. Read up to a pre-redaction window so secrets crossing
    // the output maxLength boundary are still redacted before truncation.
    let i = 0
    while (i < buf.length) {
      if (!isPrintableAscii(buf[i])) {
        i++
        continue
      }
      let j = i
      while (j < buf.length && isPrintableAscii(buf[j])) j++
      const runLength = j - i
      if (runLength >= minLength) {
        totalAscii++
        if (ascii.length < maxAscii) {
          const text = buf.toString("latin1", i, i + Math.min(runLength, PRE_REDACT_READ_LIMIT))
          push(ascii, text, asciiPem)
        }
      }
      i = j
    }

    // UTF-16LE printable runs (printable byte followed by 0x00)
    let k = 0
    while (k + 1 < buf.length) {
      if (!isPrintableAscii(buf[k]) || buf[k + 1] !== 0) {
        k++
        continue
      }
      let m = k
      let chars = ""
      while (m + 1 < buf.length && isPrintableAscii(buf[m]) && buf[m + 1] === 0) {
        if (chars.length < PRE_REDACT_READ_LIMIT) chars += String.fromCharCode(buf[m])
        m += 2
      }
      const runLength = (m - k) / 2
      if (runLength >= minLength) {
        totalUtf16++
        if (utf16.length < maxUtf16) push(utf16, chars, utf16Pem)
      }
      k = m > k ? m : k + 1
    }
  }

  return {
    ascii,
    utf16,
    totalAscii,
    totalUtf16,
    truncated: totalAscii > ascii.length || totalUtf16 > utf16.length,
    redacted,
  }
}

// ---------------------------------------------------------------------------
// Packing / runtime markers
// ---------------------------------------------------------------------------

function latin1Sample(buf: Buffer, maxHead = 4 * 1024 * 1024, maxTail = 1024 * 1024): string {
  if (!buf || buf.length <= maxHead) return (buf || Buffer.alloc(0)).toString("latin1")
  return buf.subarray(0, maxHead).toString("latin1") + "\n" + buf.subarray(buf.length - maxTail).toString("latin1")
}

const MARKER_RULES: Array<{ marker: string; test: (text: string) => boolean }> = [
  { marker: "packer:upx", test: (t) => t.includes("upx!") || t.includes("upx0") || t.includes("upx1") },
  { marker: "runtime:.net", test: (t) => t.includes("mscoree.dll") || t.includes("bsjb") || t.includes("system.private.corelib") },
  { marker: "runtime:go", test: (t) => t.includes("go build id:") || t.includes("runtime.main") || t.includes("golang.org/") },
  { marker: "runtime:rust", test: (t) => t.includes("rustc/") || t.includes("panicked at") || t.includes("rust_begin_unwind") || t.includes("core::panicking") },
  { marker: "framework:electron", test: (t) => t.includes("electron.asar") || t.includes("electron_run_as_node") || t.includes("node_modules/electron") || /(?:^|[^a-z0-9])electron(?:[^a-z0-9]|$)/.test(t) },
  { marker: "framework:pyinstaller", test: (t) => t.includes("pyinstaller") || t.includes("pyz-00") || t.includes("pyi-runtime-tmpdir") || t.includes("pyiboot") },
  { marker: "framework:java", test: (t) => t.includes("java/lang/") || t.includes("ljava/lang/") || t.includes("jar:file:") },
  { marker: "protector:themida", test: (t) => t.includes("themida") || t.includes("winlicense") || t.includes(".themida") },
  { marker: "protector:vmprotect", test: (t) => t.includes("vmprotect") || t.includes(".vmp0") || t.includes(".vmp1") },
  { marker: "packer:aspack", test: (t) => t.includes("aspack") || t.includes(".aspack") },
]

export function detectMarkers(buf: Buffer, strings?: string[]): string[] {
  const combined = [latin1Sample(buf || Buffer.alloc(0)).toLowerCase(), ...(strings || []).map((s) => s.toLowerCase())].join("\n")
  const markers: string[] = []
  for (const rule of MARKER_RULES) {
    if (rule.test(combined)) markers.push(rule.marker)
  }
  return markers
}

// ---------------------------------------------------------------------------
// Triage
// ---------------------------------------------------------------------------

export interface TriageResult {
  name?: string
  path?: string
  size: number
  sha256: string
  format: string
  arch?: string
  bits?: number
  endian?: string
  subsystem?: string
  dll?: boolean
  dotnet?: boolean
  type?: string
  sections?: SectionInfo[]
  imports?: string[]
  entropy: number
  highEntropyWindows: number
  markers: string[]
  stringSummary: string
  strings: { ascii: string[]; utf16: string[]; truncated: boolean }
}

export function triageBuffer(buf: Buffer, opts: { name?: string; maxStrings?: number } = {}): TriageResult {
  const data = buf || Buffer.alloc(0)
  const sha256 = crypto.createHash("sha256").update(data).digest("hex")
  const name = opts.name
  const format = identifyFormat(data, name)
  const profile = entropyProfile(data)
  const maxStrings =
    typeof opts.maxStrings === "number" && Number.isFinite(opts.maxStrings)
      ? Math.min(500, Math.max(1, Math.trunc(opts.maxStrings)))
      : undefined
  const extracted = extractStrings(data, {
    maxAscii: maxStrings ?? 80,
    maxUtf16: maxStrings !== undefined ? Math.max(10, Math.ceil(maxStrings / 2)) : 40,
  })

  let arch: string | undefined
  let bits: number | undefined
  let endian: string | undefined
  let subsystem: string | undefined
  let dll: boolean | undefined
  let dotnet: boolean | undefined
  let type: string | undefined
  let sections: SectionInfo[] | undefined
  let imports: string[] | undefined

  if (format === "PE" || format === "PE/.NET") {
    const pe = inspectPe(data)
    if (pe) {
      arch = pe.arch
      bits = pe.bits
      endian = pe.endian
      subsystem = pe.subsystem
      dll = pe.dll
      dotnet = pe.dotnet
      type = pe.type
      sections = pe.sections
      imports = pe.imports
    }
  } else if (format === "ELF") {
    const elf = inspectElf(data)
    if (elf) {
      arch = elf.arch
      bits = elf.bits
      endian = elf.endian
      type = elf.type
    }
  } else if (format === "Mach-O") {
    const macho = inspectMachO(data)
    if (macho) {
      arch = macho.arch
      bits = macho.bits
      endian = macho.endian
      type = macho.type
    }
  }

  const markerSet = new Set(detectMarkers(data, [...extracted.ascii, ...extracted.utf16]))
  if (dotnet || format === "PE/.NET") markerSet.add("runtime:.net")
  const markers = [...markerSet].sort()

  const stringSummary =
    `ASCII ${extracted.ascii.length}/${extracted.totalAscii}, UTF-16LE ${extracted.utf16.length}/${extracted.totalUtf16}` +
    (extracted.truncated ? " (truncated)" : "") +
    (extracted.redacted > 0 ? `, ${extracted.redacted} secret(s) redacted` : "")

  return {
    name,
    size: data.length,
    sha256,
    format,
    arch,
    bits,
    endian,
    subsystem,
    dll,
    dotnet,
    type,
    sections,
    imports,
    entropy: profile.overall,
    highEntropyWindows: profile.highEntropyWindows,
    markers,
    stringSummary,
    strings: { ascii: extracted.ascii, utf16: extracted.utf16, truncated: extracted.truncated },
  }
}

const MAX_TRIAGE_BYTES = 256 * 1024 * 1024

export function triageFile(filePath: string, opts: { maxStrings?: number } = {}): TriageResult {
  let fd: number | null = null
  try {
    try {
      fd = fs.openSync(filePath, "r")
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      if (err.code === "EISDIR") {
        throw new Error(`Target "${filePath}" is a directory; provide a path to a regular file`)
      }
      throw new Error(`Cannot access target "${filePath}": ${err.message}`)
    }
    let stat: fs.Stats
    try {
      stat = fs.fstatSync(fd)
    } catch (error) {
      throw new Error(`Cannot access target "${filePath}": ${(error as Error).message}`)
    }
    if (stat.isDirectory()) throw new Error(`Target "${filePath}" is a directory; provide a path to a regular file`)
    if (!stat.isFile()) throw new Error(`Target "${filePath}" is not a regular file`)
    if (stat.size > MAX_TRIAGE_BYTES) {
      throw new Error(`Target is too large (${formatBytes(stat.size)}); triage is capped at ${formatBytes(MAX_TRIAGE_BYTES)}`)
    }
    // Read exactly the fstat size from the already-open descriptor (avoids path TOCTOU).
    const size = stat.size
    const data = Buffer.alloc(size)
    let offset = 0
    while (offset < size) {
      const read = fs.readSync(fd, data, offset, size - offset, offset)
      if (read <= 0) break
      offset += read
    }
    const actual = offset === size ? data : data.subarray(0, offset)
    const result = triageBuffer(actual, { name: path.basename(filePath), maxStrings: opts.maxStrings })
    return { ...result, path: path.resolve(filePath) }
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd)
      } catch {
        // ignore close failures
      }
    }
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return `${bytes} B`
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes
  let index = -1
  do {
    value /= 1024
    index++
  } while (value >= 1024 && index < units.length - 1)
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[index]}`
}

function truncateText(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

export function formatTriageReport(result: TriageResult): string {
  const lines: string[] = [
    `# Binary triage — ${result.name || result.path || "(buffer)"}`,
    "Static, read-only analysis — no execution occurred.",
    "",
    "## Artifact",
    `- Name: ${result.name || "(none)"}`,
  ]
  if (result.path) lines.push(`- Path: ${result.path}`)
  lines.push(
    `- Size: ${result.size} bytes (${formatBytes(result.size)})`,
    `- SHA-256: ${result.sha256}`,
    "",
    "## Format",
    `- Format: ${result.format}`,
  )
  if (result.arch || result.bits) {
    lines.push(
      `- Architecture: ${result.arch || "unknown"}${result.bits ? `, ${result.bits}-bit` : ""}${result.endian ? `, ${result.endian}-endian` : ""}`,
    )
  }
  if (result.type) lines.push(`- Type: ${result.type}`)
  if (result.subsystem) lines.push(`- Subsystem: ${result.subsystem}`)
  if (result.dll !== undefined) lines.push(`- DLL: ${result.dll ? "yes" : "no"}`)
  if (result.dotnet !== undefined) lines.push(`- .NET CLR: ${result.dotnet ? "yes" : "no"}`)

  if (result.sections && result.sections.length > 0) {
    lines.push("", "## Sections", "| Name | Raw offset | Raw size | Entropy |", "| --- | --- | --- | --- |")
    for (const section of result.sections) {
      const entropy = section.entropy !== undefined ? section.entropy.toFixed(2) : "-"
      lines.push(
        `| ${section.name} | 0x${(section.rawOffset >>> 0).toString(16)} | ${section.rawSize} | ${entropy} |`,
      )
    }
  }

  if (result.imports && result.imports.length > 0) {
    lines.push("", "## Imports")
    for (const dll of result.imports.slice(0, 64)) lines.push(`- ${dll}`)
  }

  const suspicious = result.entropy >= HIGH_ENTROPY_THRESHOLD || result.highEntropyWindows > 0
  lines.push(
    "",
    "## Packing / entropy",
    `- Overall entropy: ${result.entropy.toFixed(3)} / 8.00`,
    `- High-entropy windows (>= ${HIGH_ENTROPY_THRESHOLD}): ${result.highEntropyWindows}`,
    `- Packing/encryption suspicion: ${suspicious ? "elevated — possible packing or encryption" : "low"}`,
    `- Markers: ${result.markers.length > 0 ? result.markers.join(", ") : "(none)"}`,
  )

  lines.push("", "## Strings (redacted excerpts)", `- Summary: ${result.stringSummary}`)
  if (result.strings.ascii.length === 0 && result.strings.utf16.length === 0) {
    lines.push("- (no printable strings extracted)")
  } else {
    if (result.strings.ascii.length > 0) {
      lines.push("- ASCII:")
      for (const text of result.strings.ascii.slice(0, 25)) lines.push(`    ${truncateText(text, 160)}`)
    }
    if (result.strings.utf16.length > 0) {
      lines.push("- UTF-16LE:")
      for (const text of result.strings.utf16.slice(0, 15)) lines.push(`    ${truncateText(text, 160)}`)
    }
  }

  lines.push(
    "",
    "## Next steps",
    "- Create an isolated copy with `ocm_re_workspace` before any dynamic tooling; static triage never executed the artifact.",
    "- Decompile/disassemble the isolated copy with Ghidra (`analyzeHeadless`) or rizin/radare2.",
    "- Dynamic analysis: x64dbg/WinDbg (Windows), gdb/lldb (Linux/macOS), Frida for instrumentation, tshark/mitmproxy for authorized traffic.",
    "- Use the installed RE CLIs listed by `ocm_re_tools` (java, jadx, apktool, binwalk, unblob, yara, capa, upx, ilspycmd, dotnet, wasm2wat).",
    "- Only analyze artifacts you own or are explicitly authorized to reverse engineer; run untrusted samples in an isolated VM/sandbox.",
  )
  return lines.join("\n")
}

// ---------------------------------------------------------------------------
// Isolated workspace
// ---------------------------------------------------------------------------

export interface WorkspaceResult {
  workspace: string
  copyPath: string
  manifestPath: string
  sha256: string
  size: number
  caseName: string
}

export interface WorkspaceManifest {
  case: string
  originalPath: string
  copyName: string
  sha256: string
  size: number
  copiedAt: string
  format?: string
}

const MAX_WORKSPACE_COPY_BYTES = 512 * 1024 * 1024
const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i

function sanitizeCaseName(raw: string): string {
  let cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80)
  if (WINDOWS_RESERVED_NAME.test(cleaned)) cleaned = `case-${cleaned}`.slice(0, 80)
  return cleaned || "case"
}

function lstatIfExists(target: string): fs.Stats | null {
  try {
    return fs.lstatSync(target)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}

function ensureWorkspaceDirectorySegment(dir: string, label: string): void {
  const existing = lstatIfExists(dir)
  if (existing) {
    if (existing.isSymbolicLink()) throw new Error(`${label} "${dir}" must not be a symbolic link`)
    if (!existing.isDirectory()) throw new Error(`${label} "${dir}" is not a directory`)
    return
  }
  try {
    fs.mkdirSync(dir) // non-recursive: parent must already exist
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw new Error(`Cannot create ${label.toLowerCase()} "${dir}": ${(error as Error).message}`)
    }
  }
  const created = lstatIfExists(dir)
  if (!created) throw new Error(`Cannot create ${label.toLowerCase()} "${dir}"`)
  if (created.isSymbolicLink()) throw new Error(`${label} "${dir}" must not be a symbolic link`)
  if (!created.isDirectory()) throw new Error(`${label} "${dir}" is not a directory`)
}

function prepareWorkspaceRoot(cwd: string): string {
  const resolvedCwd = path.resolve(cwd)
  const configured = process.env.OCM_RE_ROOT
  if (configured && configured.trim()) {
    const root = path.resolve(resolvedCwd, configured)
    const existing = lstatIfExists(root)
    if (existing) {
      if (existing.isSymbolicLink()) throw new Error(`Workspace root "${root}" must not be a symbolic link`)
      if (!existing.isDirectory()) throw new Error(`Workspace root "${root}" is not a directory`)
      return root
    }
    try {
      fs.mkdirSync(root, { recursive: true })
    } catch (error) {
      throw new Error(`Cannot create workspace root "${root}": ${(error as Error).message}`)
    }
    const created = lstatIfExists(root)
    if (!created || created.isSymbolicLink() || !created.isDirectory()) {
      throw new Error(`Workspace root "${root}" must be a real directory`)
    }
    return root
  }
  const ocmDir = path.join(resolvedCwd, ".ocm")
  const reDir = path.join(ocmDir, "re")
  if (!isPathInsideDirectory(resolvedCwd, ocmDir) || !isPathInsideDirectory(resolvedCwd, reDir)) {
    throw new Error("Default workspace root must stay inside the project directory")
  }
  ensureWorkspaceDirectorySegment(ocmDir, "Workspace directory")
  ensureWorkspaceDirectorySegment(reDir, "Workspace root")
  return reDir
}

function sha256FileSync(filePath: string): string {
  const hash = crypto.createHash("sha256")
  const fd = fs.openSync(filePath, "r")
  try {
    const chunk = Buffer.alloc(1024 * 1024)
    let read = 0
    while ((read = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) {
      hash.update(chunk.subarray(0, read))
    }
  } finally {
    fs.closeSync(fd)
  }
  return hash.digest("hex")
}

function readHeadSync(filePath: string, maxBytes: number): Buffer {
  const fd = fs.openSync(filePath, "r")
  try {
    const buffer = Buffer.alloc(maxBytes)
    const read = fs.readSync(fd, buffer, 0, maxBytes, 0)
    return buffer.subarray(0, read)
  } finally {
    fs.closeSync(fd)
  }
}

function allocateWorkspace(root: string, base: string): { caseName: string; workspace: string } {
  for (let n = 1; n < 10000; n++) {
    const caseName = n === 1 ? base : `${base}-${n}`
    const workspace = path.join(root, caseName)
    try {
      fs.mkdirSync(workspace) // atomic, non-recursive allocation
      return { caseName, workspace }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue
      throw new Error(`Could not allocate workspace "${workspace}": ${(error as Error).message}`)
    }
  }
  throw new Error(`Could not allocate a unique workspace for case "${base}"`)
}

export function createWorkspace(cwd: string, targetPath: string, caseName?: string): WorkspaceResult {
  if (!targetPath || !targetPath.trim()) throw new Error("Missing required target path")
  const resolvedTarget = path.resolve(cwd, targetPath)
  let stat: fs.Stats
  try {
    stat = fs.statSync(resolvedTarget)
  } catch (error) {
    throw new Error(`Target not found: ${resolvedTarget} (${(error as Error).message})`)
  }
  if (stat.isDirectory()) throw new Error(`Target "${resolvedTarget}" is a directory; provide a regular file to copy`)
  if (!stat.isFile()) throw new Error(`Target "${resolvedTarget}" is not a regular file`)
  if (stat.size > MAX_WORKSPACE_COPY_BYTES) {
    throw new Error(
      `Target is too large (${formatBytes(stat.size)}); workspace copies are capped at ${formatBytes(MAX_WORKSPACE_COPY_BYTES)}`,
    )
  }

  const root = prepareWorkspaceRoot(cwd)
  const base = sanitizeCaseName(caseName && caseName.trim() ? caseName : path.basename(resolvedTarget))
  const { caseName: finalCase, workspace } = allocateWorkspace(root, base)

  const manifestPath = path.join(workspace, "manifest.json")
  let copyName = path.basename(resolvedTarget)
  if (copyName.toLowerCase() === "manifest.json") copyName = `artifact-${copyName}`
  let copyPath = path.join(workspace, copyName)
  if (copyPath.toLowerCase() === manifestPath.toLowerCase()) {
    copyName = `artifact-${copyName}`
    copyPath = path.join(workspace, copyName)
  }

  try {
    fs.copyFileSync(resolvedTarget, copyPath)
  } catch (error) {
    throw new Error(`Cannot copy target into workspace: ${(error as Error).message}`)
  }
  const copyStat = fs.statSync(copyPath)
  if (copyStat.size > MAX_WORKSPACE_COPY_BYTES) {
    fs.rmSync(workspace, { recursive: true, force: true })
    throw new Error(
      `Copied artifact is too large (${formatBytes(copyStat.size)}); workspace copies are capped at ${formatBytes(MAX_WORKSPACE_COPY_BYTES)}`,
    )
  }
  const sha256 = sha256FileSync(copyPath)
  const size = copyStat.size
  const copiedAt = new Date().toISOString()
  const format = identifyFormat(readHeadSync(copyPath, 128 * 1024), copyName)
  const manifest: WorkspaceManifest = {
    case: finalCase,
    originalPath: resolvedTarget,
    copyName,
    sha256,
    size,
    copiedAt,
    format,
  }
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")

  return { workspace, copyPath, manifestPath, sha256, size, caseName: finalCase }
}

export function formatWorkspaceResult(result: WorkspaceResult): string {
  return [
    "# RE workspace created",
    `- Case: ${result.caseName}`,
    `- Workspace: ${result.workspace}`,
    `- Isolated copy: ${result.copyPath}`,
    `- Manifest: ${result.manifestPath}`,
    `- SHA-256: ${result.sha256}`,
    `- Size: ${result.size} bytes (${formatBytes(result.size)})`,
    "",
    "The original file was not modified. Work only on the isolated copy and only with explicit authorization.",
  ].join("\n")
}
