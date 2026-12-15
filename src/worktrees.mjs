import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

export const WORKTREE_STATES = Object.freeze({
  MAIN: "main",
  DETACHED: "detached",
  DIRTY: "dirty",
  CONFLICT: "conflict",
  MERGE_READY: "merge-ready",
  MERGED: "merged",
  STALE: "stale",
  IDLE: "idle",
})

export const DEFAULT_STALE_MS = 7 * 24 * 60 * 60 * 1000

function git(args, cwd, { allowFail = false } = {}) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) {
    throw new Error(`git ${args.join(" ")} failed: ${result.error.message}`)
  }
  const status = typeof result.status === "number" ? result.status : 1
  const stdout = (result.stdout || "").trim()
  const stderr = (result.stderr || "").trim()
  if (status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(" ")} failed${stderr ? `: ${stderr}` : ` (exit ${status})`}`)
  }
  return { status, stdout, stderr }
}

export function slugifyWorktree(value, fallback = "worker") {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return slug || fallback
}

export function findRepoRoot(dir = process.cwd()) {
  const resolved = path.resolve(dir)
  const result = git(["rev-parse", "--show-toplevel"], resolved, { allowFail: true })
  if (result.status !== 0 || !result.stdout) {
    throw new Error(`Not a git repository: ${resolved}`)
  }
  return path.resolve(result.stdout.split(/\r?\n/)[0])
}

export function resolveBaseBranch(root, base) {
  const candidates = []
  if (base) candidates.push(String(base))
  const symbolic = git(["symbolic-ref", "--quiet", "--short", "HEAD"], root, { allowFail: true })
  if (symbolic.status === 0 && symbolic.stdout) candidates.push(symbolic.stdout)
  candidates.push("main", "master")
  for (const candidate of candidates) {
    const check = git(["rev-parse", "--verify", "--quiet", `${candidate}^{commit}`], root, { allowFail: true })
    if (check.status === 0 && check.stdout) {
      return candidate === "HEAD" ? git(["rev-parse", "--abbrev-ref", "HEAD"], root, { allowFail: true }).stdout || "HEAD" : candidate
    }
  }
  throw new Error(`Could not resolve base branch${base ? ` "${base}"` : ""} (tried current branch, main, master)`)
}

export function parseWorktreePorcelain(text) {
  const blocks = String(text || "")
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
  const worktrees = []
  for (const block of blocks) {
    const entry = {
      path: null,
      head: null,
      branch: null,
      detached: false,
      bare: false,
      locked: false,
      prunable: false,
    }
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("worktree ")) entry.path = line.slice("worktree ".length).trim()
      else if (line.startsWith("HEAD ")) entry.head = line.slice("HEAD ".length).trim()
      else if (line.startsWith("branch ")) entry.branch = line.slice("branch ".length).trim().replace(/^refs\/heads\//, "")
      else if (line === "detached") entry.detached = true
      else if (line === "bare") entry.bare = true
      else if (line.startsWith("locked")) entry.locked = true
      else if (line.startsWith("prunable")) entry.prunable = true
    }
    if (entry.path) worktrees.push(entry)
  }
  return worktrees
}

export function listWorktrees(dir = process.cwd()) {
  const root = findRepoRoot(dir)
  const listed = git(["worktree", "list", "--porcelain"], root)
  return parseWorktreePorcelain(listed.stdout).map((entry) => ({
    ...entry,
    path: path.resolve(entry.path),
    isMain: path.resolve(entry.path).toLowerCase() === root.toLowerCase(),
  }))
}

function isDirty(worktreePath) {
  const result = git(["status", "--porcelain"], worktreePath, { allowFail: true })
  return result.status === 0 ? result.stdout.length > 0 : false
}

function aheadBehind(root, branch, baseBranch) {
  const result = git(["rev-list", "--left-right", "--count", `${baseBranch}...${branch}`], root, { allowFail: true })
  const match = result.stdout.match(/^(\d+)\s+(\d+)$/)
  if (result.status !== 0 || !match) return null
  return { behind: Number(match[1]), ahead: Number(match[2]) }
}

function lastCommitMs(root, branch) {
  const result = git(["log", "-1", "--format=%ct", branch], root, { allowFail: true })
  const seconds = Number(result.stdout)
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null
}

function predictMergeConflicts(root, branch, baseBranch) {
  const modern = git(["merge-tree", "--write-tree", "--name-only", baseBranch, branch], root, { allowFail: true })
  if (modern.status === 0) return { conflicted: false, files: [], method: "merge-tree" }
  if (modern.stdout && /\S/.test(modern.stdout)) {
    const lines = modern.stdout.split(/\r?\n/).map((line) => line.trim())
    const files = []
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]
      if (!line) break
      if (/^[0-9a-f]{40,64}$/i.test(line)) continue
      files.push(line)
    }
    return { conflicted: true, files, method: "merge-tree" }
  }
  const legacy = git(["merge-tree", baseBranch, baseBranch, branch], root, { allowFail: true })
  const hasMarkers = /^<{7}|^={7}|^>{7}/m.test(legacy.stdout || "") || /\+<{7}|changed in both/m.test(legacy.stdout || "")
  return { conflicted: hasMarkers, files: [], method: "merge-tree-legacy" }
}

export function classifyWorktree(facts, { staleThresholdMs = DEFAULT_STALE_MS, nowMs = Date.now() } = {}) {
  if (facts.isMain) return WORKTREE_STATES.MAIN
  if (facts.detached || !facts.branch) return WORKTREE_STATES.DETACHED
  if (facts.dirty) return WORKTREE_STATES.DIRTY
  const ahead = facts.aheadBehind ? facts.aheadBehind.ahead : 0
  if (facts.aheadBehind && ahead === 0) return WORKTREE_STATES.MERGED
  if (facts.conflict) return WORKTREE_STATES.CONFLICT
  const isOld = facts.lastCommitMs !== null && nowMs - facts.lastCommitMs > staleThresholdMs
  if (ahead > 0 || facts.aheadBehind === null) {
    return isOld ? WORKTREE_STATES.STALE : WORKTREE_STATES.MERGE_READY
  }
  return WORKTREE_STATES.IDLE
}

export function analyzeWorktree(root, worktree, options = {}) {
  const baseBranch = options.baseBranch || "main"
  const staleThresholdMs = Number.isFinite(options.staleThresholdMs) ? options.staleThresholdMs : DEFAULT_STALE_MS
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now()
  const isMain = Boolean(worktree.isMain)
  const branch = worktree.branch
  const dirty = worktree.bare ? false : isDirty(worktree.path)
  const aheadBehindInfo = !isMain && branch ? aheadBehind(root, branch, baseBranch) : null
  const lastCommit = branch ? lastCommitMs(root, branch) : null
  const ahead = aheadBehindInfo ? aheadBehindInfo.ahead : 0
  let conflictResult = { conflicted: false, files: [], method: null }
  if (!isMain && !dirty && branch && ahead > 0) {
    conflictResult = predictMergeConflicts(root, branch, baseBranch)
  }
  const facts = {
    isMain,
    branch,
    detached: Boolean(worktree.detached),
    dirty,
    aheadBehind: aheadBehindInfo,
    lastCommitMs: lastCommit,
    conflict: conflictResult.conflicted,
  }
  const state = classifyWorktree(facts, { staleThresholdMs, nowMs })
  return {
    path: worktree.path,
    branch: branch || null,
    state,
    head: worktree.head || null,
    dirty,
    ahead: aheadBehindInfo ? aheadBehindInfo.ahead : null,
    behind: aheadBehindInfo ? aheadBehindInfo.behind : null,
    lastCommitMs: lastCommit,
    ageMs: lastCommit !== null ? Math.max(0, nowMs - lastCommit) : null,
    conflictFiles: conflictResult.files,
    conflictMethod: conflictResult.method,
  }
}

export function buildWorktreeReport(dir = process.cwd(), options = {}) {
  const repoRoot = findRepoRoot(options.repoRoot || dir)
  const baseBranch = options.baseBranch || resolveBaseBranch(repoRoot, options.base)
  const staleThresholdMs = Number.isFinite(options.staleThresholdMs)
    ? options.staleThresholdMs
    : Number.isFinite(Number(options.staleDays))
      ? Number(options.staleDays) * 24 * 60 * 60 * 1000
      : DEFAULT_STALE_MS
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now()
  const worktrees = listWorktrees(repoRoot).map((worktree) =>
    analyzeWorktree(repoRoot, worktree, { baseBranch, staleThresholdMs, nowMs }),
  )
  const ofState = (state) => worktrees.filter((worktree) => worktree.state === state)
  const states = {}
  for (const worktree of worktrees) states[worktree.state] = (states[worktree.state] || 0) + 1
  return {
    schemaVersion: "ocm.worktree-lifecycle.v1",
    repoRoot,
    baseBranch,
    staleThresholdMs,
    worktrees,
    conflictQueue: ofState(WORKTREE_STATES.CONFLICT),
    staleQueue: ofState(WORKTREE_STATES.STALE),
    mergeReady: ofState(WORKTREE_STATES.MERGE_READY),
    aggregates: {
      worktreeCount: worktrees.length,
      states,
      conflictCount: ofState(WORKTREE_STATES.CONFLICT).length,
      staleCount: ofState(WORKTREE_STATES.STALE).length,
      mergeReadyCount: ofState(WORKTREE_STATES.MERGE_READY).length,
    },
  }
}

export function planCleanup(report) {
  const remove = []
  const salvage = []
  const keep = []
  for (const worktree of report.worktrees) {
    if (worktree.state === WORKTREE_STATES.MAIN) continue
    const unmerged = (worktree.ahead || 0) > 0
    if (worktree.state === WORKTREE_STATES.MERGED) {
      remove.push({ path: worktree.path, branch: worktree.branch, reason: "fully merged into base" })
    } else if (worktree.dirty) {
      keep.push({ path: worktree.path, branch: worktree.branch, reason: "has uncommitted changes" })
    } else if (worktree.state === WORKTREE_STATES.STALE) {
      salvage.push({
        path: worktree.path,
        branch: worktree.branch,
        reason: `unmerged + stale (age ${Math.round((worktree.ageMs || 0) / 86400000)}d, ${worktree.ahead} ahead) — push/bundle before removing`,
      })
    } else if (unmerged) {
      keep.push({ path: worktree.path, branch: worktree.branch, reason: `unmerged work (${worktree.ahead} commits ahead)` })
    } else {
      keep.push({ path: worktree.path, branch: worktree.branch, reason: `state ${worktree.state}` })
    }
  }
  return { remove, salvage, keep }
}

export function formatWorktreeReport(report, options = {}) {
  const lines = []
  const a = report.aggregates
  lines.push(`Worktree Lifecycle (${report.baseBranch}) — ${report.repoRoot}`)
  lines.push(
    `  ${a.worktreeCount} worktree(s) | ${a.mergeReadyCount} merge-ready, ${a.conflictCount} conflict, ${a.staleCount} stale`,
  )
  if (options.conflictsOnly) {
    lines.push("")
    if (report.conflictQueue.length === 0) lines.push("No worktrees would conflict on merge.")
    else {
      lines.push("Conflict queue:")
      for (const worktree of report.conflictQueue) {
        const files = worktree.conflictFiles.length > 0 ? `  [${worktree.conflictFiles.slice(0, 5).join(", ")}]` : ""
        lines.push(`  ${worktree.branch || "(detached)"}  (${worktree.ahead} ahead)${files}`)
      }
    }
    return lines.join("\n")
  }
  if (options.staleOnly) {
    lines.push("")
    if (report.staleQueue.length === 0) lines.push("No stale worktrees.")
    else {
      lines.push("Stale queue:")
      for (const worktree of report.staleQueue) {
        lines.push(`  ${worktree.branch}  (${Math.round((worktree.ageMs || 0) / 86400000)}d old)  ${worktree.path}`)
      }
    }
    return lines.join("\n")
  }
  if (options.cleanupPlan) {
    const plan = planCleanup(report)
    lines.push("")
    lines.push(`Safe to remove (${plan.remove.length}):`)
    for (const item of plan.remove) lines.push(`  ${item.branch || "(detached)"}  —  ${item.reason}  (${item.path})`)
    lines.push("")
    lines.push(`Salvage first, then remove (${plan.salvage.length}):`)
    for (const item of plan.salvage) lines.push(`  ${item.branch || "(detached)"}  —  ${item.reason}`)
    lines.push("")
    lines.push(`Kept (${plan.keep.length}):`)
    for (const item of plan.keep) lines.push(`  ${item.branch || "(detached)"}  —  ${item.reason}`)
    return lines.join("\n")
  }
  lines.push("")
  lines.push("Worktrees:")
  for (const worktree of report.worktrees) {
    const counts = worktree.ahead !== null ? `  +${worktree.ahead}/-${worktree.behind}` : ""
    lines.push(`  ${(worktree.branch || "(detached)").padEnd(32)} ${worktree.state}${counts}  ${worktree.path}`)
  }
  return lines.join("\n")
}

export function createWorktree(dir = process.cwd(), options = {}) {
  const repoRoot = findRepoRoot(options.repoRoot || dir)
  const name = slugifyWorktree(options.name, "")
  if (!name) throw new Error("Missing worktree name. Example: ocm worktree create feature-auth")
  const baseBranch = resolveBaseBranch(repoRoot, options.base)
  const branch = options.branch ? String(options.branch) : `ocm/${name}`
  const target = options.path
    ? path.resolve(repoRoot, options.path)
    : path.join(path.dirname(repoRoot), `${path.basename(repoRoot)}-${name}`)
  const existingBranch = git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], repoRoot, { allowFail: true })
  const existingPath = listWorktrees(repoRoot).find(
    (worktree) => worktree.path.toLowerCase() === target.toLowerCase(),
  )
  if (existingPath) throw new Error(`A worktree already exists at ${target}`)
  if (fs.existsSync(target)) throw new Error(`Target path already exists: ${target}`)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const args =
    existingBranch.status === 0
      ? ["worktree", "add", target, branch]
      : ["worktree", "add", "-b", branch, target, baseBranch]
  git(args, repoRoot)
  return { repoRoot, name, branch, base: baseBranch, path: target, reusedBranch: existingBranch.status === 0 }
}

export function removeWorktree(dir = process.cwd(), target, options = {}) {
  const repoRoot = findRepoRoot(options.repoRoot || dir)
  const worktrees = listWorktrees(repoRoot)
  const needle = String(target || "").trim()
  if (!needle) throw new Error("Missing worktree name, branch or path")
  const resolvedTarget = path.resolve(repoRoot, needle).toLowerCase()
  const slug = slugifyWorktree(needle, "")
  const match = worktrees.find((worktree) => {
    if (worktree.path.toLowerCase() === resolvedTarget) return true
    if (worktree.branch && worktree.branch.toLowerCase() === needle.toLowerCase()) return true
    if (worktree.branch && worktree.branch.toLowerCase() === `ocm/${needle}`.toLowerCase()) return true
    if (worktree.branch && worktree.branch.toLowerCase().endsWith(`/${slug}`)) return true
    return false
  })
  if (!match) throw new Error(`Worktree not found: ${needle}`)
  if (match.isMain) throw new Error("Refusing to remove the main worktree")
  const dirty = isDirty(match.path)
  if (dirty && !options.force) {
    throw new Error(`Worktree ${match.path} has uncommitted changes; commit/stash them or pass --force`)
  }
  const args = ["worktree", "remove"]
  if (options.force) args.push("--force")
  args.push(match.path)
  git(args, repoRoot)
  return { removed: true, path: match.path, branch: match.branch, forced: Boolean(options.force) }
}

function normalizeSeedPaths(seedPaths, repoRoot) {
  const resolvedRepoRoot = path.resolve(repoRoot)
  const seen = new Set()
  const normalized = []
  for (const entry of Array.isArray(seedPaths) ? seedPaths : []) {
    if (typeof entry !== "string" || !entry.trim()) continue
    const absolutePath = path.resolve(resolvedRepoRoot, entry)
    const relativePath = path.relative(resolvedRepoRoot, absolutePath)
    if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
      throw new Error(`seedPaths entries must stay inside repoRoot: ${entry}`)
    }
    const normalizedPath = relativePath.split(path.sep).join("/")
    if (seen.has(normalizedPath)) continue
    seen.add(normalizedPath)
    normalized.push(normalizedPath)
  }
  return normalized
}

function overlaySeedPaths({ repoRoot, seedPaths, worktreePath }) {
  for (const seedPath of normalizeSeedPaths(seedPaths, repoRoot)) {
    const sourcePath = path.join(repoRoot, seedPath)
    const destinationPath = path.join(worktreePath, seedPath)
    if (!fs.existsSync(sourcePath)) throw new Error(`Seed path does not exist in repoRoot: ${seedPath}`)
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true })
    fs.rmSync(destinationPath, { force: true, recursive: true })
    fs.cpSync(sourcePath, destinationPath, { dereference: false, force: true, preserveTimestamps: true, recursive: true })
  }
}

export function buildOrchestrationPlan(config = {}) {
  const repoRoot = path.resolve(config.repoRoot || process.cwd())
  const repoName = path.basename(repoRoot)
  const workers = Array.isArray(config.workers)
    ? config.workers
    : Array.isArray(config.tasks)
      ? config.tasks.map((task) => (typeof task === "string" ? { task } : task))
      : []
  if (workers.length === 0) throw new Error("Orchestration plan requires at least one worker (workers[] with task)")
  const sessionName = slugifyWorktree(config.sessionName || config.name || repoName, "session")
  const worktreeRoot = path.resolve(config.worktreeRoot || path.dirname(repoRoot))
  const coordinationRoot = path.resolve(config.coordinationRoot || path.join(repoRoot, ".ocm", "orchestration"))
  const coordinationDir = path.join(coordinationRoot, sessionName)
  const baseRef = config.baseRef || config.base || "HEAD"
  const globalSeedPaths = normalizeSeedPaths(config.seedPaths, repoRoot)
  const seenSlugs = new Set()
  const workerPlans = workers.map((worker, index) => {
    if (!worker || typeof worker.task !== "string" || !worker.task.trim()) {
      throw new Error(`Worker ${index + 1} is missing a task`)
    }
    const workerName = worker.name || `worker-${index + 1}`
    const workerSlug = slugifyWorktree(workerName, `worker-${index + 1}`)
    if (seenSlugs.has(workerSlug)) throw new Error(`Workers must have unique slugs — duplicate: ${workerSlug}`)
    seenSlugs.add(workerSlug)
    const branchName = `orchestrator-${sessionName}-${workerSlug}`
    const worktreePath = path.join(worktreeRoot, `${repoName}-${sessionName}-${workerSlug}`)
    const workerCoordinationDir = path.join(coordinationDir, workerSlug)
    const task = worker.task.trim()
    const seedPaths = normalizeSeedPaths([...globalSeedPaths, ...normalizeSeedPaths(worker.seedPaths, repoRoot)], repoRoot)
    return {
      repoRoot,
      workerName,
      workerSlug,
      branchName,
      worktreePath,
      coordinationDir: workerCoordinationDir,
      task,
      seedPaths,
      taskFile: path.join(workerCoordinationDir, "task.md"),
      handoffFile: path.join(workerCoordinationDir, "handoff.md"),
      statusFile: path.join(workerCoordinationDir, "status.md"),
      suggestedSubagentPrompt: `Work in worktree ${worktreePath} (branch ${branchName}). Read ${path.join(workerCoordinationDir, "task.md")} and implement the task there; write your handoff summary.`,
    }
  })
  return {
    schemaVersion: "ocm.worktree-orchestration.v1",
    repoRoot,
    sessionName,
    baseRef,
    coordinationDir,
    worktreeRoot,
    replaceExisting: Boolean(config.replaceExisting),
    workerPlans,
  }
}

function workerArtifacts(workerPlan) {
  const taskContent = [
    `# Worker Task: ${workerPlan.workerName}`,
    "",
    `- Repo root: \`${workerPlan.repoRoot || ""}\``,
    `- Worktree: \`${workerPlan.worktreePath}\``,
    `- Branch: \`${workerPlan.branchName}\``,
    `- Handoff file: \`${workerPlan.handoffFile}\``,
    `- Status file: \`${workerPlan.statusFile}\``,
    ...(workerPlan.seedPaths.length > 0
      ? ["", "## Seeded Local Overlays", ...workerPlan.seedPaths.map((seed) => `- \`${seed}\``)]
      : []),
    "",
    "## Objective",
    workerPlan.task,
    "",
    "## Completion",
    "Do not spawn subagents or external agents for this task.",
    "Write the handoff summary in your final response and update the status file.",
  ].join("\n")
  const handoffContent = [
    `# Handoff: ${workerPlan.workerName}`,
    "",
    "## Summary",
    "- Pending",
    "",
    "## Files Changed",
    "- Pending",
    "",
    "## Tests / Verification",
    "- Pending",
    "",
    "## Follow-ups",
    "- Pending",
  ].join("\n")
  const statusContent = [
    `# Status: ${workerPlan.workerName}`,
    "",
    "- State: not started",
    `- Worktree: \`${workerPlan.worktreePath}\``,
    `- Branch: \`${workerPlan.branchName}\``,
  ].join("\n")
  return [
    { path: workerPlan.taskFile, content: taskContent },
    { path: workerPlan.handoffFile, content: handoffContent },
    { path: workerPlan.statusFile, content: statusContent },
  ]
}

