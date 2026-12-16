import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

export function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex")
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

export function readText(file) {
  return fs.readFileSync(file, "utf8")
}

export function writeText(file, text) {
  ensureDir(path.dirname(file))
  fs.writeFileSync(file, text, "utf8")
}

export function exists(file) {
  return fs.existsSync(file)
}

export function removeFile(file) {
  fs.rmSync(file, { force: true })
}

export function listFilesRecursive(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFilesRecursive(full))
    else if (entry.isFile()) out.push(full)
  }
  return out.sort()
}

export function isNpxInvocation(scriptPath = process.argv[1]) {
  if (!scriptPath) return false
  const normalized = String(scriptPath).replace(/\\/g, "/")
  return normalized.split("/").includes("_npx")
}

export function toPosix(p) {
  return p.split(path.sep).join("/")
}

export function pruneEmptyDirs(dir, stopAt) {
  let current = dir
  const stop = path.resolve(stopAt)
  while (path.resolve(current).startsWith(stop) && path.resolve(current) !== stop) {
    try {
      if (!fs.existsSync(current)) break
      if (fs.readdirSync(current).length > 0) break
      fs.rmdirSync(current)
    } catch {
      break
    }
    current = path.dirname(current)
  }
}

const useColor = !process.env.NO_COLOR && process.stdout.isTTY

function paint(code, text) {
  return useColor ? `\x1b[${code}m${text}\x1b[0m` : text
}

export const color = {
  bold: (t) => paint("1", t),
  dim: (t) => paint("2", t),
  green: (t) => paint("32", t),
  yellow: (t) => paint("33", t),
  red: (t) => paint("31", t),
  cyan: (t) => paint("36", t),
}

export function ok(t) {
  return color.green(`✓ ${t}`)
}
export function warn(t) {
  return color.yellow(`! ${t}`)
}
export function fail(t) {
  return color.red(`✗ ${t}`)
}
export function info(t) {
  return color.cyan(`• ${t}`)
}
