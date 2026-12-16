#!/usr/bin/env node
import { nodeVersionError } from "../src/node-version.mjs"

const nodeError = nodeVersionError(process.versions.node)
if (nodeError) {
  console.error(nodeError)
  process.exitCode = 1
} else {
  const { runCli } = await import("../src/cli.mjs")
  const code = await runCli(process.argv.slice(2))
  process.exitCode = code
}
