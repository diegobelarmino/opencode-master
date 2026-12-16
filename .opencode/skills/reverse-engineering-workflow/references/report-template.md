# RE Case Report Template

Copy this template into the case workspace and fill it in. Use the evidence
levels `seen`, `inferred`, and `unknown` exactly. Never include raw secrets or
PII; record location and kind only.

---

## Target & authorization

- **Target(s):** file name(s), SHA-256, size, source.
- **Authorization:** owner/authorization reference and scope window.
- **Scope:** allowed artifacts, allowed analysis (static only / approved
  dynamic sandbox), off-limits items.
- **Case workspace:** `.ocm/re/<case>/` or temp path (originals untouched).
- **Agent(s) / date:** e.g. `reverse-engineer`, 2026-01-01.

## Artifact inventory

| Name | SHA-256 | Size (bytes) | Detected format | Source / notes |
| --- | --- | --- | --- | --- |
| `sample.exe` | `...` | `...` | PE32+ x64 GUI | supplied by owner |

## Findings

| # | Finding / claim | Evidence | Location | Confidence | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | e.g. config path is read from `%APPDATA%` | seen | `sample.exe+0x1a3f0` (VA `0x14001a3f0`) | high | string + xref |
| 2 | e.g. payload is compressed with DEFLATE | inferred | `.rdata` section | medium | entropy + header pattern |
| 3 | e.g. remote update endpoint format | unknown | — | — | server not analyzed |

## Reconstructed behavior / format

Describe the verified behavior, control flow, file format, or protocol:

- **Inputs and outputs:**
- **Format layout:** offsets, field widths, endianness, checksums, alignment.
- **Key functions / symbols:** VA, offset, symbol, and short purpose.
- **Data flow / call graph:** concise summary only; link workspace artifacts
  instead of pasting full decompilations.
- **Test vectors / validation:** for formats, list valid, truncated, and
  boundary examples checked against observed output.

## Unknowns / open questions

- List anything not verified, with what evidence would resolve it.

## Next steps / handoff

- **Recommended next agent:** `implementer` (spec/parser/port),
  `malware-analyst` (defensive review), or none.
- **Deliverables to hand off:** spec path, parser stub, test vectors, IOCs.
- **Open checks:** commands still to run and approvals required.

## Redaction notice

Secrets, tokens, credentials, personal data, and third-party identifiers were
redacted from this report. Observed locations are noted as `path:line`, offset,
or section only. Confirm this statement is true before sharing.
