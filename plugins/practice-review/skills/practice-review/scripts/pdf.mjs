#!/usr/bin/env node
// Markdown → PDF with whatever converter this machine has. Used by the
// training-insights and adoption-level skills, and imported by the API to
// render reports on the server (the API image installs pandoc + weasyprint).
//
//   node pdf.mjs check [--engine <spec>]
//   node pdf.mjs render <file.md>... [--css <file.css>] [--engine <spec>]
//
// <spec> (or HACKATHON_JUDGE_PDF_ENGINE / SKILL_PDF_ENGINE): pandoc:<engine>,
// chrome:<path or name>, or none.

import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, realpathSync } from 'node:fs'
import { join, dirname, basename, resolve } from 'node:path'
import { tmpdir, platform } from 'node:os'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Is a command on this machine? Spawning `--version` works on every platform,
// unlike `which` or `command -v`.
export function hasCommand(cmd) {
  const r = spawnSync(cmd, ['--version'], { stdio: 'ignore', shell: false })
  return !r.error
}

const PANDOC_ENGINES = ['weasyprint', 'wkhtmltopdf', 'prince', 'typst', 'xelatex', 'lualatex', 'pdflatex']
const HTML_ENGINES = new Set(['weasyprint', 'wkhtmltopdf', 'prince'])

function chromeCandidates() {
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge', 'microsoft-edge']
  const paths = platform() === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : platform() === 'win32'
      ? ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe']
      : []
  return [...names, ...paths.filter(p => existsSync(p))]
}

// Pick a PDF route. Override with --engine, SKILL_PDF_ENGINE or HACKATHON_JUDGE_PDF_ENGINE:
// "pandoc:<engine>", "chrome:<path or name>", or "none".
export function findPdfEngine(override = process.env.SKILL_PDF_ENGINE ?? process.env.HACKATHON_JUDGE_PDF_ENGINE, { has = hasCommand, chromes = chromeCandidates() } = {}) {
  if (override) {
    if (override === 'none') return { kind: 'none', reason: 'PDF output switched off' }
    const [kind, ...rest] = override.split(':')
    const value = rest.join(':')
    if ((kind === 'pandoc' || kind === 'chrome') && value) return { kind, engine: value, override: true }
    throw new Error(`Unrecognised PDF engine "${override}"; use pandoc:<engine>, chrome:<path> or none`)
  }
  if (!has('pandoc')) return { kind: 'none', reason: 'pandoc not found (needed to turn Markdown into HTML or PDF)' }
  const engine = PANDOC_ENGINES.find(e => has(e))
  if (engine) return { kind: 'pandoc', engine }
  const chrome = chromes.find(c => has(c))
  if (chrome) return { kind: 'chrome', engine: chrome }
  return { kind: 'none', reason: `pandoc found, but no PDF engine (${PANDOC_ENGINES.join(', ')}) or Chrome/Chromium/Edge` }
}

// The environment a converter is given: what pandoc, a PDF engine or Chrome
// needs to run on Linux, macOS and Windows, and nothing else. On the server the
// parent process holds ANTHROPIC_API_KEY, JWT secrets and S3 keys, and a
// converter that can be talked into reading a file or a URL must not see them
// (security audit, 23 November 2026). Matched case-insensitively for Windows.
const ENV_ALLOW = new Set([
  'PATH', 'PATHEXT', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'TMPDIR', 'TEMP', 'TMP',
  'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
  'LOCALAPPDATA', 'APPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMDATA',
  'XDG_RUNTIME_DIR', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  'FONTCONFIG_FILE', 'FONTCONFIG_PATH', 'SKILL_PDF_ENGINE', 'HACKATHON_JUDGE_PDF_ENGINE',
])
export function safeEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([k, v]) => v !== undefined && ENV_ALLOW.has(k.toUpperCase())))
}

// A pandoc Lua filter run on every render. Report text is written by a model
// that has read people's prompts, so treat it as untrusted:
//   - raw HTML/LaTeX (RawBlock, RawInline) is dropped — gfm passes it through,
//     and <link rel="attachment" href="file:///…">, <img src="file://…"> or
//     <style>@import …</style> would have the engine read local files or URLs;
//   - images are kept only for plain relative paths (letters, digits, . _ - /,
//     no leading slash, no .. segment), so no scheme, absolute path, traversal
//     or percent-encoding reaches the engine — or pandoc's own fetcher;
//   - document metadata is replaced by the page title alone, because a YAML
//     block can set header-includes, css and the like.
// `--from gfm-raw_html` would be tidier but does not work on pandoc 3.9.
const SAFE_FILTER = `
local function safe_src(src)
  if not src:match('^[%w._/-]+$') then return false end
  if src:sub(1, 1) == '/' then return false end
  for seg in src:gmatch('[^/]+') do
    if seg == '..' then return false end
  end
  return true
end

return {
  {
    Meta = function(meta)
      return pandoc.Meta({ pagetitle = meta.pagetitle })
    end,
    RawBlock = function() return {} end,
    RawInline = function() return {} end,
    Image = function(img)
      if safe_src(img.src) then return nil end
      return img.caption
    end,
  },
}
`

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: safeEnv() })
  if (r.error || r.status !== 0) throw new Error(`${cmd} failed: ${r.error?.message ?? r.stderr}`)
}

// css: optional stylesheet for the HTML-based routes (LaTeX and typst ignore it).
export function renderPdf(mdPath, route, { css } = {}) {
  if (route.kind === 'none') throw new Error(`No PDF converter: ${route.reason}`)
  const pdf = mdPath.replace(/\.md$/, '.pdf')
  const md = readFileSync(mdPath, 'utf8')
  const title = md.match(/^# (.+)$/m)?.[1] ?? basename(mdPath, '.md')
  const dir = mkdtempSync(join(tmpdir(), 'judge-pdf-'))
  try {
    // Links between reports point at the PDFs inside a PDF.
    const source = join(dir, 'report.md')
    writeFileSync(source, md.replace(/(\]\([^)\s]*-report)\.md\)/g, '$1.pdf)'))
    const filter = join(dir, 'safe.lua')
    writeFileSync(filter, SAFE_FILTER)
    const common = ['--from', 'gfm', '--standalone', '--lua-filter', filter, '--metadata', `pagetitle=${title}`, '--resource-path', dirname(resolve(mdPath))]
    if (route.kind === 'pandoc') {
      const style = css && HTML_ENGINES.has(route.engine) ? ['--css', css] : []
      run('pandoc', [source, ...common, ...style, `--pdf-engine=${route.engine}`, '-o', pdf])
    } else {
      const html = join(dir, 'report.html')
      run('pandoc', [source, ...common, ...(css ? ['--css', css] : []), '--embed-resources', '-o', html])
      run(route.engine, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${resolve(pdf)}`, pathToFileURL(html).href])
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  return pdf
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { engine: { type: 'string' }, css: { type: 'string' } },
  })
  const [command, ...files] = positionals
  if (command === 'check') {
    process.stdout.write(`${JSON.stringify(findPdfEngine(values.engine))}\n`)
  } else if (command === 'render' && files.length) {
    const route = findPdfEngine(values.engine)
    for (const f of files) process.stdout.write(`${renderPdf(f, route, { css: values.css })}\n`)
  } else {
    throw new Error('Usage: pdf.mjs check [--engine <spec>] | render <file.md>... [--css <file.css>] [--engine pandoc:<engine>|chrome:<path>|none]')
  }
}

// Real paths, so the script also runs through a symlinked skill folder.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main()
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
