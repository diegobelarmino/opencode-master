---
description: Edit video with ffmpeg, captions/subtitles, voiceover/music/SFX audio (ElevenLabs MCP), images and audio
agent: media-editor
subagent: true
---

Edit or process the media asset(s): $ARGUMENTS

1. Analyze the project and the source media: target slot/platform, format,
   dimensions/aspect ratio/duration, naming conventions, captions language/style,
   audio goals and `AGENTS.md` rules.
2. Inspect the source with `ffprobe` (video/audio streams, subtitles, loudness)
   or `magick identify`/Pillow/sharp metadata (images). Check which local tools
   or MCPs (`ffmpeg`, ImageMagick, `sharp`, `ffmpeg-media`, `elevenlabs`) are
   available/authorized.
3. Define the output path/spec before editing. Preserve the original unless
   the user explicitly approved replacement. For ElevenLabs cloud speech,
   transcription, music/SFX or uploads, confirm approval/credits and avoid
   duplicate paid generations.
4. Follow the `media-editing` skill (or `image-generation` for AI edits) to
   perform the edit/convert/optimize operation deterministically: cut/transcode,
   edit/burn or soft-mux subtitles, generate voice/music/SFX via the ElevenLabs
   MCP when appropriate, mix with ducking/loudness and sync with ffmpeg.
5. Verify output metadata and visual/audio quality (frames, contact sheet, or
   `read` vision), subtitle timing/legibility, audio levels/sync. Wire into the
   project and update references/alt text if needed, then run relevant checks.
6. Report output path, format/dimensions/duration/size, captions/audio sources,
   commands, verification evidence, changed files, external services/credits
   used, and limitations.
