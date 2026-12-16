import test from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  REVERSE_TOOL_CATALOG,
  createWorkspace,
  detectMarkers,
  entropyProfile,
  extractStrings,
  formatBytes,
  formatReverseTools,
  formatTriageReport,
  formatWorkspaceResult,
  identifyFormat,
  inspectElf,
  inspectMachO,
  inspectPe,
  isPathInsideDirectory,
  parseTrustedWhereOutput,
  redactSecrets,
  shannonEntropy,
  triageBuffer,
  triageFile,
} from "../.opencode/plugins/ocm-re/lib.ts"

function tempDir(t, prefix = "ocm-re-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function buildPe({ dotnet = true } = {}) {
  const buf = Buffer.alloc(0x400)
  buf.write("MZ", 0, "latin1")
  buf.writeUInt32LE(0x40, 0x3c) // e_lfanew
  buf.write("PE\0\0", 0x40, "latin1")
  const coff = 0x44
  buf.writeUInt16LE(0x8664, coff) // machine = x64
  buf.writeUInt16LE(1, coff + 2) // numberOfSections
  buf.writeUInt16LE(0xf0, coff + 16) // sizeOfOptionalHeader (PE32+)
  buf.writeUInt16LE(0x0022, coff + 18) // characteristics
  const opt = coff + 20
  buf.writeUInt16LE(0x20b, opt) // PE32+
  buf.writeUInt16LE(3, opt + 68) // subsystem = Windows CUI
  buf.writeUInt32LE(16, opt + 108) // numberOfRvaAndSizes
  const dirs = opt + 112
  if (dotnet) {
    buf.writeUInt32LE(0x2000, dirs + 14 * 8) // CLR runtime header RVA
    buf.writeUInt32LE(0x48, dirs + 14 * 8 + 4) // CLR runtime header size
  }
  const table = opt + 0xf0
  buf.write(".text", table, "latin1")
  buf.writeUInt32LE(0x200, table + 8) // virtualSize
  buf.writeUInt32LE(0x1000, table + 12) // virtualAddress
  buf.writeUInt32LE(0x200, table + 16) // sizeOfRawData
  buf.writeUInt32LE(0x200, table + 20) // pointerToRawData
  buf.write("hello from section data", 0x200, "latin1")
  return buf
}

test("identifyFormat recognizes common magic formats", () => {
  const elf = Buffer.alloc(64)
  elf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0)
  assert.equal(identifyFormat(elf), "ELF")

  const pe = buildPe({ dotnet: true })
  assert.equal(identifyFormat(pe), "PE/.NET")
  assert.equal(identifyFormat(buildPe({ dotnet: false })), "PE")

  const zipHead = Buffer.from([0x50, 0x4b, 0x03, 0x04])
  assert.equal(identifyFormat(Buffer.concat([zipHead, Buffer.alloc(8), Buffer.from("AndroidManifest.xml\0classes.dex")])), "APK")
  assert.equal(identifyFormat(Buffer.concat([zipHead, Buffer.alloc(8), Buffer.from("META-INF/MANIFEST.MF")])), "JAR")
  assert.equal(identifyFormat(Buffer.concat([zipHead, Buffer.alloc(8), Buffer.from("some/file.txt")])), "ZIP")

  assert.equal(identifyFormat(Buffer.from("%PDF-1.7\n1 0 obj\n")), "PDF")
  assert.equal(identifyFormat(Buffer.from("SQLite format 3\0rest")), "SQLite")
  assert.equal(identifyFormat(Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0, 0, 0])), "WASM")

  const macho = Buffer.alloc(32)
  macho.writeUInt32LE(0xfeedfacf, 0)
  assert.equal(identifyFormat(macho), "Mach-O")

  const javaClass = Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x34])
  assert.equal(identifyFormat(javaClass), "Java class")

  assert.equal(identifyFormat(Buffer.from("#!/bin/sh\necho hi\n")), "shell script")
  assert.equal(identifyFormat(Buffer.alloc(0)), "unknown")
  assert.equal(identifyFormat(Buffer.from([0x01, 0x02, 0x03, 0x04, 0x05])), "unknown")
})

