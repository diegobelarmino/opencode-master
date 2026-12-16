---
name: OCM Media Editing
description: OCM-native professional media workflow for editing video and audio with ffmpeg, captions/subtitles (transcribe, time, style, burn or soft-mux), voiceover/music/SFX and loudness/ducking mixes using the ElevenLabs MCP plus local ffmpeg/ImageMagick/sharp/Pillow (optional ffmpeg-media MCP): trim, concat, transcode, crop, resize, thumbnails, GIF, optimize, batch-process, and visually verify results safely.
---

# OCM Media Editing

Use this skill when the task is to **edit, convert, optimize, or process
existing media** — images, video, or audio — or to make a video more
professional by editing captions/subtitles, adding a voiceover/music/SFX track
and finishing the audio mix. For generating brand-new images with AI, use the
`image-generation` skill and `generate_image`; for creating the audio bed itself
with the ElevenLabs hosted MCP, use the `ElevenLabs MCP` section below together
with `ffmpeg` for local editing/muxing.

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
| Captions / subtitles | Existing SRT/VTT + `ffmpeg` (`subtitles`/`mov_text`); AI transcription via `elevenlabs` MCP speech-to-text | Use `creative_transcribe_audio` (or current tool) after explicit approval; validate timing/style locally |
| AI voiceover / speech | `elevenlabs` MCP speech generation (hosted OAuth, no local CLI) | Discover `creative_*` tools; user-provided recording/TTS fallback if unavailable |
| AI music / SFX / dubbing / voice isolation | `elevenlabs` MCP creative tools (music, sound effects, dubbing, voice isolator) | Confirm credits/license; fallback to licensed local assets or silence |
| AI image edits | `generate_image` with `images` reference + change-only prompt | See `image-generation` skill |
| AI video/audio generation | ElevenLabs MCP creative flows when configured; other provider/MCP only if already set up | Verify model, cost, credits, and availability before promising |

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
  without explicit approval — this includes ElevenLabs transcription/uploads,
  dubbing, voice cloning/changer and any cloud generation. Paid generations
  spend workspace credits; confirm approval and estimate cost for long jobs.
- ElevenLabs uses the hosted OAuth MCP (`elevenlabs` preset); never put an API
  key in `opencode.jsonc`, prompts or logs, and never invent tool names/schemas
  (discover them in the session). Do not call a paid generation tool twice as a
  "retry"; check flow status instead.
- Never run destructive shell commands; if a guardrail blocks a command,
  report it instead of bypassing.
- Use deterministic commands and document exact parameters so edits are
  reproducible; keep original files and edit decisions traceable.
- For user-facing media, follow accessibility basics: captions/subtitles,
  meaningful `alt` text for images, sufficient contrast.

## Preflight

1. **Inspect the source(s):**
   - Video/audio: duration, resolution, fps, codecs, bitrate, audio streams,
     existing subtitle streams, rotation, pixel format, color metadata, loudness.
   - Images: dimensions, format, color mode, transparency, DPI, file size.
   - Project context: where the output is used (web, app, social, video
     platform), target dimensions/aspect ratio, naming conventions, existing
     assets, `AGENTS.md` rules.
2. **Define the deliverable spec:** output path/name, container/format,
   resolution/aspect ratio, fps, codec/quality/bitrate target, audio (include,
   normalize, remove; voice/music/SFX roles and target loudness), subtitles/
   captions (language, sidecar vs soft-mux vs burned/styled, safe area),
   variants needed, max file size.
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

### Audio: voiceover, music, SFX, mix, ducking, loudness

Use WAV/PCM or high-bitrate AAC for intermediate stems; encode the final track
as AAC 192k (or keep lossless for later editing). Match the voice/music timing
to picture, avoid clipping (`TP=-1.5`), and target web speech loudness around
`I=-16 LUFS` unless the brief specifies broadcast/other delivery.

```bash
# Extract audio to MP3 or WAV
ffmpeg -y -i in.mp4 -vn -c:a libmp3lame -b:a 192k out.mp3
ffmpeg -y -i in.mp4 -vn -c:a pcm_s16le out.wav

# Replace audio track (shortest = match video duration)
ffmpeg -y -i in.mp4 -i music.mp3 -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest out.mp4

# Add a voiceover starting at 1.5s while keeping/ducking the original audio
ffmpeg -y -i in.mp4 -i voiceover.wav -filter_complex \
  "[1:a]adelay=1500|1500,volume=1.0[vo];[0:a]volume=0.7[orig];[orig][vo]amix=inputs=2:duration=longest:normalize=0[mix]" \
  -map 0:v:0 -map "[mix]" -c:v copy -c:a aac -b:a 192k out.mp4

# Voiceover + looping background music with sidechain ducking (music dips under voice)
ffmpeg -y -i in.mp4 -i voiceover.wav -stream_loop -1 -i music.wav -filter_complex \
  "[1:a]volume=1.0,asplit=2[vo_mix][vo_sc];[2:a]volume=0.22[bg]; \
   [bg][vo_sc]sidechaincompress=threshold=0.08:ratio=6:attack=20:release=300[duck]; \
   [vo_mix][duck]amix=inputs=2:duration=first:normalize=0[mix]" \
  -map 0:v:0 -map "[mix]" -c:v copy -c:a aac -b:a 192k -t <duration> out.mp4

# Final broadcast/web loudness + gentle fades (adjust fade-out start to duration)
ffmpeg -y -i in.mp4 -af "loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.3,afade=t=out:st=29.5:d=0.5" -c:v copy -c:a aac -b:a 192k out.mp4
```

