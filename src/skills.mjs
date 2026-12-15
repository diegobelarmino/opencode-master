import fs from "node:fs"
import path from "node:path"
import { CORE_SKILLS, MINIMAL_SKILLS } from "./constants.mjs"
import { parseFrontmatter } from "./catalog.mjs"
import { readText, sha256, writeText } from "./fs-utils.mjs"

export const SKILL_PROFILES = ["minimal", "core", "full"]

function frontmatterMatch(text) {
  return text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/)
}

export function isSkillHidden(content) {
  const match = frontmatterMatch(content)
  if (!match) return false
  const fm = match[1]
  return /^[ \t]+opencode\/autoinvoke:\s*false\s*$/m.test(fm) || /^disable-model-invocation:\s*true\s*$/m.test(fm)
}

export function setSkillVisibility(content, hidden) {
  const match = frontmatterMatch(content)
  if (!match) return { text: content, changed: false }
  const eol = content.includes("\r\n") ? "\r\n" : "\n"
  const lines = match[1].split(/\r?\n/)
  let changed = false
  if (hidden) {
    if (isSkillHidden(content)) return { text: content, changed: false }
    const metadataIndex = lines.findIndex((line) => /^metadata:\s*$/.test(line))
    if (metadataIndex !== -1) {
      lines.splice(metadataIndex + 1, 0, "  opencode/autoinvoke: false")
      changed = true
    } else {
      lines.push("metadata:", "  opencode/autoinvoke: false")
      changed = true
    }
  } else {
    // Remove autoinvoke entries inside metadata blocks and drop empty metadata blocks.
    const out = []
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^metadata:\s*$/.test(line)) {
        const children = []
        let j = i + 1
        while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === "")) {
          children.push(lines[j])
          j++
        }
        const remaining = children.filter((child) => !/^\s+opencode\/autoinvoke:\s*false\s*$/.test(child) && child.trim() !== "")
        if (remaining.length !== children.filter((c) => c.trim() !== "").length) changed = true
        if (remaining.length > 0) {
          out.push(line, ...children.filter((c) => !/^\s+opencode\/autoinvoke:\s*false\s*$/.test(c)))
        }
        i = j - 1
        continue
      }
      if (/^disable-model-invocation:\s*true\s*$/.test(line)) {
        changed = true
        continue
      }
      if (/^\s+opencode\/autoinvoke:\s*false\s*$/.test(line)) {
        changed = true
        continue
      }
      out.push(line)
    }
    lines.length = 0
    lines.push(...out)
    if (!changed) return { text: content, changed: false }
  }
  const fm = lines.join(eol).trim()
  const text = `---${eol}${fm}${eol}---${eol}${content.slice(match[0].length).replace(/^\r?\n/, "")}`
  return { text, changed }
}

export function desiredSkillHidden(id, profileName) {
  if (profileName === "full") return false
  if (profileName === "core") return !CORE_SKILLS.includes(id)
  if (profileName === "minimal") return !MINIMAL_SKILLS.includes(id)
  throw new Error(`Unknown skills profile "${profileName}". Use ${SKILL_PROFILES.join(", ")}.`)
}

export function listInstalledSkills(scopeInfo) {
  const skillsDir = path.join(scopeInfo.root, "skills")
  if (!fs.existsSync(skillsDir)) return []
  const rows = []
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue
    const file = path.join(skillsDir, entry.name, "SKILL.md")
    if (!fs.existsSync(file)) continue
    const content = readText(file)
    const { data } = parseFrontmatter(content)
    rows.push({
      id: entry.name,
      name: data.name || entry.name,
      description: data.description || "",
      hidden: isSkillHidden(content),
      origin: CORE_SKILLS.includes(entry.name) ? "ocm" : "ecc",
      path: file,
    })
  }
  return rows
}

function updateManifestHash(manifest, relPath, hash) {
  if (!manifest?.files) return
  const file = manifest.files.find((f) => f.path === relPath)
  if (file) file.sha256 = hash
}

export function applySkillsToSelection(scopeInfo, manifest, selectIds, shouldHide, options = {}) {
  const skills = listInstalledSkills(scopeInfo)
  const byId = new Map(skills.map((s) => [s.id, s]))
  const actions = []
  let changedCount = 0
  let visible = 0
  let hidden = 0
  const ids = selectIds ? [...new Set(selectIds)] : skills.map((s) => s.id)
  for (const id of ids) {
    const skill = byId.get(id)
    if (!skill) throw new Error(`Skill "${id}" is not installed in ${scopeInfo.scope} scope`)
    const content = readText(skill.path)
    const desired = typeof shouldHide === "function" ? shouldHide(id) : Boolean(shouldHide)
    const next = setSkillVisibility(content, desired)
    if (next.changed) {
      changedCount++
      actions.push({ type: "update", rel: `skills/${id}/SKILL.md`, hidden: desired })
      if (!options.dryRun) writeText(skill.path, next.text)
      updateManifestHash(manifest, `skills/${id}/SKILL.md`, sha256(next.text))
    }
    if (isSkillHidden(next.text)) hidden++
    else visible++
  }
  if (manifest) {
    if (!manifest.files) manifest.files = []
  }
  return { actions, changedCount, visible, hidden, manifest }
}

export function applySkillsProfile(scopeInfo, manifest, profileName, options = {}) {
  if (!SKILL_PROFILES.includes(profileName)) {
    throw new Error(`Unknown skills profile "${profileName}". Use ${SKILL_PROFILES.join(", ")}.`)
  }
  const result = applySkillsToSelection(
    scopeInfo,
    manifest,
    null,
    (id) => desiredSkillHidden(id, profileName),
    options,
  )
  if (manifest) manifest.skillsProfile = profileName
  return result
}

export function setSkillsEnabled(scopeInfo, manifest, ids, enabled, options = {}) {
  return applySkillsToSelection(scopeInfo, manifest, ids, () => !enabled, options)
}
