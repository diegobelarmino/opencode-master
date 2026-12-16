/**
 * Report generation (Markdown + JSON). Reports never include raw secret
 * bodies: traffic/evidence appear as redacted previews, hashes and refs.
 */
import { writeJsonAtomic, writeTextAtomic, nowIso } from "../store.mjs"
import { scopeSummary } from "../permissions/scope.mjs"
import { findingsSummary } from "../validation/findings.mjs"
import { redactSensitiveText } from "../traffic/recorder.mjs"

function mdEscape(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ")
}

function bounded(text, limit = 300) {
  const str = redactSensitiveText(String(text ?? ""))
  return str.length > limit ? `${str.slice(0, limit)}…` : str
}

function budgetTableRows(budgets) {
  const limits = budgets?.limits || {}
  const usage = budgets?.usage || {}
  const remaining = budgets?.remaining || {}
  const rows = [
    ["tokens", "maxTokens", "tokens"],
    ["turns", "maxTurns", "turns"],
    ["toolCalls", "maxToolCalls", "toolCalls"],
    ["requests", "maxRequests", "requests"],
    ["bytes", "maxBytes", "bytes"],
  ]
  const out = []
  for (const [label, limitKey, usageKey] of rows) {
    out.push({
      metric: label,
      limit: limits[limitKey] ?? null,
      used: usage[usageKey] ?? 0,
      remaining: remaining[usageKey] ?? null,
    })
  }
  out.push({
    metric: "requestsPerIntent",
    limit: limits.maxRequestsPerIntent ?? null,
    used: Object.values(usage.requestsByIntent || {}).reduce((a, b) => a + Number(b || 0), 0),
    remaining: null,
  })
  if (limits.maxRuntimeMs !== undefined) {
    out.push({
      metric: "runtimeMs",
      limit: limits.maxRuntimeMs,
      used: null,
      remaining: remaining.runtimeMs ?? null,
    })
  }
  return out
}

