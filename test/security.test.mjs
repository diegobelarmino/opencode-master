import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import http from "node:http"
import {
  analyzeHeaders,
  checkUrlAllowed,
  checkUrlHeaders,
  formatHeaderReport,
  formatReconReport,
  isHostAllowed,
  parseNpmAudit,
  reconHost,
  scanRepository,
  scanTextForSecrets,
} from "../.opencode/plugins/ocm-security/lib.ts"

function tempDir(t, prefix = "ocm-sec-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

test("secret scanner finds tokens and never leaks values", () => {
  const fakeGithub = "ghp_" + "A".repeat(36)
  const fakeAws = "AKIA" + "ABCDEFGHIJKLMNOP"
  const fakePassword = "sup3r-secret-value-123"
  const text = [
    `const token = "${fakeGithub}"`,
    `aws_access_key_id = "${fakeAws}"`,
    `password = "${fakePassword}"`,
    `apiKey: "your_api_key_here"`,
    `token = process.env.MY_TOKEN`,
    `-----BEGIN PRIVATE KEY-----`,
  ].join("\n")
  const findings = scanTextForSecrets("src/config.ts", text)
  const kinds = findings.map((f) => f.kind)
  assert.ok(kinds.includes("github-token"))
  assert.ok(kinds.includes("aws-access-key"))
  assert.ok(kinds.includes("hardcoded-credential"))
  assert.ok(kinds.includes("private-key"))
  assert.ok(!kinds.includes("placeholder"))
  // no placeholder false positive for process.env or your_*
  const serialized = JSON.stringify(findings)
  assert.ok(!serialized.includes(fakeGithub))
  assert.ok(!serialized.includes(fakePassword))
  assert.ok(!serialized.includes(fakeAws))
  assert.equal(findings.find((f) => f.kind === "github-token").line, 1)
  assert.equal(findings.find((f) => f.kind === "github-token").severity, "high")
})

test("scanRepository skips node_modules and reports relative paths", (t) => {
  const dir = tempDir(t)
  fs.mkdirSync(path.join(dir, "src"), { recursive: true })
  fs.mkdirSync(path.join(dir, "node_modules", "pkg"), { recursive: true })
  fs.writeFileSync(path.join(dir, "src", "app.js"), `const key = "ghp_${"B".repeat(36)}"\n`)
  fs.writeFileSync(path.join(dir, "node_modules", "pkg", "index.js"), `const key = "ghp_${"C".repeat(36)}"\n`)
  fs.writeFileSync(path.join(dir, "image.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1]))
  const result = scanRepository(dir)
  assert.equal(result.scannedFiles, 1)
  assert.equal(result.findings.length, 1)
  assert.equal(result.findings[0].file, "src/app.js")
  assert.equal(result.findings[0].line, 1)
  assert.throws(() => scanRepository(dir, { subPath: "../outside" }), /inside the project/)
})

test("allowlist defaults to localhost and blocks metadata endpoints", () => {
  assert.equal(isHostAllowed("localhost"), true)
  assert.equal(isHostAllowed("127.0.0.1"), true)
  assert.equal(isHostAllowed("example.com"), false)
  assert.equal(isHostAllowed("169.254.169.254", "169.254.169.254"), false)
  assert.equal(isHostAllowed("metadata.google.internal", "metadata.google.internal"), false)
  assert.equal(isHostAllowed("staging.example.com", "staging.example.com"), true)
  assert.equal(isHostAllowed("api.example.com", "*.example.com"), true)
  assert.equal(isHostAllowed("example.com", "*.example.com"), false)
  assert.equal(isHostAllowed("example.com", ".example.com"), true)
  assert.equal(isHostAllowed("anything.com", "*"), false)

  assert.equal(checkUrlAllowed("http://localhost:3000", undefined).allowed, true)
  assert.equal(checkUrlAllowed("https://example.com", undefined).allowed, false)
  assert.equal(checkUrlAllowed("https://example.com", "example.com").allowed, true)
  assert.equal(checkUrlAllowed("ftp://example.com", "example.com").allowed, false)
  assert.equal(checkUrlAllowed("file:///etc/passwd", undefined).allowed, false)
  assert.equal(checkUrlAllowed("not a url", "example.com").allowed, false)
})

test("header analysis detects missing and weak headers/cookies", () => {
  const missing = analyzeHeaders({}, { isHttps: true })
  const checks = missing.map((f) => f.check)
  for (const expected of [
    "strict-transport-security",
    "content-security-policy",
    "x-content-type-options",
    "clickjacking",
    "referrer-policy",
    "permissions-policy",
  ]) {
    assert.ok(checks.includes(expected), `missing finding for ${expected}`)
  }
  assert.ok(!analyzeHeaders({}, { isHttps: false }).some((f) => f.check === "strict-transport-security"))

  const good = analyzeHeaders(
    {
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "permissions-policy": "camera=(), microphone=()",
      "set-cookie": ["session=abc; Secure; HttpOnly; SameSite=Lax"],
    },
    { isHttps: true },
  )
  assert.equal(good.length, 0)

  const weak = analyzeHeaders(
    {
      "content-security-policy": "default-src 'self' 'unsafe-inline'",
      "set-cookie": "session=abc",
      server: "nginx/1.2.3",
      "x-powered-by": "Express",
    },
    { isHttps: false },
  )
  const weakChecks = weak.map((f) => f.check)
  assert.ok(weakChecks.includes("content-security-policy"))
  assert.ok(weakChecks.includes("cookie-httponly"))
  assert.ok(weakChecks.includes("cookie-samesite"))
  assert.ok(!weakChecks.includes("cookie-secure"), "Secure flag is only required over HTTPS")
  assert.ok(weakChecks.includes("server-banner"))
  assert.ok(weakChecks.includes("x-powered-by"))
})

test("HTTP header check and recon work against localhost server", async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === "/robots.txt") {
      res.writeHead(200, { "content-type": "text/plain" })
      res.end("User-agent: *\nDisallow: /private\n")
      return
    }
    res.writeHead(200, { "content-type": "text/html", "set-cookie": "sid=1; HttpOnly" })
    res.end("<html><title>Local</title></html>")
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => server.close())
  const port = server.address().port
  const base = `http://127.0.0.1:${port}`

  const report = await checkUrlHeaders(base + "/", undefined)
  assert.equal(report.status, 200)
  assert.equal(report.isHttps, false)
  const checks = report.findings.map((f) => f.check)
  assert.ok(checks.includes("content-security-policy"))
  assert.ok(checks.includes("x-content-type-options"))
  assert.ok(checks.includes("cookie-samesite"))
  assert.ok(!checks.includes("cookie-secure"))
  const formatted = formatHeaderReport(report)
  assert.match(formatted, /Security headers/)
  assert.match(formatted, /Fix:/)

  await assert.rejects(() => checkUrlHeaders("https://example.com/", undefined), /not allowed/)

  const recon = await reconHost(`127.0.0.1:${port}`, undefined)
  assert.ok(recon.dns.addresses.includes("127.0.0.1"))
  assert.ok(recon.endpoints.some((e) => e.status === 200))
  const robots = recon.wellKnown.find((w) => w.path === "/robots.txt")
  assert.ok(robots && robots.present)
  assert.match(formatReconReport(recon), /Recon — 127\.0\.0\.1/)
  await assert.rejects(() => reconHost("example.com", undefined), /not allowed/)
})

test("parseNpmAudit summarizes vulnerabilities", () => {
  const sample = JSON.stringify({
    metadata: { vulnerabilities: { info: 0, low: 2, moderate: 1, high: 1, critical: 0, total: 4 } },
    vulnerabilities: {
      a: { severity: "high", via: [{ title: "Prototype pollution" }] },
      b: { severity: "moderate", via: ["dep"] },
      c: { severity: "low", via: [{ title: "minor" }] },
    },
  })
  const parsed = parseNpmAudit(sample)
  assert.equal(parsed.available, true)
  assert.equal(parsed.total, 4)
  assert.equal(parsed.bySeverity.high, 1)
  assert.equal(parsed.top[0].name, "a")
  assert.equal(parsed.top[0].severity, "high")
  assert.match(parsed.top[0].via, /Prototype/)
  const bad = parseNpmAudit("not json")
  assert.equal(bad.available, false)
  const errored = parseNpmAudit(JSON.stringify({ error: { summary: "boom" } }))
  assert.equal(errored.available, false)
  assert.match(errored.error, /boom/)
})
