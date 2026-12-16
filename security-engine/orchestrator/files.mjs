/**
 * Small filesystem helpers shared by engine modules.
 */
import fs from "node:fs"
import path from "node:path"
import { sanitizeId, auditPaths } from "../store.mjs"

export function projectDir(paths, projectId) {
  return path.join(paths.projectsDir, sanitizeId(projectId, "projectId"))
}

export function projectFile(paths, projectId) {
  return path.join(projectDir(paths, projectId), "project.json")
}

export function auditFileExists(auditFile) {
  return fs.existsSync(auditFile) || fs.existsSync(`${auditFile}.bak`)
}

export function auditPathsFor(paths, auditId) {
  return auditPaths(paths, auditId)
}
