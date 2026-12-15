import fs from "node:fs"
import path from "node:path"
import { sourceRoot } from "./paths.mjs"
import { readText, writeText } from "./fs-utils.mjs"

const RULES_ROOT = () => path.join(sourceRoot(), "rules")

export function ruleMarkers(pack) {
  return {
    start: `<!-- OCM:RULES:${pack}:START -->`,
    end: `<!-- OCM:RULES:${pack}:END -->`,
  }
}

export function listRulePacks() {
  const root = RULES_ROOT()
  if (!fs.existsSync(root)) return []
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const dir = path.join(root, entry.name)
      const files = []
      const walk = (current) => {
        for (const item of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          const full = path.join(current, item.name)
          if (item.isDirectory()) walk(full)
          else if (item.isFile() && /\.(md|txt|mdc)$/i.test(item.name)) files.push(full)
        }
      }
      walk(dir)
      const bytes = files.reduce((sum, file) => sum + fs.statSync(file).size, 0)
      return { id: entry.name, files: files.length, bytes, root: dir }
    })
    .sort((a, b) => a.id.localeCompare(b.id))
}

export function buildRuleBlock(pack) {
  const entry = listRulePacks().find((p) => p.id === pack)
  if (!entry) throw new Error(`Unknown rules pack "${pack}". Available: ${listRulePacks().map((p) => p.id).join(", ")}`)
  const { start, end } = ruleMarkers(pack)
  const parts = []
  const walk = (dir) => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, item.name)
      if (item.isDirectory()) {
        walk(full)
        continue
      }
      if (!item.isFile() || !/\.(md|txt|mdc)$/i.test(item.name)) continue
      const rel = path.relative(entry.root, full).split(path.sep).join("/")
      const text = readText(full).trim()
      if (!text) continue
      parts.push(`<!-- source: rules/${pack}/${rel} -->\n\n${text}`)
    }
  }
  walk(entry.root)
  return [start, `## OCM Rules Pack: ${pack}`, "", ...parts, "", end].join("\n")
}

export function upsertRuleBlock(content, pack, block) {
  const { start, end } = ruleMarkers(pack)
  const startIndex = content.indexOf(start)
  const endIndex = content.indexOf(end)
  if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
    const next = `${content.slice(0, startIndex)}${block}${content.slice(endIndex + end.length)}`
    return { status: next === content ? "unchanged" : "update", text: next }
  }
  if (!content.trim()) return { status: "create", text: `${block}\n` }
  const sep = content.endsWith("\n") ? "\n" : "\n\n"
  return { status: "add", text: `${content}${sep}${block}\n` }
}

export function removeRuleBlock(content, pack) {
  const { start, end } = ruleMarkers(pack)
  const startIndex = content.indexOf(start)
  const endIndex = content.indexOf(end)
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) return content
  const before = content.slice(0, startIndex).replace(/\s+$/, "")
  const after = content.slice(endIndex + end.length).replace(/^\s+/, "")
  if (!before && !after) return ""
  return before && after ? `${before}\n\n${after}\n` : `${before || after}\n`
}

export function addRules(scopeInfo, manifest, packs, options = {}) {
  const available = new Set(listRulePacks().map((p) => p.id))
  const currentPacks = new Set(manifest.rules?.packs || [])
  const actions = []
  let content = fs.existsSync(scopeInfo.agentsMdFile) ? readText(scopeInfo.agentsMdFile) : ""
  let changed = false
  for (const pack of [...new Set(packs.map((p) => String(p).trim()).filter(Boolean))]) {
    if (!available.has(pack)) {
      throw new Error(`Unknown rules pack "${pack}". Available: ${[...available].join(", ")}`)
    }
    if (currentPacks.has(pack)) {
      actions.push({ type: "unchanged", rel: `rules:${pack}` })
      continue
    }
    const result = upsertRuleBlock(content, pack, buildRuleBlock(pack))
    content = result.text
    currentPacks.add(pack)
    changed = true
    actions.push({ type: result.status, rel: `rules:${pack}` })
  }
  if (changed && !options.dryRun) writeText(scopeInfo.agentsMdFile, content)
  if (currentPacks.size > 0) {
    manifest.rules = { path: scopeInfo.agentsMdFile, packs: [...currentPacks].sort() }
  }
  return { actions, changed, manifest }
}

export function removeRules(scopeInfo, manifest, packs, options = {}) {
  const currentPacks = new Set(manifest.rules?.packs || [])
  const actions = []
  const file = manifest.rules?.path || scopeInfo.agentsMdFile
  let content = fs.existsSync(file) ? readText(file) : ""
  let changed = false
  for (const pack of [...new Set(packs.map((p) => String(p).trim()).filter(Boolean))]) {
    if (!currentPacks.has(pack)) {
      actions.push({ type: "missing", rel: `rules:${pack}` })
      continue
    }
    const next = removeRuleBlock(content, pack)
    currentPacks.delete(pack)
    if (next !== content) {
      content = next
      changed = true
      actions.push({ type: "remove", rel: `rules:${pack}` })
    } else {
      actions.push({ type: "missing", rel: `rules:${pack}` })
    }
  }
  if (changed && !options.dryRun) {
    if (content.trim()) writeText(file, content)
    else fs.rmSync(file, { force: true })
  }
  if (currentPacks.size > 0) manifest.rules = { path: file, packs: [...currentPacks].sort() }
  else manifest.rules = null
  return { actions, changed, manifest }
}
