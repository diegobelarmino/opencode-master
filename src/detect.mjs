// `ocm detect` — project-aware setup suggestions.
//
// Reads only well-known manifest files in the project root (never executes
// project code, never reads .env or secret files) and turns what it finds
// into a concrete OCM configuration suggestion: rules packs that exist in
// this package, MCP presets from the curated catalog, a skills profile and
// a first task worth delegating. Everything here is a *suggestion* — the
// setup wizard shows it and the user still confirms every choice.
import fs from "node:fs"
import path from "node:path"
import { listRulePacks } from "./rules.mjs"
import { MCP_CATALOG } from "./mcp-catalog.mjs"

const MAX_MANIFEST_BYTES = 256 * 1024

function readManifest(dir, name) {
  const file = path.join(dir, name)
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size > MAX_MANIFEST_BYTES) return null
    return fs.readFileSync(file, "utf8")
  } catch {
    return null
  }
}

function exists(dir, name) {
  try {
    return fs.existsSync(path.join(dir, name))
  } catch {
    return false
  }
}

function parseJson(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function hasDep(pkg, name) {
  if (!pkg) return false
  return Boolean(pkg.dependencies?.[name] || pkg.devDependencies?.[name] || pkg.peerDependencies?.[name])
}

function depNames(pkg) {
  if (!pkg) return []
  return [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
    ...Object.keys(pkg.peerDependencies || {}),
  ]
}

function add(list, item) {
  if (item && !list.includes(item)) list.push(item)
}

/**
 * Detect the stack of the project at `dir` and suggest an OCM setup.
 * Returns a plain object; `formatDetection` renders it for the terminal.
 */
export function detectProject(dir = process.cwd()) {
  const root = path.resolve(dir)
  const evidence = []
  const languages = []
  const frameworks = []
  const databases = []
  const testing = []
  const infra = []
  const signals = new Set()

  const note = (signal, why) => {
    signals.add(signal)
    evidence.push(why)
  }

  // ---- JavaScript / TypeScript -------------------------------------------
  const pkg = parseJson(readManifest(root, "package.json"))
  if (pkg) {
    note("node", "package.json")
    add(languages, "JavaScript")
    if (hasDep(pkg, "typescript") || exists(root, "tsconfig.json")) {
      add(languages, "TypeScript")
      note("typescript", "typescript dependency or tsconfig.json")
    }
    const deps = depNames(pkg)
    const frameworkDeps = [
      ["next", "Next.js"],
      ["react", "React"],
      ["vue", "Vue"],
      ["nuxt", "Nuxt"],
      ["@angular/core", "Angular"],
      ["react-native", "React Native"],
      ["expo", "Expo"],
      ["@nestjs/core", "NestJS"],
      ["express", "Express"],
      ["fastify", "Fastify"],
      ["svelte", "Svelte"],
      ["vite", "Vite"],
      ["tailwindcss", "Tailwind CSS"],
    ]
    for (const [dep, label] of frameworkDeps) {
      if (hasDep(pkg, dep)) {
        add(frameworks, label)
        note(label.toLowerCase().replace(/[^a-z0-9]+/g, "-"), `${dep} dependency`)
      }
    }
    if (deps.some((d) => d.startsWith("@prisma/") || d === "prisma") || exists(root, "prisma/schema.prisma")) {
      add(databases, "Prisma")
      note("prisma", "Prisma dependency or prisma/schema.prisma")
    }
    if (hasDep(pkg, "pg") || hasDep(pkg, "postgres")) add(databases, "PostgreSQL")
    if (hasDep(pkg, "mysql2") || hasDep(pkg, "mysql")) add(databases, "MySQL")
    if (hasDep(pkg, "mongodb") || hasDep(pkg, "mongoose")) add(databases, "MongoDB")
    if (hasDep(pkg, "redis") || hasDep(pkg, "ioredis")) add(databases, "Redis")
    if (hasDep(pkg, "@playwright/test") || hasDep(pkg, "playwright")) {
      add(testing, "Playwright")
      note("playwright", "Playwright dependency")
    }
    if (hasDep(pkg, "vitest")) add(testing, "Vitest")
    if (hasDep(pkg, "jest")) add(testing, "Jest")
    if (exists(root, "vercel.json")) add(infra, "Vercel")
  }
  if (exists(root, "supabase")) add(databases, "Supabase")

  // ---- Python -------------------------------------------------------------
  const pyproject = readManifest(root, "pyproject.toml") || ""
  const requirements = readManifest(root, "requirements.txt") || ""
  const pyText = `${pyproject}\n${requirements}`.toLowerCase()
  if (pyproject || requirements || exists(root, "Pipfile") || exists(root, "setup.py")) {
    note("python", "pyproject.toml / requirements.txt")
    add(languages, "Python")
    const pyFrameworks = [
      ["fastapi", "FastAPI"],
      ["django", "Django"],
      ["flask", "Flask"],
      ["streamlit", "Streamlit"],
    ]
    for (const [dep, label] of pyFrameworks) {
      if (pyText.includes(dep)) {
        add(frameworks, label)
        note(label.toLowerCase(), `${dep} in Python manifest`)
      }
    }
    if (/(pandas|numpy|scikit-learn|sklearn|polars)/.test(pyText)) {
      note("data", "data/ML libraries in Python manifest")
      add(frameworks, "Data/ML (pandas/numpy/sklearn)")
    }
    if (pyText.includes("pytest")) add(testing, "pytest")
    if (pyText.includes("sqlalchemy")) add(databases, "SQLAlchemy")
    if (pyText.includes("psycopg")) add(databases, "PostgreSQL")
  }

  // ---- Other ecosystems ----------------------------------------------------
  const ecosystems = [
    ["go.mod", "Go", "golang", "Go"],
    ["Cargo.toml", "Rust", "rust", "Rust"],
    ["composer.json", "PHP", "php", "PHP"],
    ["Gemfile", "Ruby", "ruby", "Ruby"],
    ["pom.xml", "Java", "java", "Java (Maven)"],
    ["build.gradle", "Java/Kotlin", "java", "Java/Kotlin (Gradle)"],
    ["build.gradle.kts", "Kotlin", "kotlin", "Kotlin (Gradle)"],
    ["pubspec.yaml", "Dart", "dart", "Dart/Flutter"],
  ]
  for (const [file, language, signal, label] of ecosystems) {
    if (exists(root, file)) {
      note(signal, file)
      add(languages, language)
      add(frameworks, label)
    }
  }
  if (exists(root, "composer.json")) {
    const composer = parseJson(readManifest(root, "composer.json"))
    const reqs = Object.keys(composer?.require || {})
    if (reqs.some((r) => r.startsWith("laravel/"))) add(frameworks, "Laravel")
  }
  try {
    const entries = fs.readdirSync(root)
    if (entries.some((e) => e.endsWith(".csproj") || e.endsWith(".sln"))) {
      note("csharp", "*.csproj / *.sln")
      add(languages, "C#")
      add(frameworks, ".NET")
    }
  } catch {
    // unreadable directory: detection simply finds less
  }

  // ---- Infra / automation --------------------------------------------------
  if (exists(root, "Dockerfile")) add(infra, "Docker")
  if (exists(root, "docker-compose.yml") || exists(root, "docker-compose.yaml") || exists(root, "compose.yml")) {
    add(infra, "Docker Compose")
  }
  if (exists(root, ".github/workflows")) add(infra, "GitHub Actions")
  if (exists(root, "n8n") || exists(root, ".n8n")) {
    note("n8n", "n8n directory")
    add(frameworks, "n8n")
  }

  // ---- Suggestions ---------------------------------------------------------
  const availablePacks = new Set(listRulePacks().map((p) => p.id))
  const rulesPacks = []
  const suggestPack = (pack) => {
    if (availablePacks.has(pack)) add(rulesPacks, pack)
  }
  if (signals.size > 0) suggestPack("common")
  if (signals.has("typescript")) suggestPack("typescript")
  if (signals.has("react") || signals.has("next-js")) suggestPack("react")
  if (signals.has("vue")) suggestPack("vue")
  if (signals.has("nuxt")) suggestPack("nuxt")
  if (signals.has("angular")) suggestPack("angular")
  if (signals.has("react-native") || signals.has("expo")) suggestPack("react-native")
  if (signals.has("python")) suggestPack("python")
  if (signals.has("golang")) suggestPack("golang")
  if (signals.has("rust")) suggestPack("rust")
  if (signals.has("php")) suggestPack("php")
  if (signals.has("ruby")) suggestPack("ruby")
  if (signals.has("java")) suggestPack("java")
  if (signals.has("kotlin")) suggestPack("kotlin")
  if (signals.has("csharp")) suggestPack("csharp")
  if (signals.has("dart")) suggestPack("dart")
  const isWeb = ["next-js", "react", "vue", "nuxt", "angular", "svelte", "vite"].some((s) => signals.has(s))
  if (isWeb) suggestPack("web")

  const mcps = []
  const suggestMcp = (id, why) => {
    if (MCP_CATALOG[id]) mcps.push({ id, why })
  }
  if (frameworks.length > 0) suggestMcp("context7", "version-aware docs for the detected frameworks")
  if (isWeb || signals.has("playwright")) suggestMcp("playwright", "browser/E2E checks for the web stack")
  if (isWeb) suggestMcp("chrome-devtools", "console, network and performance debugging")
  if (signals.has("n8n")) suggestMcp("n8n-mcp", "n8n workflows detected in the project")
  suggestMcp("ocm-memory", "project memory vault, useful in any stack")

  const firstTask = suggestFirstTask({ signals, frameworks, databases, testing })

  return {
    dir: root,
    detected: signals.size > 0,
    languages,
    frameworks,
    databases,
    testing,
    infra,
    evidence,
    suggestions: {
      scope: signals.size > 0 ? "project" : "global",
      rulesPacks,
      mcps,
      skillsProfile: signals.size > 0 ? "core" : "minimal",
      firstTask,
      setupCommand: buildSetupCommand({ rulesPacks, mcps, signals }),
    },
  }
}

function suggestFirstTask({ signals, frameworks, databases, testing }) {
  if (signals.has("next-js")) {
    return "Peça ao orchestrator uma revisão das rotas e dos data-fetching patterns do app Next.js, com os 3 riscos principais e o plano de correção."
  }
  if (signals.has("fastapi")) {
    return "Peça uma auditoria dos endpoints FastAPI: validação de entrada, autenticação e cobertura de testes, com correções priorizadas."
  }
  if (signals.has("data")) {
    return "Peça uma EDA do dataset principal com as 5 perguntas que os dados respondem e os gráficos que provam cada resposta."
  }
  if (signals.has("django")) {
    return "Peça uma revisão de queries do Django (N+1, índices faltando) com as correções medidas por número de queries."
  }
  if (signals.has("golang")) {
    return "Peça uma revisão de concorrência e tratamento de erros do serviço Go, com testes para os caminhos críticos."
  }
  if (signals.has("rust")) {
    return "Peça uma revisão de ownership e tratamento de erros do crate, com os pontos onde `unwrap` deveria virar `Result`."
  }
  if (databases.length > 0) {
    return "Peça um mapa do schema do banco com as queries mais caras prováveis e os índices que faltam."
  }
  if (testing.length > 0) {
    return "Peça um mapa de cobertura: quais módulos críticos estão sem teste e os 5 testes que mais reduzem risco."
  }
  if (frameworks.length > 0) {
    return `Peça um mapa da arquitetura (${frameworks.join(", ")}) com os 3 gargalos prováveis e o próximo passo de cada um.`
  }
  return "Peça um mapa do projeto: estrutura, pontos de entrada e os 3 primeiros trabalhos que valem delegar."
}

function buildSetupCommand({ rulesPacks, mcps, signals }) {
  const parts = ["ocm setup"]
  if (signals.size > 0) parts.push("--scope project")
  if (mcps.length > 0) parts.push(`--mcp ${mcps.map((m) => m.id).join(",")}`)
  const cmd = parts.join(" ")
  const rules = rulesPacks.length > 0 ? ` && ocm rules add ${rulesPacks.join(" ")}` : ""
  return `${cmd}${rules}`
}

export function formatDetection(result) {
  const lines = []
  lines.push(`Projeto: ${result.dir}`)
  if (!result.detected) {
    lines.push("Nenhum manifesto conhecido encontrado — sugestão genérica (escopo global, perfil mínimo).")
  } else {
    if (result.languages.length) lines.push(`Linguagens: ${result.languages.join(", ")}`)
    if (result.frameworks.length) lines.push(`Frameworks/stack: ${result.frameworks.join(", ")}`)
    if (result.databases.length) lines.push(`Banco de dados: ${result.databases.join(", ")}`)
    if (result.testing.length) lines.push(`Testes: ${result.testing.join(", ")}`)
    if (result.infra.length) lines.push(`Infra: ${result.infra.join(", ")}`)
    lines.push(`Evidências: ${result.evidence.join("; ")}`)
  }
  const s = result.suggestions
  lines.push("")
  lines.push("Sugestão OCM para este projeto:")
  lines.push(`  escopo: ${s.scope}`)
  lines.push(`  rules packs: ${s.rulesPacks.join(", ") || "nenhum"}`)
  lines.push(`  MCPs: ${s.mcps.map((m) => m.id).join(", ") || "nenhum"}`)
  for (const m of s.mcps) lines.push(`    - ${m.id}: ${m.why}`)
  lines.push(`  perfil de skills: ${s.skillsProfile}`)
  lines.push(`  comando: ${s.setupCommand}`)
  lines.push(`  primeira tarefa: ${s.firstTask}`)
  return lines.join("\n")
}

/**
 * `ocm demo` — the 60-second first win: detect the project, show the exact
 * setup command for it and the first task to delegate. Prints only; writes
 * nothing.
 */
export function demoPlan(dir = process.cwd()) {
  const result = detectProject(dir)
  const lines = []
  lines.push("OCM demo — sua primeira vitória em ~60 segundos")
  lines.push("")
  lines.push(formatDetection(result))
  lines.push("")
  lines.push("Passo a passo:")
  lines.push(`  1. Rode: ${result.suggestions.setupCommand}`)
  lines.push("  2. Abra o OpenCode neste projeto e chame o orchestrator.")
  lines.push(`  3. Primeira tarefa: ${result.suggestions.firstTask}`)
  lines.push("  4. Confira o resultado com `ocm doctor --ping` e peça o próximo passo ao orchestrator.")
  return { result, text: lines.join("\n") }
}