test("inspectElf / inspectMachO parse basic headers safely", () => {
  const elf = Buffer.alloc(64)
  elf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0)
  elf.writeUInt16LE(2, 16) // executable
  elf.writeUInt16LE(62, 18) // x86_64
  elf.writeBigUInt64LE(0x401000n, 24)
  const elfInfo = inspectElf(elf)
  assert.ok(elfInfo)
  assert.equal(elfInfo.arch, "x64")
  assert.equal(elfInfo.bits, 64)
  assert.equal(elfInfo.endian, "little")
  assert.equal(elfInfo.type, "executable")
  assert.equal(elfInfo.entry, "0x401000")

  const macho = Buffer.alloc(32)
  macho.writeUInt32LE(0xfeedfacf, 0) // 64-bit LE magic
  macho.writeUInt32LE(0x01000007, 4) // CPU_TYPE_X86_64
  macho.writeUInt32LE(2, 12) // MH_EXECUTE
  const machoInfo = inspectMachO(macho)
  assert.ok(machoInfo)
  assert.equal(machoInfo.arch, "x64")
  assert.equal(machoInfo.bits, 64)
  assert.equal(machoInfo.endian, "little")
  assert.equal(machoInfo.type, "executable")

  // Truncated / malformed buffers must not throw.
  assert.doesNotThrow(() => inspectElf(Buffer.from([0x7f, 0x45])))
  assert.doesNotThrow(() => inspectMachO(Buffer.from([0xcf, 0xfa])))
  assert.equal(inspectElf(Buffer.from([0x00, 0x01])), null)
  assert.equal(inspectMachO(Buffer.from([0x00, 0x01, 0x02, 0x03])), null)
})

test("inspectPe parses sections, arch, subsystem, dotnet and is bounds-safe", () => {
  const pe = buildPe({ dotnet: true })
  const info = inspectPe(pe)
  assert.ok(info)
  assert.equal(info.arch, "x64")
  assert.equal(info.bits, 64)
  assert.equal(info.type, "PE32+")
  assert.equal(info.endian, "little")
  assert.equal(info.dotnet, true)
  assert.equal(info.subsystem, "Windows CUI")
  assert.equal(info.dll, false)
  assert.equal(info.sections.length, 1)
  assert.equal(info.sections[0].name, ".text")
  assert.equal(info.sections[0].rawOffset, 0x200)
  assert.equal(info.sections[0].rawSize, 0x200)
  assert.equal(typeof info.sections[0].entropy, "number")
  assert.ok(info.sections[0].entropy >= 0 && info.sections[0].entropy <= 8)

  // Truncated PE (header only, no optional header / sections) must not throw.
  const truncated = pe.subarray(0, 0x50)
  assert.doesNotThrow(() => inspectPe(truncated))
  const partial = inspectPe(truncated)
  assert.ok(partial)
  assert.equal(partial.sections.length, 0)
  assert.equal(partial.dotnet, false)

  // Non-PE and tiny buffers return null safely.
  assert.equal(inspectPe(Buffer.from([0x4d, 0x5a])), null)
  assert.equal(inspectPe(Buffer.alloc(0)), null)
  assert.equal(inspectPe(Buffer.from("not a pe file")), null)
})

test("entropy helpers detect high-entropy data", () => {
  assert.equal(shannonEntropy(Buffer.alloc(0)), 0)
  assert.equal(shannonEntropy(Buffer.alloc(1024)), 0)
  const random = crypto.randomBytes(8192)
  assert.ok(shannonEntropy(random) > 7)
  const profile = entropyProfile(random, 1024)
  assert.ok(profile.highEntropyWindows > 0)
  assert.ok(profile.overall > 7)
  assert.ok(profile.suspicious)
  const zeros = entropyProfile(Buffer.alloc(4096))
  assert.equal(zeros.highEntropyWindows, 0)
  assert.equal(zeros.suspicious, false)
})