SFX/music cues: keep effects short and lower than narration (often -12 to
-18 dB relative to voice); add them as extra inputs with `adelay`/`atrim` or
mix via `amix`. `-t <duration>` in the ducking example is the target video
duration; use `-shortest` only when all stems already match picture. For audio
repair/cleanup, use the ElevenLabs voice isolator via MCP when approved, or
local ffmpeg filters (high-pass/low-pass, `afftdn`) and re-check levels.

### Captions/subtitles, watermark, speed, GIF, thumbnails

Prefer keeping an editable `.srt`/`.vtt` sidecar next to the deliverable.
Edit text/timing with a small validated script or editor (keep cues readable:
1–2 lines, reasonable chars per line, >=100 ms gap between cues, >=1s on screen
where possible). Use soft-mux for platforms that render selectable captions,
or burn styled subtitles for social clips when the brief requires it.

```bash
# Soft-mux SRT as a selectable/default MP4 subtitle track (keeps video/audio)
ffmpeg -y -i in.mp4 -i subtitles.srt -map 0:v:0 -map 0:a? -map 1:0 -c:v copy -c:a copy -c:s mov_text -metadata:s:s:0 language=por -disposition:s:0 default out.mp4

# Burn SRT with readable styling (run from the subtitle directory or escape paths)
ffmpeg -y -i in.mp4 -vf "subtitles=subtitles.srt:force_style='FontName=DejaVu Sans,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00101010,BorderStyle=1,Outline=2,Shadow=1,MarginV=48'" \
  -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a copy out.mp4

# ASS/SSA with advanced positioning/styling
ffmpeg -y -i in.mp4 -vf "ass=subs.ass" -c:v libx264 -crf 20 -c:a copy out.mp4

# Convert sidecar SRT -> WebVTT (verify output before delivery)
ffmpeg -y -i subtitles.srt subtitles.vtt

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

On Windows, quoting filter paths is fragile; run ffmpeg from the directory
that contains the subtitle file with a simple relative filename or escape
`C\:/path/subs.srt` in the filter. Check `ffmpeg -filters | findstr subtitles`
(or `grep`) and installed fonts before burning. For professional delivery,
check subtitles on extracted frames/contact sheet and verify both video and
caption streams with `ffprobe`.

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

## ElevenLabs MCP (hosted voice, captions, music and SFX)

Use the official hosted ElevenLabs MCP for professional narration/voiceovers,
speech-to-text/captions, sound effects, music, dubbing and voice isolation when
it is configured and the user approves. OCM ships the `elevenlabs` preset:

```bash
ocm mcp add elevenlabs
```

- **Endpoint/auth:** hosted remote MCP at `https://api.elevenlabs.io/v1/mcp`
  (regional data-residency endpoints exist, e.g.
  `https://api.us.elevenlabs.io/v1/mcp`). OpenCode handles OAuth sign-in with
  your ElevenLabs account and workspace after you restart/reload; no local
  `brew install`, CLI install, or API key in config is required for the hosted
  MCP. Never write keys/tokens into `opencode.jsonc`, prompts, or logs.
