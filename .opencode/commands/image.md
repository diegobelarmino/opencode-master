---
description: Analyze the project, generate a fitting image and place it in the codebase
agent: image-designer
subagent: true
---

Create and integrate the image asset for: $ARGUMENTS

1. Analyze the project first: framework, asset folders and naming, design tokens,
   target component/slot, existing style, dimensions/aspect ratio needed.
2. Decide the exact destination path/filename and a short asset spec (purpose,
   size, format, style, palette, alt text, what to avoid).
3. Generate with the built-in `generate_image` tool (`prompt`, `path`, optional
   `model`/`images`). Default model: `experimental.image_generate.model`
   (OCM default `google/gemini-3-pro-image`). Wait for the saved path.
4. Open the result with `read` (vision) and verify it fits; refine and
   regenerate/edit if needed (max 2–3 attempts).
5. Optimize (size/format/responsive variants when relevant), ensure the file is
   at the final path, wire it into the component/page/CSS/metadata with proper
   `alt`, dimensions and loading attributes.
6. Verify references and run fast project checks. Report path, dimensions,
   model, prompt summary, alt text, changed code files, checks and next steps.