export function materializeOrchestrationPlan(plan) {
  const written = []
  for (const workerPlan of plan.workerPlans) {
    fs.mkdirSync(workerPlan.coordinationDir, { recursive: true })
    for (const file of workerArtifacts(workerPlan)) {
      fs.writeFileSync(file.path, `${file.content}\n`, "utf8")
      written.push(file.path)
    }
  }
  return written
}

export function executeOrchestrationPlan(plan) {
  const written = materializeOrchestrationPlan(plan)
  const created = []
  const existing = listWorktrees(plan.repoRoot)
  for (const workerPlan of plan.workerPlans) {
    const already = existing.find(
      (worktree) => worktree.path.toLowerCase() === workerPlan.worktreePath.toLowerCase(),
    )
    if (already) {
      if (!plan.replaceExisting) {
        created.push({ ...workerPlan, worktree: "existing" })
        continue
      }
      git(["worktree", "remove", "--force", already.path], plan.repoRoot, { allowFail: true })
    }
    if (fs.existsSync(workerPlan.worktreePath) && plan.replaceExisting) {
      fs.rmSync(workerPlan.worktreePath, { recursive: true, force: true })
    }
    const branchExists = git(["show-ref", "--verify", "--quiet", `refs/heads/${workerPlan.branchName}`], plan.repoRoot, { allowFail: true }).status === 0
    const args = branchExists
      ? ["worktree", "add", workerPlan.worktreePath, workerPlan.branchName]
      : ["worktree", "add", "-b", workerPlan.branchName, workerPlan.worktreePath, plan.baseRef]
    git(args, plan.repoRoot)
    if (workerPlan.seedPaths.length > 0) {
      overlaySeedPaths({
        repoRoot: plan.repoRoot,
        seedPaths: workerPlan.seedPaths,
        worktreePath: workerPlan.worktreePath,
      })
    }
    created.push({ ...workerPlan, worktree: "created" })
  }
  return { written, workers: created }
}

export function cleanupMergedWorktrees(dir = process.cwd(), options = {}) {
  const report = buildWorktreeReport(dir, options)
  const plan = planCleanup(report)
  const removed = []
  if (options.apply) {
    for (const item of plan.remove) {
      git(["worktree", "remove", item.path], report.repoRoot)
      if (item.branch) {
        git(["branch", "-d", item.branch], report.repoRoot, { allowFail: true })
      }
      removed.push(item)
    }
  }
  return { report, plan, removed }
}