test("extractStrings extracts ASCII/UTF-16, caps output and redacts secrets", () => {
  const secretPwd = "supersecreto12345"
  const ghToken = "ghp_" + "A".repeat(36)
  const payload = Buffer.concat([
    Buffer.from(`hello world sample\npassword = "${secretPwd}"\ntoken=${ghToken}\n-----BEGIN PRIVATE KEY-----\n`, "latin1"),
    Buffer.from("utf sixteen sample text", "utf16le"),
  ])
  const extracted = extractStrings(payload)
  assert.ok(extracted.ascii.some((s) => s.includes("hello world sample")))
  assert.ok(extracted.utf16.some((s) => s.includes("utf sixteen")))
  assert.ok(!JSON.stringify(extracted).includes(secretPwd))
  assert.ok(!JSON.stringify(extracted).includes(ghToken))
  assert.ok(JSON.stringify(extracted).includes("[REDACTED:credential]"))
  assert.ok(JSON.stringify(extracted).includes("[REDACTED:github-token]"))
  assert.ok(JSON.stringify(extracted).includes("[REDACTED:private-key]"))
  assert.ok(extracted.redacted >= 3)

  const many = Array.from({ length: 120 }, () => "abcdef\0\0").join("")
  const capped = extractStrings(Buffer.from(many, "latin1"))
  assert.equal(capped.ascii.length, 80)
  assert.equal(capped.totalAscii, 120)
  assert.equal(capped.truncated, true)
})

test("detectMarkers finds packers and runtimes", () => {
  const upx = detectMarkers(Buffer.from("UPX! UPX0 UPX1"))
  assert.ok(upx.includes("packer:upx"))
  const go = detectMarkers(Buffer.from("Go build ID: abc123"))
  assert.ok(go.includes("runtime:go"))
  const rust = detectMarkers(Buffer.from("panicked at src/main.rs rustc/1.80"))
  assert.ok(rust.includes("runtime:rust"))
  const protect = detectMarkers(Buffer.from(".vmp0 .vmp1 VMProtect"))
  assert.ok(protect.includes("protector:vmprotect"))
  assert.deepEqual(detectMarkers(Buffer.from("nothing interesting here")), [])
})

test("triageBuffer computes hash, markers, strings and redacts secrets", () => {
  const secret = "hunter2secretvalue"
  const payload = Buffer.from(
    [
      "hello triage sample",
      `password = "${secret}"`,
      "Go build ID: abc123",
      "UPX!",
      "electron app.asar",
    ].join("\n"),
    "latin1",
  )
  const result = triageBuffer(payload, { name: "sample.bin" })
  assert.equal(result.name, "sample.bin")
  assert.equal(result.size, payload.length)
  assert.equal(result.sha256, crypto.createHash("sha256").update(payload).digest("hex"))
  assert.equal(result.format, "unknown")
  assert.ok(result.entropy > 0 && result.entropy <= 8)
  assert.ok(result.markers.includes("runtime:go"))
  assert.ok(result.markers.includes("packer:upx"))
  assert.ok(result.markers.includes("framework:electron"))
  assert.ok(result.strings.ascii.some((s) => s.includes("hello triage sample")))
  assert.ok(result.stringSummary.includes("ASCII"))
  assert.ok(!JSON.stringify(result).includes(secret))
  assert.ok(JSON.stringify(result).includes("[REDACTED:"))

  const peResult = triageBuffer(buildPe({ dotnet: true }), { name: "demo.exe" })
  assert.equal(peResult.format, "PE/.NET")
  assert.equal(peResult.arch, "x64")
  assert.equal(peResult.bits, 64)
  assert.equal(peResult.dotnet, true)
  assert.equal(peResult.sections.length, 1)
  assert.ok(peResult.markers.includes("runtime:.net"))
})

test("triageFile reads a file and rejects directories", (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, "artifact.bin")
  const bytes = buildPe({ dotnet: false })
  fs.writeFileSync(file, bytes)
  const result = triageFile(file)
  assert.equal(result.name, "artifact.bin")
  assert.equal(result.path, path.resolve(file))
  assert.equal(result.size, bytes.length)
  assert.equal(result.format, "PE")
  assert.throws(() => triageFile(dir), /directory/i)
  assert.throws(() => triageFile(path.join(dir, "missing.bin")), /Cannot access target/i)
})

