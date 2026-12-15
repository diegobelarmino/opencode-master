import { applyEdits, modify, parse } from "jsonc-parser"
import fs from "node:fs"
import { writeText } from "./fs-utils.mjs"

function formattingFor(text) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n"
  return { formattingOptions: { insertSpaces: true, tabSize: 2, eol } }
}

export function readConfig(file) {
  if (!fs.existsSync(file)) {
    return { exists: false, text: "", data: {} }
  }
  const text = fs.readFileSync(file, "utf8")
  const errors = []
  const data = parse(text, errors, { allowTrailingComma: true, disallowComments: false })
  if (errors.length > 0) {
    throw new Error(`Could not parse ${file}: JSONC syntax error near offset ${errors[0].offset}`)
  }
  return { exists: true, text, data: data && typeof data === "object" ? data : {} }
}

export function getPath(data, pathParts) {
  let current = data
  for (const key of pathParts) {
    if (current === null || typeof current !== "object" || !(key in current)) {
      return { exists: false, value: undefined }
    }
    current = current[key]
  }
  return { exists: true, value: current }
}

export function applySet(configState, pathParts, value) {
  const edits = modify(configState.text, pathParts, value, formattingFor(configState.text))
  configState.text = applyEdits(configState.text, edits)
}

export function applyDelete(configState, pathParts) {
  const edits = modify(configState.text, pathParts, undefined, formattingFor(configState.text))
  configState.text = applyEdits(configState.text, edits)
}

export function initialConfigText() {
  return `{\n  "$schema": "https://opencode.ai/config.json"\n}\n`
}

export function writeConfig(file, configState) {
  writeText(file, configState.text.endsWith("\n") ? configState.text : `${configState.text}\n`)
}

export function deepEqual(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false
    return a.every((item, i) => deepEqual(item, b[i]))
  }
  const aKeys = Object.keys(a).sort()
  const bKeys = Object.keys(b).sort()
  if (aKeys.length !== bKeys.length || aKeys.some((k, i) => k !== bKeys[i])) return false
  return aKeys.every((k) => deepEqual(a[k], b[k]))
}
