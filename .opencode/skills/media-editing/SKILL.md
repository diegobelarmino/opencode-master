---
name: OCM Media Editing
description: OCM-native workflow for editing and processing existing images, video, and audio locally with ffmpeg, ImageMagick, sharp/Pillow, and the optional ffmpeg-media MCP: trim, concat, transcode, crop, resize, subtitles, thumbnails, GIF, optimize, batch-process, and visually verify results safely.
---

# OCM Media Editing

Use this skill when the task is to **edit, convert, optimize, or process
existing media** — images, video, or audio. For generating brand-new images
with AI, use the `image-generation` skill and `generate_image`; for building
motion graphics from code, combine with `remotion-video-creation` if available.

The `media-editor` agent owns this workflow. Preserve originals, write outputs
to new paths unless the user explicitly asks to replace a file, and always
verify the result with metadata checks and vision.

## Tooling matrix

| Task | Preferred tool | Fallback / notes |
| --- | --- | --- |
| Video/audio inspect | `ffprobe -v error -show_format -show_streams <file>` | Parse JSON with `-of json` |
| Video/audio edit | `ffmpeg` CLI | Pin filters/codecs; check `ffmpeg -version` and available encoders |
| Image inspect | `magick identify` (ImageMagick 7) / `file` / `sharp(...).metadata()` | Pillow `Image.open` |
| Image edit | `magick` / `sharp` / Python Pillow | Use existing project deps when present |
| Complex video composition | `remotion-video-creation` / existing project pipeline | Remotion is not required for simple cuts |
| MCP media tools | `ocm mcp add ffmpeg-media` (optional) | Wraps local ffmpeg with workspace roots |
| AI image edits | `generate_image` with `images` reference + change-only prompt | See `image-generation` skill |
| AI video/audio generation | Existing configured provider/MCP (e.g. `fal-ai-media` if set up) | Verify model, cost, and availability before promising |

Discover available tools first: `ffmpeg -version`, `ffprobe -version`,
`magick -version`, `node -e "require('sharp')"` (or project package.json),
`python -c "import PIL"`. Never assume a tool exists; if missing, report the
exact install step instead of failing silently or downloading unexpected
binaries.

## Safety and non-negotiables

- Work on copies or write to a new, clearly named output path. Do not overwrite
  the source unless the user explicitly approved replacement.
- Keep temporary/intermediate files in a temp dir or `assets/.tmp` and clean
  them up unless useful.
- Check disk/size/memory before big transcodes; prefer stream copy when no
  re-encode is needed; avoid loading huge videos into memory (especially in
  Node/Python scripts).
- Respect copyright, licenses, privacy, and platform terms; do not strip DRM
  or bypass protections. Do not upload private media to external services
  without explicit approval.
- Never run destructive shell commands; if a guardrail blocks a command,
  report it instead of bypassing.
- Use deterministic commands and document exact parameters so edits are
  reproducible; keep original files and edit decisions traceable.
- For user-facing media, follow accessibility basics: captions/subtitles,
  meaningful `alt` text for images, sufficient contrast.

## Preflight

1. **Inspect the source(s):**
   - Video/audio: duration, resolution, fps, codecs, bitrate, audio streams,
     rotation, pixel format, color metadata.
   - Images: dimensions, format, color mode, transparency, DPI, file size.
   - Project context: where the output is used (web, app, social, video
     platform), target dimensions/aspect ratio, naming conventions, existing
     assets, `AGENTS.md` rules.
2. **Define the deliverable spec:** output path/name, container/format,
   resolution/aspect ratio, fps, codec/quality/bitrate target, audio (include,
   normalize, remove), subtitles/captions, variants needed, max file size.
3. **Protect originals:** verify output path does not exist or is intended to
   be replaced; avoid accidental overwrite with `-n` or explicit checks.

## Video recipes (ffmpeg)

Always quote paths and write to a new file. Examples assume input `in.mp4` and
output `out.mp4`.

### Trim and cut