test("formatTriageReport includes key headings and next steps", () => {
  const result = triageBuffer(buildPe({ dotnet: true }), { name: "demo.exe" })
  const report = formatTriageReport(result)
  for (const heading of [
    "# Binary triage",
    "## Artifact",
    "## Format",
    "## Sections",
    "## Packing / entropy",
    "## Strings (redacted excerpts)",
    "## Next steps",
  ]) {
    assert.ok(report.includes(heading), `missing heading ${heading}`)
  }
  assert.ok(report.includes(result.sha256))
  assert.ok(report.match(/no execution occurred/i))
  assert.ok(report.match(/isolated/i))
  assert.ok(report.includes("| .text |"))
  assert.ok(formatBytes(0) === "0 B")
  assert.ok(formatBytes(2048).includes("KB"))
})

test("createWorkspace copies the file with manifest and does not mutate the original", (t) => {
  const dir = tempDir(t)
  const originalRoot = process.env.OCM_RE_ROOT
  delete process.env.OCM_RE_ROOT
  t.after(() => {
    if (originalRoot === undefined) delete process.env.OCM_RE_ROOT
    else process.env.OCM_RE_ROOT = originalRoot
  })

  const original = path.join(dir, "sample.bin")
  const bytes = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(10), Buffer.from("original-bytes-stay")])
  fs.writeFileSync(original, bytes)

  const result = createWorkspace(dir, "sample.bin", "My Case")
  assert.equal(result.caseName, "my-case")
  assert.equal(result.workspace, path.join(dir, ".ocm", "re", "my-case"))
  assert.equal(result.copyPath, path.join(result.workspace, "sample.bin"))
  assert.equal(result.manifestPath, path.join(result.workspace, "manifest.json"))
  assert.equal(result.sha256, crypto.createHash("sha256").update(bytes).digest("hex"))
  assert.equal(result.size, bytes.length)
  assert.ok(fs.existsSync(result.copyPath))
  assert.deepEqual(fs.readFileSync(result.copyPath), bytes)
  assert.equal(fs.readFileSync(original).toString("latin1"), bytes.toString("latin1"))

  const manifest = JSON.parse(fs.readFileSync(result.manifestPath, "utf8"))
  assert.equal(manifest.case, "my-case")
  assert.equal(manifest.originalPath, path.resolve(original))
  assert.equal(manifest.copyName, "sample.bin")
  assert.equal(manifest.sha256, result.sha256)
  assert.equal(manifest.size, bytes.length)
  assert.equal(typeof manifest.copiedAt, "string")
  assert.ok(Number.isFinite(Date.parse(manifest.copiedAt)))

  const formatted = formatWorkspaceResult(result)
  assert.ok(formatted.includes(result.workspace))
  assert.ok(formatted.includes(result.sha256))

  // Second call with the same case gets a unique suffix and leaves the first intact.
  const second = createWorkspace(dir, "sample.bin", "My Case")
  assert.equal(second.caseName, "my-case-2")
  assert.notEqual(second.workspace, result.workspace)
  assert.ok(fs.existsSync(result.copyPath))
  assert.ok(fs.existsSync(second.copyPath))

  // Directory targets and missing targets are rejected.
  assert.throws(() => createWorkspace(dir, ".", "bad"), /regular file|directory/i)
  assert.throws(() => createWorkspace(dir, "missing.bin", "bad"), /not found/i)
})

test("REVERSE_TOOL_CATALOG entries are complete and formatReverseTools renders rows", () => {
  assert.ok(Array.isArray(REVERSE_TOOL_CATALOG))
  assert.ok(REVERSE_TOOL_CATALOG.length >= 20)
  for (const entry of REVERSE_TOOL_CATALOG) {
    assert.equal(typeof entry.name, "string")
    assert.ok(entry.name.length > 0)
    assert.ok(entry.purpose.length > 0)
    assert.ok(entry.hint.length > 0)
  }
  const names = REVERSE_TOOL_CATALOG.map((entry) => entry.name)
  for (const required of ["java", "analyzeHeadless", "rizin", "radare2", "frida", "jadx", "apktool", "binwalk", "yara", "capa", "upx", "dotnet", "wasm2wat"]) {
    assert.ok(names.includes(required), `missing RE tool ${required}`)
  }
  const output = formatReverseTools([
    { name: "gdb", purpose: "Debugger", hint: "apt install gdb", available: true, version: "GNU gdb 14.1" },
    { name: "rizin", purpose: "RE framework", hint: "https://rizin.re", available: false },
  ])
  assert.ok(output.includes("OK gdb (GNU gdb 14.1) — Debugger"))
  assert.ok(output.includes("-- rizin — RE framework — install: https://rizin.re"))
})

