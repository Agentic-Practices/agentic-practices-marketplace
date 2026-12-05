import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir, platform } from 'node:os'
import { renderPdf, hasCommand, safeEnv } from './pdf.mjs'

// Security audit 23 November 2026 (api/reports-pdf-raw-html-unsanitised): report
// markdown comes from a model that has read people's prompts, and pandoc's gfm
// reader passes raw HTML straight to the PDF engine. A tag such as
// <link rel="attachment" href="file:///..."> could have weasyprint embed a local
// file, and the engine inherited the API's secrets. These tests drive the real
// pandoc with a stand-in engine named weasyprint that writes the HTML it was
// given, and its environment, into the "PDF".

const skip = platform() === 'win32' || !hasCommand('pandoc') ? 'needs pandoc and a POSIX shell' : false

function withFakeEngine(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'pdf-test-'))
  try {
    const engine = join(dir, 'weasyprint')
    // pandoc calls `weasyprint <in.html> <out.pdf>`.
    writeFileSync(engine, '#!/bin/sh\nfor a; do in="$out"; out="$a"; done\ncat "$in" > "$out"\necho "--- ENV ---" >> "$out"\nenv >> "$out"\n')
    chmodSync(engine, 0o755)
    return fn(dir, { kind: 'pandoc', engine })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function render(markdown, env = {}) {
  return withFakeEngine((dir, route) => {
    const md = join(dir, 'report.md')
    writeFileSync(md, markdown)
    const saved = { ...process.env }
    Object.assign(process.env, env)
    try {
      return readFileSync(renderPdf(md, route), 'utf8')
    } finally {
      for (const k of Object.keys(env)) {
        if (saved[k] === undefined) delete process.env[k]
        else process.env[k] = saved[k]
      }
    }
  })
}

const HOSTILE = [
  '---',
  'header-includes: <link rel="attachment" href="file:///etc/shadow">',
  'css: file:///etc/group',
  '---',
  '# Report',
  '',
  '<link rel="attachment" href="file:///etc/passwd">',
  '',
  'Inline <img src="file:///etc/hostname"> here.',
  '',
  '<style>@import url("file:///etc/issue");</style>',
  '',
  '<script>fetch("http://internal.invalid/")</script>',
  '',
  '![remote](http://example.invalid/x.png)',
  '',
  '![absolute](/etc/hostname)',
  '',
  '![traversal](../../../../etc/hostname)',
  '',
  '![encoded](..%2F..%2Fetc%2Fhostname)',
  '',
  '![data](data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=)',
  '',
].join('\n')

test('raw HTML, metadata includes and non-relative images never reach the engine', { skip }, () => {
  const html = render(HOSTILE).split('--- ENV ---')[0]
  for (const bad of ['/etc/passwd', '/etc/shadow', '/etc/group', '/etc/hostname', '/etc/issue', 'example.invalid', 'internal.invalid', '<script', '<style>@import', 'rel="attachment"', '..%2F', 'data:image']) {
    assert.ok(!html.includes(bad), `engine input contains ${bad}`)
  }
  assert.match(html, /<h1[^>]*>Report<\/h1>/)
})

test('the engine gets no API secrets from the environment', { skip }, () => {
  const out = render('# Hi\n', { JWT_SECRET: 'jwt-SECRET-1', ANTHROPIC_API_KEY: 'sk-ant-SECRET-2', S3_SECRET_ACCESS_KEY: 's3-SECRET-3', OTEL_INGEST_SECRET: 'otel-SECRET-4' })
  const env = out.split('--- ENV ---')[1]
  assert.ok(env.includes('PATH='), 'PATH is passed through')
  assert.doesNotMatch(env, /SECRET-\d/)
})

test('ordinary report markdown still renders', { skip }, () => {
  const html = render([
    '# Training insights — Blue Team',
    '',
    '## Themes',
    '',
    '- one',
    '- **two** with `code`',
    '',
    '| Who | Prompts |',
    '|-----|--------:|',
    '| person-A | 12 |',
    '',
    '```js',
    'const x = 1 < 2',
    '```',
    '',
    'See [the guide](https://docs.example.test/guide) and ![chart](charts/weekly.png).',
    '',
  ].join('\n')).split('--- ENV ---')[0]
  assert.match(html, /<h2[^>]*>Themes<\/h2>/)
  assert.match(html, /<li><strong>two<\/strong> with <code>code<\/code><\/li>/)
  assert.match(html, /<td>person-A<\/td>/)
  assert.match(html, /class="sourceCode js"[\s\S]*&lt;/)
  assert.match(html, /href="https:\/\/docs\.example\.test\/guide"/)
  assert.match(html, /src="charts\/weekly\.png"/)
})

test('safeEnv keeps what converters need and nothing else', () => {
  const env = safeEnv({ PATH: '/bin', HOME: '/h', LANG: 'C.UTF-8', SystemRoot: 'C:\\Windows', SKILL_PDF_ENGINE: 'pandoc:weasyprint', JWT_SECRET: 'x', AWS_SECRET_ACCESS_KEY: 'y' })
  assert.deepEqual(Object.keys(env).sort(), ['HOME', 'LANG', 'PATH', 'SKILL_PDF_ENGINE', 'SystemRoot'])
})
