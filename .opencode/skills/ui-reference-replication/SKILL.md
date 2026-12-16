---
name: "ui-reference-replication"
description: "Replicate a user-supplied or AI-generated UI reference image with high visual fidelity: acquire and analyze the reference, implement with the project design system, run Playwright pixel-diff verification, and report measured deviations."
---
# UI Reference Replication

Clone a concrete UI reference — a screenshot, mockup, Figma export, or an
AI-generated design — as working frontend code, then prove the parity with a
pixel diff. This skill is the execution loop for visual-fidelity work; it plugs
into `frontend-design-engineering` for broader design direction, `playwright-visual-qa`
for responsive/accessibility/motion QA, and `image-generation` / `image-designer`
when a reference must be produced or asset assets generated.

## When to use

- The user supplies a UI screenshot/mockup/Figma export and wants it cloned.
- The user asks to generate a reference with AI and then implement it.
- Visual parity, pixel fidelity, or polish against an existing reference is
  explicitly requested.
- Do not use for greenfield design exploration without a reference — route that
  to `frontend-design-engineering` or `frontend-designer`.

## 1. Reference acquisition

### User-provided image
- Locate the file with `glob`/`read`; inspect it with vision (`read` renders
  images) and note its path, MIME and pixel dimensions.
- Never overwrite, move or edit the original. Copy it into an artifact folder
  for repeatable diffing:
  - `docs/design/reference-<slug>.png` if the project already has `docs/design/`
    or `design/`;
  - otherwise `.ocm/design/reference-<slug>.png`.
- Record the canonical reference path and dimensions in your report.

### AI-generated reference
- Check whether `generate_image` is available and `experimental.image_generate.model`
  is configured (default Gemini 3 Pro Image; the user may have connected another
  image model/provider).
- Use `generate_image` directly for a single mockup, or delegate via the
  orchestrator to `image-designer` when generating rich assets or multiple
  options.
- Specify the exact viewport aspect (e.g. `1440x900` desktop or `390x844`
  mobile), layout/content regions, palette, typography feel, spacing rhythm and
  component states. Request no baked-in tiny or garbled text where possible, or
  accept that AI mockup text is placeholder to be replaced with real copy.
- Generate 2-3 options when the direction is exploratory; inspect each with
  vision and choose or iterate.
- Save under `.ocm/design/` or `docs/design/` as `reference-<slug>.png`.
- If `generate_image` is unavailable, report the exact setup need
  (`experimental.image_generate.model` plus a connected provider/API key, or
  `ocm install --image-model ...`) — never fabricate or hand-write image files.

## 2. Reference analysis (measured vs inferred)

Read the reference carefully and separate **seen/measured** facts from
**inferred** choices:

- Dimensions, aspect ratio and target viewport (set the browser to this).
- Background(s) and overall surface treatment.
- Layout grid, containers, max-widths, alignment and column structure.
- Spacing rhythm (paddings/gaps, base unit).
- Colors — sample pixel values when tooling is available; otherwise estimate
  and label as inferred.
- Typography: family class, sizes, weights, line-heights, letter-spacing.
- Radii, borders, shadows, gradients.
- Icons, illustrations, photos and other assets.
- Component inventory and their visible states (hover, active, disabled, empty).
- Copy: transcribe real text into real DOM text; paraphrase garbled AI text to
  sensible copy and mark it as a deviation.
- Responsive assumptions: what the layout should do at other breakpoints.

## 3. Implementation

- Inspect the project first: framework, existing components, tokens, Tailwind
  config, shadcn/ui setup. Reuse them — see `shadcn-ui`, `tailwind-css`,
  `ui-visual-craft`, `ui-motion-design`.
- Match the reference at the exact target viewport first, then make it
  responsive with fluid layout rather than fixed pixel hacks that break at other
  widths.
- Build real text and HTML, not screenshots used as backgrounds (unless the
  reference is intentionally a raster puzzle and the user approves).
- Do not copy third-party brand assets, logos or copyrighted imagery without
  rights; substitute neutral placeholders and note the deviation.
- Keep accessible semantics, focus states and contrast even when copying the
  visual — flag any intentional accessibility deviation from the reference.
- Implement interactions and states inferred for a usable interface.
- Document intentional deviations (accessibility, impossible AI artifact,
  missing assets, real content replacing placeholder).

## 4. Visual verification loop

1. Start the app (dev or preview server) and confirm it renders.
2. Screenshot with Playwright at the exact reference viewport and
   `deviceScaleFactor: 1`, same theme and data, waiting for fonts and images,
   with animations settled (`animations: "disabled"` or reduced-motion).
3. Run the diff script from this skill:

