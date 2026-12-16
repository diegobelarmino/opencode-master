// Node.js version preflight for the CLI entrypoint. Kept dependency-free so
// `bin/ocm.mjs` can fail with a clear message before loading the rest of OCM.
export const MIN_NODE_VERSION = "22.5"

export function parseNodeVersion(version) {
  const match = String(version ?? "")
    .trim()
    .match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] || 0),
  }
}

export function compareNodeVersions(a, b) {
  const left = parseNodeVersion(a)
  const right = parseNodeVersion(b)
  if (!left || !right) return null
  if (left.major !== right.major) return left.major > right.major ? 1 : -1
  if (left.minor !== right.minor) return left.minor > right.minor ? 1 : -1
  if (left.patch !== right.patch) return left.patch > right.patch ? 1 : -1
  return 0
}

export function isSupportedNode(version = process.versions.node, min = MIN_NODE_VERSION) {
  const comparison = compareNodeVersions(version, min)
  return comparison !== null && comparison >= 0
}

export function nodeVersionError(version = process.versions.node, min = MIN_NODE_VERSION) {
  if (isSupportedNode(version, min)) return null
  const clean = String(version ?? "").trim()
  const parsed = parseNodeVersion(clean)
  const current = parsed ? `v${clean.replace(/^v/, "")}` : clean || "unknown"
  return `OCM requires Node.js ${min} or newer (current: ${current}). Install Node.js 22 LTS and run the command again.`
}
