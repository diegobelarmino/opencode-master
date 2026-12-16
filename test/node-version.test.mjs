import assert from "node:assert/strict"
import test from "node:test"
import { isNpxInvocation } from "../src/fs-utils.mjs"
import { MIN_NODE_VERSION, isSupportedNode, nodeVersionError, parseNodeVersion } from "../src/node-version.mjs"

test("node version preflight: requires Node.js 22.5+", () => {
  assert.equal(MIN_NODE_VERSION, "22.5")
  assert.equal(isSupportedNode("22.4.0"), false)
  assert.equal(isSupportedNode("22.5.0"), true)
  assert.equal(isSupportedNode("22.5.1"), true)
  assert.equal(isSupportedNode("v22.5.0"), true)
  assert.equal(isSupportedNode("20.19.0"), false)
  assert.equal(isSupportedNode("20.0.0"), false)
  assert.equal(isSupportedNode("24.0.0"), true)
  assert.equal(isSupportedNode("23.9.9"), true)
  assert.equal(isSupportedNode("not-a-version"), false)
  assert.deepEqual(parseNodeVersion("v22.5.1"), { major: 22, minor: 5, patch: 1 })
})

test("node version preflight: error message is clear and only returned for old versions", () => {
  const old = nodeVersionError("22.4.0")
  assert.match(old, /^OCM requires Node\.js 22\.5 or newer \(current: v22\.4\.0\)\. Install Node\.js 22 LTS and run the command again\.$/)
  assert.match(nodeVersionError("20.11.1"), /current: v20\.11\.1/)
  assert.equal(nodeVersionError("22.5.0"), null)
  assert.equal(nodeVersionError("24.1.0"), null)
})

test("isNpxInvocation detects npx cache paths on Windows and POSIX", () => {
  assert.equal(
    isNpxInvocation("C:\\Users\\diego\\AppData\\Local\\npm-cache\\_npx\\abc123\\node_modules\\opencode-master\\bin\\ocm.mjs"),
    true,
  )
  assert.equal(isNpxInvocation("/home/diego/.npm/_npx/abc123/node_modules/opencode-master/bin/ocm.mjs"), true)
  assert.equal(isNpxInvocation("/Users/diego/.npm/_npx/abc123/node_modules/opencode-master/bin/ocm.mjs"), true)
  assert.equal(isNpxInvocation("C:\\Users\\diego\\AppData\\Roaming\\npm\\node_modules\\opencode-master\\bin\\ocm.mjs"), false)
  assert.equal(isNpxInvocation("/usr/local/lib/node_modules/opencode-master/bin/ocm.mjs"), false)
  assert.equal(isNpxInvocation("/repo/bin/ocm.mjs"), false)
  assert.equal(isNpxInvocation(""), false)
  assert.equal(isNpxInvocation(null), false)
})