```bash
node .opencode/skills/ui-reference-replication/scripts/visual-diff.mjs \
  --reference docs/design/reference-hero.png \
  --actual .ocm/visual/actual.png \
  --out .ocm/visual/diff \
  --color-tolerance 12 \
  --max-diff-ratio 0.02
```

   Or capture directly from a running URL. Local/private targets (localhost,
   127/8, ::1, 10/8, 172.16/12, 192.168/16, fc00::/7, local TLDs) require the
   explicit `--allow-local` flag; metadata/link-local/CGNAT/reserved targets are
   always blocked:

```bash
node .opencode/skills/ui-reference-replication/scripts/visual-diff.mjs \
  --reference docs/design/reference-hero.png \
  --url http://localhost:3000 \
  --allow-local \
  --viewport 1440x900 \
  --out .ocm/visual/diff
```

   Output files (`actual.png`, `diff.png`, `side-by-side.png`) are never
   overwritten unless you pass `--force`; use a fresh `--out` directory or
   `--force` when intentionally rerunning.

4. Inspect `diff.png` and `side-by-side.png` with vision; fix layout, spacing,
   typography, color and component mismatches; rerun until metrics converge.
5. Report metrics: reference/actual dimensions, `sizeMatch`, `diffPixels`,
   `diffRatio`, `meanAbsError`, `maxChannelDiff`, and whether `--max-diff-ratio`
   passed.
6. Target guidance: aim for `<=1-2%` diff for a user-provided reference at the
   exact viewport. AI-generated references are stylized and often slightly
   inexact — treat them as a guide, explain the residual diff, and do not chase
   pixel equality against incoherent artifacts.
7. After parity, run the full responsive/accessibility/motion QA with
   `playwright-visual-qa`. Never claim an exact pixel match when dimensions,
   fonts or assets differ — list remaining deviations explicitly.

### Script behavior and dependencies
- `scripts/visual-diff.mjs` is standalone Node ESM (Node 22 builtins) and
  resolves `playwright` or `playwright-core` from the project's
  `package.json`/`node_modules` at `process.cwd()` (fallback normal module
  resolution). Run it with cwd set to the project that has Playwright installed
  — including when invoking an installed global skill copy by its resolved path
  (e.g. `node <opencode-root>/skills/ui-reference-replication/scripts/visual-diff.mjs ...`)
  or a copied script. If neither package is installed it prints a clear setup
  hint and exits 1 — report the install need for approval; do not auto-install
  Playwright or browsers.
- Supported flags: `--reference`, `--actual` or `--url` with `--viewport WxH`
  (integers 1..16384 each, default `1440x900`), `--full-page`, `--wait-ms`
  (non-negative finite), `--out`, `--allow-local`, `--force`,
  `--color-tolerance` (0..255), `--max-diff-ratio` (0..1), `--help`. Unknown
  flags, empty/missing values and invalid numbers are rejected before launch.
  Exit code `2` means the diff threshold failed.
- URL safety: only `http:`/`https:`; embedded credentials (`user:pass@host`) and
  invalid/unknown hosts are rejected. Metadata/link-local/CGNAT/reserved
  targets (e.g. `169.254.169.254`, `metadata.google.internal`, `fd00:ec2::254`,
  `100.100.100.200`, `100.64.0.0/10`, `fe80::/10`) are always blocked, even
  with `--allow-local`. Loopback/private hosts require `--allow-local`.
  Validation runs before any browser launch.
- File caps and outputs: reference/actual must be regular files with supported
  image extensions and ≤25 MiB each (directories rejected). The script never
  mutates the original reference or actual image; outputs go to `--out`
  (`actual.png`, `diff.png`, `side-by-side.png`), are created only after
  validation and are refused if they already exist unless `--force` is passed.
  Errors after browser launch clean up the browser/context and set exit code 1
  without calling `process.exit()` mid-flight; threshold failure still prints
  full JSON and cleans up, exiting 2.
- If no browser is available, fall back to manual side-by-side vision
  comparison and report that metrics could not be measured.

## 5. Report template

- **Reference:** source (`user` / `generate_image` / `image-designer`), canonical
  path, dimensions.
- **Viewport & setup:** URL, viewport, device scale, theme/data state.
- **Metrics:** dimensions, `sizeMatch`, `diffRatio`, `meanAbsError`,
  `maxChannelDiff`, threshold pass/fail.
- **Changes:** files touched and what was implemented.
- **Deviations:** intentional and remaining visual differences, with reasons
  (copy adaptation, missing asset, accessibility, AI artifact).
- **Verification evidence:** paths to `actual.png`, `diff.png`,
  `side-by-side.png`, plus QA results from `playwright-visual-qa`.
- **Remaining risks / routing:** new image assets to `image-designer`
  (`image-generation`), media conversion to `media-editor`, backend/data work to
  `implementer`, architecture decisions to `architect`.

### Related skills
`frontend-design-engineering`, `playwright-visual-qa`, `image-generation`,
`shadcn-ui`, `tailwind-css`, `ui-visual-craft`, `ui-motion-design`.