```bash
# Re-encode cut (accurate at keyframe boundaries)
ffmpeg -y -i in.mp4 -ss 00:00:05 -to 00:00:20 -c:v libx264 -crf 20 -c:a aac -b:a 192k out.mp4

# Fast stream copy (starts at nearest keyframe)
ffmpeg -y -ss 00:00:05 -to 00:00:20 -i in.mp4 -c copy out.mp4
```

### Concatenate clips

```bash
# Same codec/resolution/fps: concat demuxer with a list file
printf "file '%s'\n" /abs/path/a.mp4 /abs/path/b.mp4 > list.txt
ffmpeg -y -f concat -safe 0 -i list.txt -c copy out.mp4

# Mixed sources: concat filter + normalize resolution/fps (adjust SAR)
ffmpeg -y -i a.mp4 -i b.mp4 -filter_complex \
  "[0:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v0]; \
   [1:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v1]; \
   [v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 20 -c:a aac -b:a 192k out.mp4
```

### Resize / crop / vertical formats

```bash
# Scale to 1920 wide keeping aspect ratio
ffmpeg -y -i in.mp4 -vf "scale=1920:-2" -c:v libx264 -crf 21 -c:a copy out.mp4

# Center-crop to 9:16 vertical 1080x1920 (for Reels/TikTok/Shorts)
ffmpeg -y -i in.mp4 -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" \
  -c:v libx264 -crf 21 -c:a aac -b:a 192k out.mp4

# Compress for web (H.264 + AAC, faststart for streaming)
ffmpeg -y -i in.mp4 -c:v libx264 -preset medium -crf 23 -movflags +faststart -c:a aac -b:a 128k out.mp4
```

### Audio extract / replace / normalize

```bash
# Extract audio to MP3 or WAV
ffmpeg -y -i in.mp4 -vn -c:a libmp3lame -b:a 192k out.mp3
ffmpeg -y -i in.mp4 -vn -c:a pcm_s16le out.wav

# Replace audio track (shortest = match video duration)
ffmpeg -y -i in.mp4 -i music.mp3 -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest out.mp4

# Loudness normalization (EBU R128)
ffmpeg -y -i in.mp4 -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:v copy -c:a aac -b:a 192k out.mp4
```

### Subtitles, watermark, speed, GIF, thumbnails

```bash
# Burn SRT subtitles (check font/filter availability)
ffmpeg -y -i in.mp4 -vf "subtitles=subs.srt" -c:v libx264 -crf 20 -c:a copy out.mp4

# Add logo watermark top-right with padding
ffmpeg -y -i in.mp4 -i logo.png -filter_complex \
  "[1:v]scale=180:-1[wm];[0:v][wm]overlay=W-w-24:24" -c:v libx264 -crf 20 -c:a copy out.mp4

# Change speed (video + audio)
ffmpeg -y -i in.mp4 -filter:v "setpts=0.5*PTS" -filter:a "atempo=2.0" out.mp4

# GIF from a short segment (palette for better quality)
ffmpeg -y -ss 00:00:02 -t 4 -i in.mp4 -vf "fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" out.gif

# Thumbnail/contact sheet for visual QA
ffmpeg -y -i in.mp4 -vf "fps=1/5,scale=480:-1,tile=4x3" -frames:v 1 contact.jpg
ffmpeg -y -ss 3 -i in.mp4 -frames:v 1 thumb.png
```

## Image recipes

### ImageMagick 7 (`magick`)

```bash
# Inspect
magick identify -verbose image.png

# Resize (preserve aspect, never enlarge) and convert to WebP
magick input.jpg -resize '1600x1600>' -quality 82 output.webp

# Center-crop square / social sizes
magick input.jpg -resize '1080x1080^' -gravity center -extent 1080x1080 output.jpg

# Strip metadata (privacy/size)
magick input.jpg -strip -quality 82 output.jpg

# Batch convert folder to WebP
magick mogrify -path output_dir -format webp -quality 82 "*.png"

# Watermark
magick input.jpg logo.png -gravity southeast -geometry +24+24 -composite output.jpg
```

