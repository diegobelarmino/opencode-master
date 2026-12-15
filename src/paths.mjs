import os from "node:os"
import path from "node:path"
import fs from "node:fs"
import { fileURLToPath } from "node:url"

export const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)))

export function resolveScope(scope, projectDir = process.cwd()) {
  const resolvedScope = scope || "global"
  if (resolvedScope !== "global" && resolvedScope !== "project") {
    throw new Error(`Invalid scope "${resolvedScope}". Use "global" or "project".`)
  }
  if (resolvedScope === "global") {
    const configRoot = path.join(os.homedir(), ".config", "opencode")
    return {
      scope: "global",
      root: configRoot,
      configFile: pickConfigFile(configRoot),
      manifestFile: path.join(configRoot, ".ocm-manifest.json"),
      agentsMdFile: path.join(configRoot, "AGENTS.md"),
      projectDir: null,
    }
  }
  const project = path.resolve(projectDir)
  const root = path.join(project, ".opencode")
  return {
    scope: "project",
    root,
    configFile: pickConfigFile(project),
    manifestFile: path.join(root, ".ocm-manifest.json"),
    agentsMdFile: path.join(project, "AGENTS.md"),
    projectDir: project,
  }
}

function pickConfigFile(dir) {
  for (const name of ["opencode.jsonc", "opencode.json"]) {
    const candidate = path.join(dir, name)
    if (fs.existsSync(candidate)) return candidate
  }
  return path.join(dir, "opencode.jsonc")
}

export function sourceRoot() {
  return PACKAGE_ROOT
}
