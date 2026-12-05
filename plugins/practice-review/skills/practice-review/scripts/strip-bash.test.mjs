import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { stripBash, stripBundle } from './strip-bash.mjs'

const TRANSCRIPT = [
  '---',
  'session: abc',
  'user: person-A',
  '---',
  '# Session abc',
  '',
  '## Turn 1 — 10:00',
  '',
  '```',
  'run the tests',
  '- tool Bash — ok — 12ms',
  '```',
  '',
  '### Activity',
  '- tool Read — ok',
  '- tool Bash — ok — 35ms',
  '- tool Bash — FAILED — exit 1',
  '- tool Bash — ok — 20ms',
  '',
  '## Turn 2 — 10:05',
  '',
  '### Activity',
  '- tool Bash — ok — 5ms',
  '',
].join('\n')

test('stripBash folds successful calls, keeps failures and counts both', () => {
  const r = stripBash(TRANSCRIPT)
  assert.equal(r.bash_calls, 4)
  assert.equal(r.bash_failures, 1)
  assert.deepEqual(Object.keys(r).sort(), ['bash_calls', 'bash_failures', 'markdown'])

  const lines = r.markdown.split('\n')
  assert.ok(lines.includes('- tool Bash — FAILED — exit 1'))
  assert.equal(lines.filter(l => l === '- tool Bash — ok ×2 (lines removed)').length, 1)
  assert.equal(lines.filter(l => l === '- tool Bash — ok ×1 (lines removed)').length, 1)
  assert.ok(!lines.includes('- tool Bash — ok — 35ms'))
})

test('stripBash leaves lines inside fenced prompt text alone', () => {
  const r = stripBash(TRANSCRIPT)
  assert.ok(r.markdown.includes('```\nrun the tests\n- tool Bash — ok — 12ms\n```'))
})

test('stripBash adds counts to existing front matter', () => {
  const r = stripBash(TRANSCRIPT)
  assert.ok(r.markdown.startsWith('---\nsession: abc\nuser: person-A\nbash_calls: 4\nbash_failures: 1\nbash_ok_lines_removed: true\n---\n'))
})

test('stripBash creates front matter when there is none', () => {
  const r = stripBash('### Activity\n- tool Bash — ok — 1ms\n')
  assert.ok(r.markdown.startsWith('---\nbash_calls: 1\nbash_failures: 0\nbash_ok_lines_removed: true\n---\n'))
})

test('stripBash is idempotent and keeps the original counts', () => {
  const once = stripBash(TRANSCRIPT)
  const twice = stripBash(once.markdown)
  assert.equal(twice.markdown, once.markdown)
  assert.equal(twice.bash_calls, 4)
  assert.equal(twice.bash_failures, 1)
})

function makeBundle() {
  const dir = mkdtempSync(join(tmpdir(), 'strip-bash-'))
  const path = 'transcripts/person-A/2026-10-20-abc.md'
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), TRANSCRIPT)
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ bundle_version: 2, sessions: [{ transcript: path }] }))
  return { dir, path }
}

test('stripBundle writes the same text as stripBash and a counts file', () => {
  const { dir, path } = makeBundle()
  try {
    const r = stripBundle(dir)
    assert.equal(r.bash_calls, 4)
    assert.equal(r.ok_lines_removed, 3)
    assert.equal(readFileSync(join(dir, path), 'utf8'), stripBash(TRANSCRIPT).markdown)
    const counts = JSON.parse(readFileSync(join(dir, 'bash-counts.json'), 'utf8'))
    assert.deepEqual(counts.by_member['person-A'], { bash_calls: 4, bash_failures: 1 })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI still strips a bundle in place and prints totals', () => {
  const { dir, path } = makeBundle()
  try {
    const script = fileURLToPath(new URL('./strip-bash.mjs', import.meta.url))
    const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const out = JSON.parse(r.stdout)
    assert.equal(out.bash_calls, 4)
    assert.equal(out.bash_failures, 1)
    assert.ok(readFileSync(join(dir, path), 'utf8').includes('bash_ok_lines_removed: true'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('importing the scripts has no side effects', async () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    `await import(${JSON.stringify(new URL('./strip-bash.mjs', import.meta.url).href)});
     await import(${JSON.stringify(new URL('./pdf.mjs', import.meta.url).href)});`], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout, '')
})

test('stripBash keeps the program names of the lines it folds, once each', () => {
  const md = [
    '## Turn 1 — 10:00',
    '',
    '### Activity',
    '- tool Bash — ok — 12ms — cmd: git status',
    '- tool Bash — ok — 2.1s — cmd: cd, npm test',
    '- tool Bash — FAILED — ShellError — 3ms — cmd: git push',
    '- tool Bash — ok — 5ms — cmd: npm test',
    '- tool Bash — ok — 5ms',
    '',
  ].join('\n')
  const lines = stripBash(md).markdown.split('\n')
  assert.ok(lines.includes('- tool Bash — ok ×4 (lines removed) — cmd: git status, cd, npm test'))
  assert.ok(lines.includes('- tool Bash — FAILED — ShellError — 3ms — cmd: git push'))
})