### sharp (Node) / Pillow (Python)

- If the project already uses `sharp`, write a small script or one-liner to
  resize/convert/compress/rotate and inspect with `.metadata()`.
- If Python + Pillow is available, use it for cropping, thumbnails, format
  conversion, EXIF stripping (`ImageOps.exif_transpose`), and batch jobs.
- Do not add heavy dependencies to the project just for a single conversion
  when CLI tools are available; prefer project deps if already present.

### Favicon / app icon set

- Generate a clean master at 1024×1024 (or SVG if simple vector).
- Export required sizes (16, 32, 48, 180 apple-touch, 192/512 PWA) with
  `magick master.png -resize 32x32 favicon-32.png`.
- Optimize PNG/WebP sizes; update HTML/manifest references and IDs.

### AI-assisted image edits

Use `generate_image` with the source path in `images` and a change-only prompt
when the user wants content changes (remove object, restyle, extend
background). For deterministic transforms (crop, resize, compress, watermark,
format conversion), use local tools instead — cheaper and reproducible.

## MCP `ffmpeg-media` (optional)

```bash
ocm mcp add ffmpeg-media
```

Runs `npx -y ffmpeg-skill@4.40.16 mcp` — a local FFmpeg MCP (requires
`ffmpeg`/`ffprobe` on PATH and Python 3.9+); set `FFMPEG_SKILL_ROOTS` to
restrict which directories it may read and write. Typical tools cover cut, concat, format conversion, image-to-video,
silence removal, and restricted raw ffmpeg. Use it when structured MCP tools
fit better than shell commands; verify the tool list and roots before use.
For image processing also consider installing ImageMagick and using CLI/code.

## Verification and quality checklist

- [ ] Output exists at the intended path; source untouched (unless approved)
- [ ] `ffprobe`/`magick identify` matches target format, dimensions, duration,
      fps, codecs, audio streams, and reasonable file size
- [ ] Visual QA: extract frames/contact sheet or open image with `read` (vision)
      — check framing, crop focal point, overlays, subtitles, artifacts
- [ ] Audio QA: not silent/truncated, levels reasonable, sync preserved
- [ ] Text overlays/subtitles legible and not clipped; localized as needed
- [ ] No accidental debug/temporary files left in project; outputs wired into
      code/docs references when applicable
- [ ] Run project checks (typecheck/lint/tests) if code or references changed
- [ ] Report exact commands/parameters for reproducibility

## Troubleshooting

| Symptom | Check / action |
| --- | --- |
| `Unknown encoder` / filter missing | Check `ffmpeg -encoders` / `-filters`; install full ffmpeg build or choose available codec |
| Output won't play in browser | Use H.264/AAC MP4 with `-movflags +faststart`; avoid unsupported pixel formats (`-pix_fmt yuv420p`) |
| Audio out of sync | Avoid stream-copy after cuts; re-encode audio/video or use accurate `-ss` before `-i` |
| Huge output | Lower CRF/resolution, use WebP/AVIF for images, two-pass or bitrate cap for video |
| Crop cuts the subject | Adjust focal point/gravity; inspect a frame or contact sheet after crop |
| Subtitle burn fails | Verify `subtitles` filter and fonts are installed; escape special characters in path |
| MCP tool cannot access file | Check `FFMPEG_SKILL_ROOTS` workspace roots and absolute path |
| Vision check unavailable | Use `ffprobe` metadata + frame extraction/contact sheet at minimum; state limitation |

## OCM handoff

- `media-editor` performs edits, verifies outputs, and reports commands/assets;
  use `image-designer` for AI-generated new art and wiring into UI.
- `test-runner` verifies project checks after references/asset changes.
- Report template:

```markdown
## Media Task: <request>
### Output
- Path: `...` — format, dimensions, duration, size
- Source kept untouched: yes/no
- Tools/commands: ...
### Verification
- Metadata: ...
- Visual/audio QA: ...
### Project changes
- `path` — references/docs updated (if any)
### Notes / limitations
- ...
```