test("trusted where parsing rejects project-local executables and accepts external PATH paths", (t) => {
  const dir = tempDir(t)
  const localCmd = path.join(dir, "java.cmd")
  const localExe = path.join(dir, "frida.exe")
  fs.writeFileSync(localCmd, "@echo hijacked\r\n")
  fs.writeFileSync(localExe, "fake exe bytes")

  assert.equal(isPathInsideDirectory(dir, localCmd), true)
  assert.equal(isPathInsideDirectory(dir, path.join(dir, "sub", "tool.exe")), true)
  assert.equal(isPathInsideDirectory(dir, path.join(dir, "..", path.basename(dir), "sub", "tool.exe")), true)
  assert.equal(isPathInsideDirectory(dir, path.dirname(dir)), false)
  assert.equal(isPathInsideDirectory(dir, process.execPath), false)

  const whereOutput = [
    `"${localCmd}"`,
    localExe,
    process.execPath,
    "java.cmd",
    path.join(dir, "missing.exe"),
    dir,
  ].join("\r\n")
  const trusted = parseTrustedWhereOutput(whereOutput, dir)
  assert.ok(trusted.includes(process.execPath))
  assert.ok(!trusted.includes(localCmd))
  assert.ok(!trusted.includes(localExe))
  assert.ok(!trusted.includes("java.cmd"))
  assert.ok(!trusted.includes(dir))
  assert.ok(!trusted.some((entry) => isPathInsideDirectory(dir, entry)))

  const unrelatedCwd = path.join(path.parse(dir).root, "ocm-not-a-real-cwd")
  const tmpDirOutput = [localCmd, localExe, dir].join("\r\n")
  assert.deepEqual(parseTrustedWhereOutput(tmpDirOutput, unrelatedCwd), [])
})

test("extractStrings redacts PEM blocks, bearer tokens, URI credentials, AWS secrets and keeps hex hashes", () => {
  const pemLine1 = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7"
  const pemLine2 = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY1234567890abcd"
  const bearer = "abcDEF1234567890tokenvalue"
  const awsSecret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
  const apiKey = "ABC123xyz789secretkey"
  const hexHash = "a".repeat(64)
  const payload = [
    "-----BEGIN RSA PRIVATE KEY-----",
    pemLine1,
    pemLine2,
    "-----END RSA PRIVATE KEY-----",
    `Authorization: Bearer ${bearer}`,
    "postgres://user:pass@host/db",
    `aws_secret_access_key=${awsSecret}`,
    `x-api-key: ${apiKey}`,
    `sha256: ${hexHash}`,
  ].join("\n")
  const extracted = extractStrings(Buffer.from(payload, "latin1"))
  const serialized = JSON.stringify(extracted)
  assert.ok(!serialized.includes(pemLine1), "PEM body line 1 leaked")
  assert.ok(!serialized.includes(pemLine2), "PEM body line 2 leaked")
  assert.ok(serialized.includes("[REDACTED:private-key]"))
  assert.ok(serialized.includes("[REDACTED:private-key-body]"))
  assert.ok(!serialized.includes(bearer), "bearer token leaked")
  assert.ok(serialized.includes("Bearer [REDACTED:authorization]"))
  assert.ok(!serialized.includes("user:pass"), "URI credentials leaked")
  assert.ok(serialized.includes("postgres://[REDACTED:credentials]@host/db"))
  assert.ok(!serialized.includes(awsSecret), "AWS secret leaked")
  assert.ok(serialized.includes("aws_secret_access_key=[REDACTED:aws-secret-key]"))
  assert.ok(!serialized.includes(apiKey), "x-api-key value leaked")
  assert.ok(serialized.includes("x-api-key: [REDACTED:api-key]"))
  assert.ok(serialized.includes(hexHash), "plain hex hash must stay intact")
  assert.ok(extracted.redacted >= 6)

  // Complete PEM block in a single string is redacted as a whole.
  const inlinePem = redactSecrets(`-----BEGIN PRIVATE KEY-----\n${pemLine1}\n-----END PRIVATE KEY-----`)
  assert.ok(!inlinePem.text.includes(pemLine1))
  assert.ok(inlinePem.text.includes("[REDACTED:private-key]"))

  // Long base64 blob without a PEM header is still caught.
  const blob = "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9wcXJzdHV2d3h5ejAxMjM0NTY3ODk="
  const blobExtracted = extractStrings(Buffer.from(`key=${blob}`, "latin1"))
  const blobSerialized = JSON.stringify(blobExtracted)
  assert.ok(!blobSerialized.includes(blob))
  assert.ok(blobSerialized.includes("[REDACTED:base64]"))

  // Secrets after the maxLength boundary are redacted before truncation.
  const longLine = `${"x".repeat(280)} password = "supersecretvalue123"`
  const truncated = extractStrings(Buffer.from(longLine, "latin1"), { maxLength: 300 })
  assert.ok(!JSON.stringify(truncated).includes("supersecretvalue123"))
})

