/**
 * SecurityEngine: local engine instance bound to a data directory.
 */
import fs from "node:fs"
import path from "node:path"
import {
  resolveDataDir,
  storePaths,
  ensureDir,
  loadConfigFile,
  sanitizeId,
  newId,
  nowIso,
  writeJsonAtomic,
  readJsonFile,
  appendJsonl,
  readJsonl,
  EngineError,
  ValidationError,
  requireNonEmptyString,
  optionalString,
} from "../store.mjs"
import { checkScopeDecision, checkScopeResolved } from "../permissions/scope.mjs"
import { recordTrafficRecord } from "../traffic/recorder.mjs"
import { appendTrafficNode } from "../graph/exploration.mjs"
import { projectDir, projectFile, auditFileExists } from "./files.mjs"

export class SecurityEngine {
  constructor(options = {}) {
    this.options = options && typeof options === "object" ? options : {}
    this.dnsResolver = typeof this.options.dnsResolver === "function" ? this.options.dnsResolver : undefined
    this.dataDir = resolveDataDir(this.options)
    this.paths = storePaths(this.dataDir)
    ensureDir(this.paths.root)
    ensureDir(this.paths.configDir)
    ensureDir(this.paths.assetsDir)
    ensureDir(this.paths.projectsDir)
    ensureDir(this.paths.auditsDir)
    try {
      if (!fs.existsSync(this.paths.assetsFile)) fs.closeSync(fs.openSync(this.paths.assetsFile, "a"))
    } catch {
      // The assets file will be created on first append.
    }
    this.config = loadConfigFile(this.paths)
  }

  refreshConfig() {
    this.config = loadConfigFile(this.paths)
    return this.config
  }

  // ---- projects ----

  projectFileFor(projectId) {
    return projectFile(this.paths, projectId)
  }

  loadProjectOrNull(projectId) {
    const id = sanitizeId(projectId, "projectId")
    const file = this.projectFileFor(id)
    try {
      const value = readJsonFile(file, { fallback: null, label: "project" })
      if (!value || typeof value !== "object") return null
      if (value.projectId !== id) return null
      return value
    } catch {
      return null
    }
  }

  loadProject(projectId) {
    const project = this.loadProjectOrNull(projectId)
    if (!project) {
      throw new EngineError(`Project "${projectId}" was not found`, "NOT_FOUND")
    }
    return project
  }

  createProjectRecord({ projectId, name, description } = {}) {
    const id = projectId !== undefined && projectId !== null && projectId !== ""
      ? sanitizeId(projectId, "projectId")
      : newId("proj")
    const file = this.projectFileFor(id)
    if (fs.existsSync(file)) {
      throw new ValidationError(`Project "${id}" already exists`)
    }
    const projectName = requireNonEmptyString(name, "project name", { maxLength: 200 })
    const desc = optionalString(description, "description", { maxLength: 2000 }) || ""
    const now = nowIso()
    const project = {
      schemaVersion: 1,
      projectId: id,
      name: projectName,
      description: desc,
      createdAt: now,
      updatedAt: now,
    }
    ensureDir(projectDir(this.paths, id))
    writeJsonAtomic(file, project, { backup: true })
    return project
  }

  ensureProjectForAudit({ projectId, projectName, fallbackName }) {
    if (projectId !== undefined && projectId !== null && projectId !== "") {
      const id = sanitizeId(projectId, "projectId")
      const existing = this.loadProjectOrNull(id)
      if (existing) return existing
      return this.createProjectRecord({
        projectId: id,
        name: projectName || fallbackName,
        description: "Auto-created for security audit",
      })
    }
    return this.createProjectRecord({
      projectId: undefined,
      name: projectName || fallbackName,
      description: "Auto-created for security audit",
    })
  }

