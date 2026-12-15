---
name: Image Generation
description: Project-aware OCM image creation with OpenCode generate_image (Gemini 3 Pro Image default, plus OpenAI/xAI/other image APIs): analyze the project, design the asset spec and prompt, generate, inspect with vision, optimize and place it at the right path, wire it into code, and verify.
---

# OCM Image Generation

Use when a programming task needs a new visual asset: hero/banner,
illustration, icon, app icon/favicon, OG/social image, background/texture/
pattern, card or blog cover, empty-state/onboarding art, mockup/reference art,
or editing an existing project image. The `image-designer` agent owns this
workflow.

## 1. Analyze the project before generating

Read the codebase first; never drop images in a random folder.

1. **Framework & layout** — Next.js (`public/`, `src/assets/`, `app/`),
   Vite/React (`src/assets/`), Astro (`src/assets/`, `public/`), Svelte/Vue,
   Django/Flask (`static/`, `staticfiles/`), plain HTML (`assets/`, `img/`),
   docs (`docs/`).
2. **Existing images** — list them (`glob` for
   `**/*.{png,jpg,jpeg,webp,svg,gif,ico}`), note folder conventions, naming
   (`kebab-case`, size suffixes like `@2x`, `-dark`), formats, and where they
   are referenced.
3. **Design system** — read CSS variables, Tailwind/theme config, tokens, fonts,
   spacing, border radii, light/dark mode support, and a few existing components
   near the target slot.
4. **Where the image will live** — identify the exact component/page/file that
   will use it and how assets are imported or served (e.g. `next/image` with
   `/images/hero.webp` from `public/images/`, or
   `import hero from "../assets/hero.png"`).
5. **Constraints** — responsive breakpoints, aspect ratio of the placeholder,
   max file size, LCP/performance (hero images should be optimized), required
   alt text, license/brand rules, and `AGENTS.md` project rules.

If the slot or style is ambiguous and the user did not specify, make the most
consistent choice from the existing project and explain it; only ask when the
choice would be destructive (e.g. overwriting an existing brand asset).

## 2. Define the asset spec

Before calling the tool, write down:

- **Purpose & placement**: target file path (create directories as needed),
  file name, and which code file will reference it.
- **Dimensions / aspect ratio**: match the actual rendered slot and DPR.
- **Format**: WebP/JPEG for photos/illustrations used on the web (smaller);
  PNG when lossless transparency or platform requirement (e.g. favicon/app
  icon source); SVG via code for simple logos/icons/diagrams where vector is
  better; AVIF/WebP derivatives optional.
- **Content**: subject, composition, focal point, negative space for overlays or
  text placed in HTML/CSS (do not rely on raster text — it often renders badly
  and is not localizable), lighting/mood, style (match existing art direction),
  palette pulled from project tokens, background, camera/framing.
- **Avoid**: watermarks, signatures, borders, gibberish text, UI chrome,
  copyrighted characters/logos/trademarks, real people's likeness, clutter.
- **Accessibility**: write the real `alt` text now; decorative images use
  `alt=""`.

### Common size cheat sheet

| Slot | Suggested size / ratio | Notes |
| --- | --- | --- |
| Website hero / banner | 1920×1080 or 2400×1200 (16:9 / 2:1) | Leave negative space if overlay text; optimize for LCP |
| Open Graph / social share | 1200×630 (1.91:1) | Safe margins; usually no baked-in small text |
| Blog / card cover | 1200×675 (16:9) or 800×600 (4:3) | Keep focal point centered for crops |
| App icon / favicon source | 1024×1024 (1:1) | Simple shape, strong silhouette; often SVG/code-preferred |
| UI illustration / empty state | 800×600 or 1024×768 | Match theme colors; consider light/dark variants |
| Background / pattern / texture | 1920×1080 or 512×512 tile | Keep low contrast behind content; seamless if tiled |
| Product/game concept art | Match target viewport/canvas | Use reference images for consistency |

## 3. Choose the image model

Configured default lives in `opencode.jsonc`:
`experimental.image_generate.model` (OCM default:
**`google/gemini-3-pro-image`** — Gemini 3 Pro Image / Nano Banana Pro).

| Model reference | Use for |
| --- | --- |
| `google/gemini-3-pro-image` | High-quality illustrations, hero art, editing with references (default) |
| `google/gemini-3.1-flash-image` | Fast drafts, icons, small assets, iteration |
| `google/gemini-3.1-flash-lite-image` | Cheapest quick iterations |
| `openai/gpt-image-2` | OpenAI/ChatGPT image models (when connected) |
| `xai/grok-imagine-image-2.0` | xAI/Grok Imagine (when connected) |
| `provider/model` | Any other image model exposed by your connected OpenCode provider |