- **Discover tools and schemas first:** inspect the MCP tool list in the current
  session and follow the current schema instead of assuming tool names/params.
  The hosted creative workflow currently uses `creative_*` tools (every call
  takes a short `context` string describing the user's goal); workspace
  capabilities can be checked with `creative_get_flow_node_types` and model
  prompt guidance with `creative_get_model_guide`.
- **Speech/voiceover:** call `creative_list_voices` to obtain a real `voice_id`
  (never invent one), then `creative_generate_speech` with the script and voice.
  Default model is `eleven_multilingual_v2`; use `eleven_v3` when the script uses
  inline direction tags such as `[whispering]`. Save/export the chosen take
  locally, inspect duration/levels with `ffprobe`, then mux with ffmpeg.
- **Speech-to-text/captions:** use `creative_transcribe_audio` with the audio
  node id as `connect_from` (or the file picker flow). For a local file, upload
  via `creative_upload_flow_reference` and confirm the asset exists with
  `creative_get_flow` before transcribing; while a picker is open do not call
  the tool again or poll it. Turn the returned transcript/timestamps/speaker
  labels into `.srt`/`.vtt`, validate timings, then soft-mux or burn with ffmpeg.
- **Music, SFX, dubbing, voice isolation/changer:** use the corresponding
  creative flow tools exposed by the current MCP workspace; describe genre,
  mood, length, instrumental/vocals, sound design or target language in the
  prompt. Dubbing works from the original audio and preserves timing; voice
  isolation cleans noisy speech before captions/dubbing.
- **Flows and cost:** create a flow with `creative_create_flow` before chaining
  related generations (e.g. voiceover over uploaded video, then transcription)
  and reuse the same `flow_id`/upstream node ids (`connect_from`; node ids only
  come from tool results). Generation tools may return immediately with
  `flow_id`, `node_id`, `session_ids` and a canvas URL; poll
  `creative_get_flow_run_status` until `all_completed` or `has_failures` instead
  of calling a generation tool again. **Generations spend workspace credits**
  (and uploads send media to ElevenLabs): estimate cost with `estimate_only: true`
  for long/batch work, keep variations intentional, never retry a paid call,
  and get explicit user approval before uploading private media or spending
  credits. Check the plan/license for commercial use.
- **Local file handling:** when a flow/node returns an asset URL or download
  handle, download the selected result into a new local project/temp path and
  verify with `ffprobe`. If no downloadable asset is available, report the flow
  link/blocker and ask the user to export it — never claim a voiceover, caption
  or music file exists locally until it is verified.
- **Fallback:** if the MCP is not installed/authorized or credits are
  unavailable, report the exact blocker and continue only with user-provided
  local audio/subtitles via ffmpeg. (The official plugin's
  `brew install elevenlabs/tap/elevenlabs` step is for a macOS CLI and is not
  needed for this hosted MCP/OpenCode path.)

## MCP `ffmpeg-media` (optional)

```bash
ocm mcp add ffmpeg-media
```

Runs `npx -y ffmpeg-skill@4.40.16 mcp` — a local FFmpeg MCP (requires
`ffmpeg`/`ffprobe` on PATH and Python 3.9+); set `FFMPEG_SKILL_ROOTS` to
restrict which directories it may read and write. Typical tools cover cut,
concat, format conversion, image-to-video, silence removal, and restricted raw
ffmpeg. Use it when structured MCP tools fit better than shell commands; verify
the tool list and roots before use. It pairs well with the `elevenlabs` MCP:
generate speech/captions/music/SFX with ElevenLabs, then do deterministic
cut/subtitle burn/mux/ducking/loudness locally with ffmpeg. For image processing
also consider installing ImageMagick and using CLI/code.

## Verification and quality checklist

- [ ] Output exists at the intended path; source untouched (unless approved)
- [ ] `ffprobe`/`magick identify` matches target format, dimensions, duration,
      fps, codecs, audio streams, and reasonable file size
- [ ] Visual QA: extract frames/contact sheet or open image with `read` (vision)
      — check framing, crop focal point, overlays, subtitles, artifacts
- [ ] Audio QA: not silent/truncated/clipped; loudness targets met; voice/music/SFX
      balance and ducking work; sync preserved
- [ ] Captions/subtitles: sidecar exists or subtitle stream present; timings
      match speech; burned text is legible, contrast-safe and inside safe area
- [ ] External assets: ElevenLabs outputs (voice/music/SFX/transcript) were
      downloaded/exported locally, verified with `ffprobe`/text check, and
      approval/credits/license noted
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
| Subtitle burn fails | Verify `subtitles`/`libass` filter and fonts are installed; run from subtitle directory or escape special characters/Windows paths |
| Subtitle timing drifts | Check source fps/start offset and cue stamps; re-time/regenerate the SRT/VTT from a clean transcript; avoid inaccurate stream-copy cuts |
| Music masks narration / audio clips | Lower music gain, tune `sidechaincompress` threshold/ratio, use `loudnorm=I=-16:TP=-1.5`, inspect peaks with `ffmpeg -af volumedetect`/`ebur128=peak=true` |
| ElevenLabs MCP asks for auth / 401/403 | Restart OpenCode after `ocm mcp add elevenlabs` and complete the ElevenLabs OAuth sign-in in the browser; confirm workspace/permissions in `/mcps`; never put an API key in config |
| ElevenLabs generation fails/no credits | Check `creative_get_flow_run_status` for failure details, use `estimate_only: true` before long jobs, and ask the user to choose a lower-cost/local option; do not re-call a paid generation as a "retry" |
| ElevenLabs returns flow/canvas but no local file | Retrieve the selected variation's asset URL/download from the flow/node, save locally and verify with `ffprobe`; if no download is available, report the blocker/flow link instead of inventing a path |
| MCP `ffmpeg-media` cannot access file | Check `FFMPEG_SKILL_ROOTS` workspace roots and absolute path |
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
- Captions/audio: timing/style, loudness, sync, external services/credits used
### Media outputs
- Captions/subtitles: `path` (sidecar/burned/soft-muxed) and language/format
- Audio: voiceover/music/SFX sources, mix/ducking/loudness targets
### Project changes
- `path` — references/docs updated (if any)
### Notes / limitations
- ...
```