export function buildReportData({
  audit,
  findings = [],
  evidence = [],
  intents = [],
  assets = [],
  coverage,
  budgets,
  generatedAt = nowIso(),
}) {
  const evidenceById = new Map(evidence.map((e) => [e.id, e]))
  const detailedFindings = findings.map((finding) => {
    const boundEvidence = (finding.evidenceIds || [])
      .map((id) => evidenceById.get(id))
      .filter(Boolean)
      .map((ev) => ({
        id: ev.id,
        kind: ev.kind,
        sha256: ev.sha256,
        size: ev.size,
        trafficId: ev.trafficId || null,
        quotePreview: ev.quote ? bounded(ev.quote, 200) : null,
        preview: bounded(ev.preview || "", 200),
        note: ev.note || "",
      }))
    const validations = (finding.validations || []).map((v) => ({
      id: v.id,
      timestamp: v.timestamp,
      verifier: v.verifier,
      verdict: v.verdict,
      reason: bounded(v.reason || "", 300),
      evidenceIds: v.evidenceIds || [],
    }))
    const retests = (finding.retests || []).map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      actor: r.actor || r.workerId || "",
      outcome: r.outcome,
      method: bounded(r.method || "", 200),
      summary: bounded(r.summary || "", 400),
      evidenceIds: r.evidenceIds || [],
      trafficRefs: (r.trafficRefs || []).map((ref) => ({ trafficId: ref.trafficId, role: ref.role, note: bounded(ref.note || "", 160) })),
    }))
    return {
      id: finding.id,
      title: finding.title,
      description: bounded(finding.description || "", 2000),
      severity: finding.severity,
      confidence: finding.confidence,
      status: finding.status,
      verdict: finding.verdict,
      class: finding.class || "",
      cwe: finding.cwe || "",
      owasp: finding.owasp || "",
      location: finding.location || "",
      assetIds: finding.assetIds || [],
      evidenceCount: (finding.evidenceIds || []).length,
      evidence: boundEvidence,
      trafficRefs: (finding.trafficRefs || []).map((ref) => ({
        trafficId: ref.trafficId,
        role: ref.role,
        note: ref.note || "",
        snapshot: ref.snapshot || null,
      })),
      proof: bounded(finding.proof || "", 1000),
      remediation: bounded(finding.remediation || "", 1000),
      validations,
      retests,
      createdAt: finding.createdAt,
      updatedAt: finding.updatedAt,
    }
  })
  const retestsAll = detailedFindings.flatMap((f) =>
    f.retests.map((r) => ({ findingId: f.id, findingTitle: f.title, ...r })),
  )
  return {
    schemaVersion: 1,
    auditId: audit.auditId,
    projectId: audit.projectId,
    name: audit.name,
    goal: audit.goal,
    status: audit.status,
    generatedAt,
    authorization: audit.authorization,
    scope: audit.scope,
    scopeSummary: scopeSummary(audit.scope),
    summary: {
      status: audit.status,
      goals: (audit.goals || []).map((g) => ({
        id: g.id,
        title: g.title,
        status: g.status,
        priority: g.priority ?? 0,
        summary: bounded(g.summary || "", 300),
        evidenceIds: g.evidenceIds || [],
      })),
      intents: intents.length,
      assets: assets.length,
      evidence: evidence.length,
      findings: findingsSummary(findings),
      coverage: coverage || null,
      budgets: budgets || null,
    },
    assets: assets.map((a) => ({ id: a.id, type: a.type, value: a.value, parentId: a.parentId || null })),
    findings: detailedFindings,
    retests: retestsAll,
    limitations: [
      "Only explicitly authorized and scoped targets were tested; discovered assets never widen scope.",
      "Cloud metadata and link-local endpoints are always blocked by the engine guard.",
      "Sensitive headers, query parameters and body secrets are redacted at capture time; bodies are capped and stored as hashed blobs.",
      "Report previews are bounded and redacted; raw captured content is not embedded in this report.",
      "Automated findings require independent validation; verified items reference bound evidence and traffic snapshots.",
      "CONNECT tunnels are recorded as metadata only (no TLS interception).",
    ],
    authorizedUse:
      "This report documents an authorized security assessment on owned or explicitly authorized targets. Use of these results outside the authorized scope is prohibited.",
  }
}

