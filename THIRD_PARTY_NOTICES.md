# Third-Party Notices

OpenCode Master (OCM) is an independent project. This file records third-party
work that inspired or was adapted into portions of the bundled catalog,
documentation, rules, skills and commands. The main OCM license is in
`LICENSE`; project-level notice is in `NOTICE`.

## MIT-licensed work

The following works are used under the MIT License. The MIT permission text is
reproduced at the end of this file.

- **affaan-m/ECC** — Copyright (c) 2026 Affaan Mustafa. Portions of agents,
  commands, skills, rules, hooks and plugin behavior were adapted for OpenCode 2.
- **Matt Pocock `domain-modeling` skill** — Copyright (c) 2026 Matt Pocock.
  Adapted terminology-refinement workflow in
  `skills/context-and-decisions` (full license:
  `.opencode/skills/context-and-decisions/LICENSE`; source boundaries:
  `.opencode/skills/context-and-decisions/references/source.md`).
- **Supabase Agent Skills** — credit: Supabase team. Patterns adapted in
  `agents/database-reviewer.md` and `skills/postgres-patterns/SKILL.md`.
- **Vercel Labs `react-best-practices`** — Copyright (c) Vercel Engineering
  (v1.0.0, January 2026). Adapted in `skills/react-performance` and referenced
  by `skills/react-patterns`.
- **PRPs-agentic-eng by Wirasm** — attribution for the PRP workflow commands
  (`commands/prp-*.md`).
- **Plankton by @alxfazio** — integration reference and architecture notes in
  `skills/plankton-code-quality`; the ratchet-ceiling technique cites Hunk PR
  #861 (modem-dev/hunk).
- **`@tokenchit/cli` by iyashjayesh** — MIT-licensed token-card tooling
  referenced by `skills/token-card`.
- **Playwright** — Apache-2.0 licensed (Microsoft); noted in
  `skills/playwright-visual-qa`.
- **TasteForge engine portions** — Copyright (c) 2026 Affaan Mustafa; see
  `.opencode/skills/taste-application/scripts/LICENSE` and
  `.opencode/skills/taste-application/SOURCE.md`.
- **linus707, community PR #1659** — design-direction salvage noted in
  `skills/frontend-design-direction`.
- **Other credited pattern authors** — disler (Infinite Agentic Loop),
  AnandChowdhary (Continuous Claude), enitrat (Ralphinho), antbotlab/blueprint,
  humanplane, zarazhangrui, and the authors cited in
  `skills/benchmark-optimization-loop/references/sources.md`.

## CC BY-SA 4.0

- **THE HUNTER by shoyann** (source v1.4.0), including its attribution to
  **Awesome OSINT by jivoi and contributors**, used as source material for
  `skills/osint-investigation`. This adaptation remains under **CC BY-SA 4.0**;
  the full license text is in
  `.opencode/skills/osint-investigation/LICENSE.txt`. No upstream endorsement is
  implied.

## Other attribution

- **Anthropic, "Harness Design for Long-Running Application Development"**
  (March 24, 2026; original paper by Prithvi Rajasekaran) — inspiration for the
  GAN-style harness skill and agents, with additional context credited to
  Epsilla, Martin Fowler and OpenAI harness-engineering writing.
- **xAI open-sourced For You algorithm (Apache-2.0)** and
  **mturac/recsys-pipeline-architect** — pattern attribution recorded in
  `skills/recsys-pipeline-architect`.
- **Nasiko CLI** (`https://github.com/Nasiko-Labs/nasiko`, Apache-2.0) —
  qualified source reference in `skills/nasiko-control-plane`.
- **C++ Core Guidelines** (`isocpp.github.io`) — reference basis for
  `skills/cpp-coding-standards`.
- **lavish-axi by kunchenguid**, **VisBug by GoogleChromeLabs**, and
  **Onlook** — inspiration/editing conventions credited in the canvas skills.
- **CodeScene MCP (`codescene-oss/codescene-mcp-server`)** — upstream tool
  documentation references restored in `skills/codehealth-mcp`.
- **agent-eval** (`joaquinhuigomez/agent-eval`), **Token Budget Advisor**
  (`Xabilimon1`), **MCP Drift Check** (`tomelias10`), and other tools linked in
  skill files — upstream references restored where their documentation is
  referenced.

## MIT License text

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
