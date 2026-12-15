import fs from "node:fs"
import path from "node:path"
import { sourceRoot } from "./paths.mjs"
import { readText } from "./fs-utils.mjs"

export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  const data = {}
  if (!match) return { data, body: content }
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s/.test(line) || line.trim().startsWith("-")) continue
    const sep = line.indexOf(":")
    if (sep === -1) continue
    const key = line.slice(0, sep).trim()
    let value = line.slice(sep + 1).trim()
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value)
      } catch {
        value = value.slice(1, -1)
      }
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1)
    }
    data[key] = value
  }
  return { data, body: content.slice(match[0].length).trim() }
}

export function buildCatalog() {
  const source = sourceRoot()
  const agents = []
  const commands = []
  const skills = []

  const agentsDir = path.join(source, ".opencode", "agents")
  for (const name of fs.readdirSync(agentsDir).sort()) {
    if (!name.endsWith(".md")) continue
    const { data } = parseFrontmatter(readText(path.join(agentsDir, name)))
    agents.push({
      id: name.slice(0, -3),
      description: data.description || "",
      mode: data.mode || "subagent",
      model: data.model || "(inherits session)",
    })
  }

  const commandsDir = path.join(source, ".opencode", "commands")
  for (const name of fs.readdirSync(commandsDir).sort()) {
    if (!name.endsWith(".md")) continue
    const { data } = parseFrontmatter(readText(path.join(commandsDir, name)))
    commands.push({
      id: name.slice(0, -3),
      description: data.description || "",
      agent: data.agent || "",
      subagent: data.subagent === "true",
    })
  }

  const skillsDir = path.join(source, ".opencode", "skills")
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = path.join(skillsDir, entry.name, "SKILL.md")
    if (!fs.existsSync(file)) continue
    const { data } = parseFrontmatter(readText(file))
    skills.push({
      id: entry.name,
      name: data.name || entry.name,
      description: data.description || "",
    })
  }

  return { agents, commands, skills }
}