export function renderReportMarkdown(data) {
  const lines = []
  lines.push(`# Security Audit Report — ${mdEscape(data.name)}`)
  lines.push("")
  lines.push(`- **Audit ID:** ${data.auditId}`)
  lines.push(`- **Project ID:** ${data.projectId}`)
  lines.push(`- **Status:** ${data.status}`)
  lines.push(`- **Generated at:** ${data.generatedAt}`)
  lines.push(`- **Goal:** ${mdEscape(data.goal)}`)
  lines.push("")

  lines.push("## Authorization & Scope")
  lines.push("")
  const auth = data.authorization || {}
  lines.push(`- **Authorized:** ${auth.authorized === true ? "yes" : "no"}`)
  lines.push(`- **Authorized by:** ${mdEscape(auth.authorizedBy || "unknown")}`)
  if (auth.reference) lines.push(`- **Reference:** ${mdEscape(auth.reference)}`)
  if (auth.window) lines.push(`- **Window:** ${mdEscape(auth.window)}`)
  const summary = data.scopeSummary || {}
  const listOrDash = (arr) => (arr && arr.length ? arr.map(mdEscape).join(", ") : "—")
  lines.push(`- **Domains:** ${listOrDash(summary.domains)}`)
  lines.push(`- **IPs:** ${listOrDash(summary.ips)}`)
  lines.push(`- **CIDRs:** ${listOrDash(summary.cidrs)}`)
  lines.push(`- **URLs:** ${listOrDash(summary.urls)}`)
  lines.push(`- **Ports:** ${listOrDash(summary.ports)}`)
  lines.push(`- **Denied hosts:** ${listOrDash(summary.denyHosts)}`)
  lines.push("")

  lines.push("## Summary & Goals")
  lines.push("")
  const s = data.summary
  lines.push(`- **Status:** ${data.status}`)
  lines.push(`- **Findings:** ${s.findings.total} total (${Object.entries(s.findings.bySeverity).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"})`)
  lines.push(`- **Evidence items:** ${s.evidence}`)
  lines.push(`- **Intents:** ${s.intents}`)
  lines.push(`- **Assets:** ${s.assets}`)
  lines.push("")
  lines.push("### Goals")
  lines.push("")
  if (!s.goals.length) {
    lines.push("_No goals recorded._")
  } else {
    lines.push("| Goal ID | Title | Status | Priority | Evidence |")
    lines.push("| --- | --- | --- | --- | --- |")
    for (const g of s.goals) {
      lines.push(
        `| ${mdEscape(g.id)} | ${mdEscape(g.title)} | ${mdEscape(g.status)} | ${g.priority ?? 0} | ${listOrDash(g.evidenceIds)} |`,
      )
    }
  }
  lines.push("")

  lines.push("## Assets & Coverage")
  lines.push("")
  if (!data.assets.length) {
    lines.push("_No assets registered._")
  } else {
    lines.push("| Asset ID | Type | Value | Parent |")
    lines.push("| --- | --- | --- | --- |")
    for (const a of data.assets) {
      lines.push(`| ${mdEscape(a.id)} | ${mdEscape(a.type)} | ${mdEscape(a.value)} | ${mdEscape(a.parentId || "—")} |`)
    }
  }
  lines.push("")
  if (s.coverage) {
    const c = s.coverage
    lines.push(
      `Coverage: goals ${c.goals.met}/${c.goals.total} (${c.goals.percent}%), intents ${c.intents.total} (queued ${c.intents.queued}, running ${c.intents.running}, completed ${c.intents.completed}), facts ${c.facts}, hints ${c.hints}, findings verified ${c.findings.verified}/${c.findings.total}.`,
    )
    lines.push("")
  }

  lines.push("## Findings")
  lines.push("")
  if (!data.findings.length) {
    lines.push("_No findings recorded._")
  } else {
    lines.push("| ID | Title | Severity | Status | Verdict | Confidence | Assets | Evidence |")
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for (const f of data.findings) {
      lines.push(
        `| ${mdEscape(f.id)} | ${mdEscape(f.title)} | ${mdEscape(f.severity)} | ${mdEscape(f.status)} | ${mdEscape(f.verdict)} | ${f.confidence} | ${listOrDash(f.assetIds)} | ${f.evidenceCount} |`,
      )
    }
  }
  lines.push("")

  lines.push("## Detailed Findings")
  lines.push("")
  if (!data.findings.length) {
    lines.push("_No detailed findings._")
  } else {
    for (const f of data.findings) {
      lines.push(`### [${f.severity}] ${mdEscape(f.title)} (\`${f.id}\`)`)
      lines.push("")
      lines.push(`- **Status:** ${f.status} — **Verdict:** ${f.verdict} — **Confidence:** ${f.confidence}`)
      if (f.location) lines.push(`- **Location:** ${mdEscape(f.location)}`)
      if (f.class || f.cwe || f.owasp) {
        lines.push(`- **Classification:** ${[f.class, f.cwe, f.owasp].filter(Boolean).map(mdEscape).join(" / ")}`)
      }
      if (f.assetIds.length) lines.push(`- **Assets:** ${listOrDash(f.assetIds)}`)
      lines.push("")
      if (f.description) {
        lines.push("**Description**")
        lines.push("")
        lines.push(f.description)
        lines.push("")
      }
      if (f.proof) {
        lines.push("**Proof of exploit (PoE)**")
        lines.push("")
        lines.push("```text")
        lines.push(f.proof)
        lines.push("```")
        lines.push("")
      }
      if (f.trafficRefs.length) {
        lines.push("**Traffic references**")
        lines.push("")
        lines.push("| Traffic ID | Role | Method | URL | Status | Request hash | Response hash | Note |")
        lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |")
        for (const ref of f.trafficRefs) {
          const snap = ref.snapshot || {}
          lines.push(
            `| ${mdEscape(ref.trafficId)} | ${mdEscape(ref.role)} | ${mdEscape(snap.method || "—")} | ${mdEscape(snap.url || "—")} | ${snap.status ?? "—"} | ${mdEscape((snap.requestBodyHash || "").slice(0, 16))} | ${mdEscape((snap.responseBodyHash || "").slice(0, 16))} | ${mdEscape(ref.note || "")} |`,
          )
        }
        lines.push("")
      }
      if (f.evidence.length) {
        lines.push("**Evidence**")
        lines.push("")
        for (const ev of f.evidence) {
          lines.push(
            `- \`${ev.id}\` (${ev.kind}, ${ev.size} bytes, sha256 \`${ev.sha256.slice(0, 16)}…\`)${ev.trafficId ? ` traffic \`${ev.trafficId}\`` : ""}${ev.quotePreview ? ` — quote: ${mdEscape(ev.quotePreview)}` : ""}${ev.preview && !ev.quotePreview ? ` — ${mdEscape(ev.preview)}` : ""}`,
          )
        }
        lines.push("")
      }
      if (f.validations.length) {
        lines.push("**Validations**")
        lines.push("")
        for (const v of f.validations) {
          lines.push(`- ${v.timestamp} — **${v.verdict}** by ${mdEscape(v.verifier)}${v.reason ? `: ${mdEscape(v.reason)}` : ""}`)
        }
        lines.push("")
      }
      if (f.retests.length) {
        lines.push("**Retests**")
        lines.push("")
        for (const r of f.retests) {
          lines.push(`- ${r.timestamp} — **${r.outcome}** by ${mdEscape(r.actor)}${r.summary ? `: ${mdEscape(r.summary)}` : ""}${r.method ? ` (method: ${mdEscape(r.method)})` : ""}`)
        }
        lines.push("")
      }
      if (f.remediation) {
        lines.push("**Remediation**")
        lines.push("")
        lines.push(f.remediation)
        lines.push("")
      }
    }
  }

  lines.push("## Retests")
  lines.push("")
  if (!data.retests.length) {
    lines.push("_No retests recorded._")
  } else {
    lines.push("| Finding | Outcome | Actor | Timestamp | Summary |")
    lines.push("| --- | --- | --- | --- | --- |")
    for (const r of data.retests) {
      lines.push(`| ${mdEscape(r.findingId)} | ${mdEscape(r.outcome)} | ${mdEscape(r.actor)} | ${r.timestamp} | ${mdEscape(r.summary)} |`)
    }
  }
  lines.push("")

  lines.push("## Budget Usage")
  lines.push("")
  lines.push("| Metric | Limit | Used | Remaining |")
  lines.push("| --- | --- | --- | --- |")
  for (const row of budgetTableRows(data.summary.budgets)) {
    lines.push(`| ${row.metric} | ${row.limit ?? "—"} | ${row.used ?? "—"} | ${row.remaining ?? "—"} |`)
  }
  lines.push("")

  lines.push("## Limitations & Authorized Use")
  lines.push("")
  for (const limitation of data.limitations || []) lines.push(`- ${limitation}`)
  lines.push("")
  lines.push(data.authorizedUse || "")
  lines.push("")
  return `${lines.join("\n")}\n`
}

export function writeReportFiles({ ap, data }) {
  const markdown = renderReportMarkdown(data)
  writeTextAtomic(ap.reportFile, markdown, { backup: true })
  writeJsonAtomic(ap.reportJsonFile, data, { backup: true })
  return { markdown, reportPath: ap.reportFile, reportJsonPath: ap.reportJsonFile }
}