test("inspectPe caps entropy work for overlapping crafted sections", () => {
  const sectionCount = 90
  const size = 2 * 1024 * 1024
  const buf = crypto.randomBytes(size)
  buf.write("MZ", 0, "latin1")
  buf.writeUInt32LE(0x40, 0x3c)
  buf.write("PE\0\0", 0x40, "latin1")
  const coff = 0x44
  buf.writeUInt16LE(0x8664, coff)
  buf.writeUInt16LE(sectionCount, coff + 2)
  buf.writeUInt16LE(0xf0, coff + 16)
  buf.writeUInt16LE(0x0022, coff + 18)
  const opt = coff + 20
  buf.writeUInt16LE(0x20b, opt)
  buf.writeUInt16LE(3, opt + 68)
  buf.writeUInt32LE(16, opt + 108)
  const table = opt + 0xf0
  buf.fill(0, opt + 112, table) // clear data directories set by the random buffer
  for (let i = 0; i < sectionCount; i++) {
    const off = table + i * 40
    buf.write(`sect${i}`.slice(0, 8), off, "latin1")
    buf.writeUInt32LE(size - 0x1000, off + 8)
    buf.writeUInt32LE(0x1000, off + 12)
    buf.writeUInt32LE(size - 0x1000, off + 16)
    buf.writeUInt32LE(0x1000, off + 20)
  }
  const start = Date.now()
  const info = inspectPe(buf)
  const elapsed = Date.now() - start
  assert.ok(info)
  assert.equal(info.sections.length, sectionCount)
  for (const section of info.sections) assert.equal(typeof section.entropy, "number")
  assert.ok(elapsed < 3000, `inspectPe took ${elapsed}ms`)

  const triageStart = Date.now()
  const triage = triageBuffer(buf, { name: "overlap.exe", maxStrings: 10 })
  const triageElapsed = Date.now() - triageStart
  assert.equal(triage.format, "PE")
  assert.equal(triage.sections.length, sectionCount)
  assert.ok(triageElapsed < 5000, `triageBuffer took ${triageElapsed}ms`)
})

test("createWorkspace avoids manifest.json copy collision", (t) => {
  const dir = tempDir(t)
  const originalRoot = process.env.OCM_RE_ROOT
  delete process.env.OCM_RE_ROOT
  t.after(() => {
    if (originalRoot === undefined) delete process.env.OCM_RE_ROOT
    else process.env.OCM_RE_ROOT = originalRoot
  })

  const bytes = Buffer.from('{"this":"is the artifact, not the manifest"}\n', "utf8")
  fs.writeFileSync(path.join(dir, "manifest.json"), bytes)
  const result = createWorkspace(dir, "manifest.json", "manifest-case")
  assert.notEqual(result.copyPath.toLowerCase(), result.manifestPath.toLowerCase())
  assert.equal(path.basename(result.copyPath), "artifact-manifest.json")
  assert.deepEqual(fs.readFileSync(result.copyPath), bytes)
  const manifest = JSON.parse(fs.readFileSync(result.manifestPath, "utf8"))
  assert.equal(manifest.copyName, "artifact-manifest.json")
  assert.equal(manifest.sha256, crypto.createHash("sha256").update(bytes).digest("hex"))
  assert.equal(manifest.size, bytes.length)
  assert.equal(result.sha256, manifest.sha256)
  assert.equal(result.size, bytes.length)
})