  listProjects() {
    let entries = []
    try {
      entries = fs.readdirSync(this.paths.projectsDir, { withFileTypes: true })
    } catch {
      return []
    }
    const projects = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      let id
      try {
        id = sanitizeId(entry.name, "projectId")
      } catch {
        continue
      }
      const project = this.loadProjectOrNull(id)
      if (project) projects.push(project)
    }
    return projects.sort(
      (a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.projectId).localeCompare(String(b.projectId)),
    )
  }

  // ---- audits ----

  auditPathsFor(auditId) {
    const id = sanitizeId(auditId, "auditId")
    const ap = auditPathsFromStore(this.paths, id)
    return { auditId: id, ap }
  }

  loadAudit(auditId) {
    const { auditId: id, ap } = this.auditPathsFor(auditId)
    if (!auditFileExists(ap.auditFile)) {
      throw new EngineError(`Audit "${id}" was not found`, "NOT_FOUND")
    }
    const audit = readJsonFile(ap.auditFile, { label: "audit" })
    if (!audit || typeof audit !== "object" || Array.isArray(audit)) {
      throw new EngineError(`Audit "${id}" is corrupt`, "STORAGE_CORRUPT")
    }
    if (!audit.auditId) audit.auditId = id
    if (audit.auditId !== id) {
      throw new EngineError(`Audit file id mismatch for "${id}"`, "STORAGE_CORRUPT")
    }
    return { audit, ap }
  }

  saveAudit(audit, ap) {
    audit.updatedAt = nowIso()
    writeJsonAtomic(ap.auditFile, audit, { backup: true })
    return audit
  }

  appendEvent(ap, auditId, type, context, data) {
    const principal = context && typeof context === "object" && context.principal ? context.principal : context
    const actor = principal && typeof principal === "object"
      ? {
          type: typeof principal.type === "string" ? principal.type : "unknown",
          ...(principal.id ? { id: String(principal.id) } : {}),
          ...(principal.agent ? { agent: String(principal.agent) } : {}),
          ...(principal.sessionID ? { sessionID: String(principal.sessionID) } : {}),
        }
      : { type: "system" }
    const event = {
      schemaVersion: 1,
      id: newId("evt"),
      timestamp: nowIso(),
      auditId,
      type,
      actor,
      data: data === undefined ? null : data,
    }
    appendJsonl(ap.eventsFile, event)
    return event
  }

  readEvents(ap, limit = 25) {
    const { items } = readJsonl(ap.eventsFile)
    const max = Math.max(1, Math.min(200, Number.isFinite(Number(limit)) ? Number(limit) : 25))
    return items.slice(-max)
  }

  // ---- helpers used by the recording proxy ----

  async checkScopeTarget(auditId, target, action) {
    const { audit } = this.loadAudit(auditId)
    return checkScopeResolved(audit.scope, target, { action, resolver: this.dnsResolver })
  }

  recordTrafficInternal(auditId, input) {
    const { audit, ap } = this.loadAudit(auditId)
    if (audit.finalizedAt) {
      throw new ValidationError(
        `Audit "${audit.auditId}" is finalized; mutating operations are not allowed (status: ${audit.status})`,
      )
    }
    const result = recordTrafficRecord({
      ap,
      audit,
      config: this.config,
      input,
      paths: this.paths,
      source: input && typeof input.source === "string" ? input.source : "recordTraffic",
    })
    this.saveAudit(audit, ap)
    appendTrafficNode(ap.graphFile, result.record)
    this.appendEvent(ap, auditId, "traffic_recorded", { type: "system", id: input?.workerId || "proxy" }, {
      trafficId: result.trafficId,
      method: result.record.method,
      url: result.record.url,
      status: result.record.status,
      requestBodyHash: result.record.request.bodyHash,
      responseBodyHash: result.record.response.bodyHash,
    })
    return result
  }
}

function auditPathsFromStore(paths, auditId) {
  const dir = path.join(paths.auditsDir, sanitizeId(auditId, "auditId"))
  return {
    dir,
    auditFile: path.join(dir, "audit.json"),
    graphFile: path.join(dir, "exploration-graph.jsonl"),
    intentsFile: path.join(dir, "intents.jsonl"),
    eventsFile: path.join(dir, "events.jsonl"),
    workersDir: path.join(dir, "workers"),
    trafficDir: path.join(dir, "traffic"),
    trafficFile: path.join(dir, "traffic", "traffic.jsonl"),
    trafficBlobsDir: path.join(dir, "traffic", "blobs"),
    evidenceDir: path.join(dir, "evidence"),
    evidenceFile: path.join(dir, "evidence", "evidence.jsonl"),
    evidenceBlobsDir: path.join(dir, "evidence", "blobs"),
    findingsDir: path.join(dir, "findings"),
    findingsFile: path.join(dir, "findings", "findings.jsonl"),
    reportFile: path.join(dir, "report.md"),
    reportJsonFile: path.join(dir, "report.json"),
  }
}

export function createSecurityEngine(options = {}) {
  return new SecurityEngine(options)
}
