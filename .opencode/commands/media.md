---
description: Edit, convert, optimize, or process images, video, and audio locally
agent: media-editor
subagent: true
---

Edit or process the media asset(s): $ARGUMENTS

1. Analyze the project and the source media: target slot/platform, format,
   dimensions/aspect ratio/duration, naming conventions, and `AGENTS.md` rules.
2. Inspect the source with `ffprobe` (video/audio) or `magick identify`/Pillow/
   sharp metadata (images). Check which local tools or MCPs (`ffmpeg`,
   ImageMagick, `sharp`, `ffmpeg-media`) are available.
3. Define the output path/spec before editing. Preserve the original unless
   the user explicitly approved replacement.
4. Follow the `media-editing` skill (or `image-generation` for AI edits) to
   perform the edit/convert/optimize operation deterministically.
5. Verify output metadata and visual/audio quality (frames, contact sheet, or
   `read` vision). Wire into the project and update references/alt text if
   needed, then run relevant project checks.
6. Report output path, format/dimensions/duration/size, commands, verification
   evidence, changed files, and limitations.