test("createWorkspace resolves relative OCM_RE_ROOT against cwd and sanitizes reserved names", (t) => {
  const dir = tempDir(t)
  const originalRoot = process.env.OCM_RE_ROOT
  process.env.OCM_RE_ROOT = "custom-re"
  t.after(() => {
    if (originalRoot === undefined) delete process.env.OCM_RE_ROOT
    else process.env.OCM_RE_ROOT = originalRoot
  })

  fs.writeFileSync(path.join(dir, "artifact.bin"), Buffer.from("data"))
  const result = createWorkspace(dir, "artifact.bin", "con")
  assert.equal(result.caseName, "case-con")
  assert.equal(result.workspace, path.join(dir, "custom-re", "case-con"))
  assert.ok(result.workspace.startsWith(dir))
  assert.deepEqual(fs.readFileSync(result.copyPath), Buffer.from("data"))
})

test("createWorkspace rejects symlinked workspace roots", (t) => {
  const dir = tempDir(t)
  const outside = tempDir(t, "ocm-re-outside-")
  const originalRoot = process.env.OCM_RE_ROOT
  delete process.env.OCM_RE_ROOT
  t.after(() => {
    if (originalRoot === undefined) delete process.env.OCM_RE_ROOT
    else process.env.OCM_RE_ROOT = originalRoot
  })

  fs.writeFileSync(path.join(dir, "sample.bin"), Buffer.from("data"))
  fs.mkdirSync(path.join(dir, ".ocm"))
  const linkType = process.platform === "win32" ? "junction" : "dir"
  try {
    fs.symlinkSync(outside, path.join(dir, ".ocm", "re"), linkType)
  } catch (error) {
    if (["EPERM", "EACCES", "ENOSYS", "ENOTSUP"].includes(error.code)) {
      t.skip(`symlink not permitted on this platform: ${error.code}`)
      return
    }
    throw error
  }
  assert.throws(() => createWorkspace(dir, "sample.bin", "case"), /symbolic link/i)
  assert.deepEqual(fs.readdirSync(outside), [])

  process.env.OCM_RE_ROOT = path.join(dir, ".ocm", "re")
  assert.throws(() => createWorkspace(dir, "sample.bin", "case"), /symbolic link/i)

  const dir2 = tempDir(t)
  fs.writeFileSync(path.join(dir2, "sample.bin"), Buffer.from("data"))
  fs.symlinkSync(outside, path.join(dir2, ".ocm"), linkType)
  delete process.env.OCM_RE_ROOT
  assert.throws(() => createWorkspace(dir2, "sample.bin", "case"), /symbolic link/i)
  assert.deepEqual(fs.readdirSync(outside), [])
})

test("triageBuffer ignores non-finite maxStrings and clamps finite values", () => {
  const payload = Buffer.from("hello triage sample\nanother string here\n", "latin1")
  const nan = triageBuffer(payload, { maxStrings: NaN })
  assert.ok(nan.strings.ascii.some((s) => s.includes("hello triage sample")))
  const infinity = triageBuffer(payload, { maxStrings: Infinity })
  assert.ok(infinity.strings.ascii.length > 0)
  const many = Array.from({ length: 600 }, (_, i) => `str${i}xx`).join("\0")
  const clamped = triageBuffer(Buffer.from(many, "latin1"), { maxStrings: 9999 })
  assert.equal(clamped.strings.ascii.length, 500)
})

test("triageFile validates size and directory targets", (t) => {
  const dir = tempDir(t)
  const big = path.join(dir, "huge.bin")
  const fd = fs.openSync(big, "w")
  try {
    fs.ftruncateSync(fd, 256 * 1024 * 1024 + 1)
  } finally {
    fs.closeSync(fd)
  }
  assert.throws(() => triageFile(big), /too large/i)
  assert.throws(() => triageFile(dir), /directory/i)
})

test("identifyFormat distinguishes CDEX and DEX magics", () => {
  assert.equal(identifyFormat(Buffer.from("cdex001\0rest", "latin1")), "CDEX")
  assert.equal(identifyFormat(Buffer.from("dex\n035\0", "latin1")), "DEX")
})