The `generate_image` tool also accepts an explicit `model` argument when a
different model fits better (e.g. fast model for an icon draft). A model only
works if its provider is connected (`/connect` or API key env such as
`GEMINI_API_KEY` / `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `XAI_API_KEY`).

## 4. Write the prompt

Use a compact structured prompt:

```text
Subject: <what is in the image, single clear focus>
Composition: <framing, placement, negative space for overlay text, aspect ratio>
Style: <flat/3D/editorial/illustrative, line weight, texture, renderer>
Palette: <exact palette from project tokens + mood>
Lighting: <soft studio / rim light / daylight>
Background: <color/gradient/transparent-ish plain background>
Quality: <high detail, clean edges, crisp, no artifacts>
Avoid: text, letters, logos, watermarks, signatures, borders, extra objects, clutter
```

Prompt tips:

- Put the most important subject and composition words first.
- Use exact palette words from the project (e.g. `deep navy #0f172a, electric
  cyan #22d3ee, warm orange accent #f97316`).
- For a series/consistent style, pass an existing project image via `images`
  as a reference and reuse the same style block.
- For editing an existing image, describe only what should change and keep the
  rest intact; provide the source path in `images`.
- If a design needs a headline, button, logo, or crisp UI, generate the
  background/illustration **without text** and build the text/UI in HTML/CSS/SVG.
- Generate a couple of options only when the slot is high-impact or the user
  asked for exploration; otherwise keep the loop tight (2–3 attempts max).

### Example prompt (dashboard hero, dark theme)

```text
Subject: abstract 3D dashboard analytics illustration with floating glass panels
Composition: right-aligned focal cluster, generous empty space on left for headline, 2:1 hero crop
Style: clean modern SaaS, soft depth, subtle glassmorphism, crisp geometry
Palette: deep navy #0f172a background, cyan #22d3ee highlights, indigo #6366f1 accents, warm orange #f97316 tiny accent
Lighting: soft studio rim light, gentle glow, no harsh shadows
Background: dark navy gradient with faint grid
Quality: high detail, clean edges, crisp, no artifacts
Avoid: text, letters, numbers, logos, watermarks, signatures, borders, people, clutter
```

## 5. Generate with `generate_image`

Call OpenCode's built-in tool:

- `prompt` — the structured prompt.
- `path` — exact project destination (e.g. `public/images/hero-dashboard.png`).
- `model` — optional override (defaults to `experimental.image_generate.model`).
- `images` — optional reference/input image paths for style consistency or edits.

The tool runs in the background and notifies the session with the saved path.
Wait for the notification and verify the path exists before claiming success.
Never fabricate a file or base64 data as an image.

If the tool is not available: check that
`experimental.image_generate.model` is set (or `ocm install --image-model ...`)
and that the model provider is connected (`/connect` or the env key). Report the
exact missing step; only create an SVG/CSS placeholder if the user agrees or the
project is clearly a placeholder-only mockup.

## 6. Inspect with vision, iterate

1. Open the saved file with `read` (the image is passed to the model as vision).
2. Check: matches the brief, composition fits the slot, palette matches tokens,
   no stray text/watermarks/artifacts, focal point survives cropping, looks good
   at the rendered size.
3. If quality/content is off, refine the prompt and regenerate (2–3 attempts
   max) or edit the previous image via `images` + a change-only prompt. Keep the
   best result.

Inspection checklist:

- [ ] Subject matches the requested purpose and style
- [ ] Composition leaves safe space for overlay text/UI if needed
- [ ] Colors match project design tokens and theme contrast
- [ ] No stray letters, watermarks, signatures, borders, or artifacts
- [ ] Focal point remains visible after expected crop/resize
- [ ] File looks good at the rendered size and on light/dark backgrounds

## 7. Optimize and place

- Confirm the final file is at the exact intended path with the right extension.
- Check dimensions and file size. For web: aim for reasonable budgets (e.g.
  icons/favicons tens of KB, cards 100–300 KB, heroes 200–600 KB depending on
  format); convert/resize/compress using tools already available (ImageMagick
  `magick`, `cwebp`, `sharp` via npx, Python Pillow) only when needed — do not
  add project dependencies just to convert a file unless the project already
  uses them. Keep the original if no tool is available and report it.
- Generate responsive variants if the project uses them (e.g. `@2x`, `-640w`,
  `-1280w`) or rely on framework optimization (`next/image`, Astro assets).
- Never overwrite an unrelated existing brand/logo asset without approval; use
  a descriptive new name.

## 8. Wire into the project

- Update imports/references in components, CSS, HTML, docs, or markdown.
- Add meaningful `alt`, width/height or aspect-ratio to prevent layout shift,
  lazy loading for below-the-fold images, eager/priority only for LCP heroes.
- Match the framework's image component (`next/image`, `astro:assets`, `<img>`
  with `loading="lazy"` and `decoding="async"`).
- If the image is a favicon/OG image, update the corresponding metadata/tags.
- Update design tokens or a short note in docs if the asset introduces new
  conventions.

## 9. Verify

- File exists at the path and is a valid image (dimensions check + `read`).
- Every reference points to the real file/URL path; no broken imports.
- Run the project's fast checks (typecheck/lint/build or relevant tests) via
  `shell` when available.
- Report: target path, dimensions/format/size, model used, prompt summary, alt
  text, code files updated, checks run, and any follow-up (e.g. dark-mode
  variant).

## Troubleshooting

| Symptom | Check / action |
| --- | --- |
| `generate_image` tool missing | Set `experimental.image_generate.model` and connect provider; reinstall config with `ocm install --image-model ...` |
| Tool returns auth/provider error | Verify the matching env key or `/connect`; confirm the model ID is available for that provider |
| Output has garbled text | Regenerate with explicit "no text" negative prompt; build copy in HTML/CSS/SVG |
| Style inconsistent across assets | Pass an approved existing asset via `images` and reuse the same style/palette block |
| File too large for web | Convert to WebP/AVIF/JPEG and resize with available local tools; re-check dimensions |
| Wrong crop on mobile | Inspect rendered slot/aspect ratio, regenerate with focal point centered/safe margins |

## Safety and licensing

- Do not generate sexual content, hateful/harassing imagery, real people's
  likeness, copyrighted characters, or trademarked logos unless the user owns
  them and authorizes use.
- Do not put secrets, private data, or confidential screenshots into prompts or
  reference images sent to external APIs.
- Note any provider terms/attribution requirements for generated assets.
- Report generated files and any license considerations in your final handoff.
