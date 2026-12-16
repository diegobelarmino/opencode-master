// `ocm update` — compare the installed version with the npm registry and,
// when a newer release exists, re-run the published installer with the same
// scope/provider recorded in the install manifest.
import { spawnSync } from "node:child_process"
import { loadManifest, packageVersion } from "./install.mjs"
import { resolveScope } from "./paths.mjs"

export const REGISTRY_LATEST_URL = "https://registry.npmjs.org/opencode-master/latest"

/** Numeric semver-ish comparison: returns 1, 0 or -1. */
export function compareVersions(a, b) {
  const pa = String(a).split(".").map((n) => Number.parseInt(n, 10) || 0)
  const pb = String(b).split(".").map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

export async function fetchLatestVersion(fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(REGISTRY_LATEST_URL, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`npm registry answered HTTP ${res.status}`)
  const data = await res.json()
  if (!data?.version) throw new Error("npm registry response had no version field")
  return data.version
}

/**
 * Returns { installed, bundled, latest, updateAvailable }.
 * `installed` is the version recorded in the scope manifest (or null).
 */
export async function checkForUpdate(opts = {}, fetchImpl = globalThis.fetch) {
  const scopeInfo = resolveScope(opts.scope, opts.dir)
  const manifest = loadManifest(scopeInfo.manifestFile)
  const latest = await fetchLatestVersion(fetchImpl)
  const installed = manifest?.version || null
  const bundled = packageVersion()
  const reference = installed || bundled
  return {
    scopeInfo,
    manifest,
    installed,
    bundled,
    latest,
    updateAvailable: compareVersions(latest, reference) > 0,
  }
}

export function buildUpdateArgs(check) {
  const args = ["-y", `opencode-master@${check.latest}`, "install", "--scope", check.scopeInfo.scope]
  if (check.scopeInfo.scope === "project" && check.scopeInfo.root) {
    // root is <project>/.opencode; the installer expects the project dir.
    args.push("--dir", check.scopeInfo.root.replace(/[/\\]\.opencode$/, ""))
  }
  if (check.manifest?.provider) args.push("--provider", check.manifest.provider)
  return args
}

export async function runUpdate(opts = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || globalThis.fetch
  const spawnImpl = deps.spawnImpl || spawnSync
  const log = deps.log || console.log
  const check = await checkForUpdate(opts, fetchImpl)
  if (!check.manifest) {
    if (opts.json) {
      log(
        JSON.stringify(
          {
            scope: check.scopeInfo.scope,
            installed: null,
            bundled: check.bundled,
            latest: check.latest,
            updateAvailable: false,
            installedManifest: false,
            error: `OCM is not installed in ${check.scopeInfo.scope} scope`,
          },
          null,
          2,
        ),
      )
      return 1
    }
    log(`OCM is not installed in ${check.scopeInfo.scope} scope. Run \`ocm setup\` or \`ocm install\` first.`)
    return 1
  }
  const updateAvailable = check.updateAvailable
  const updateCommand = updateAvailable ? `npx ${buildUpdateArgs(check).join(" ")}` : null
  if (opts.json && (opts.check || opts.dryRun)) {
    log(
      JSON.stringify(
        {
          scope: check.scopeInfo.scope,
          manifestFile: check.scopeInfo.manifestFile,
          installed: check.installed,
          bundled: check.bundled,
          latest: check.latest,
          updateAvailable,
          provider: check.manifest?.provider || null,
          updateCommand,
        },
        null,
        2,
      ),
    )
    return 0
  }
  log(`Installed: ${check.installed} (${check.scopeInfo.scope}) · Latest on npm: ${check.latest}`)
  if (!updateAvailable) {
    log("Already up to date.")
    return 0
  }
  if (opts.dryRun || opts.check) {
    log(`Update available. Would run: ${updateCommand}`)
    return 0
  }
  const args = buildUpdateArgs(check)
  log(`Updating to ${check.latest}…`)
  const res = spawnImpl("npx", args, { stdio: "inherit", shell: process.platform === "win32" })
  if (res.status !== 0) {
    log("Update failed — the installer exited with an error. Your current installation was left as-is.")
    return res.status || 1
  }
  log(`Updated to ${check.latest}. Run \`ocm doctor --ping\` to verify.`)
  return 0
}
