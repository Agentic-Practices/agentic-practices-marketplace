import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { condense, condenseTranscript, condenseBundle, LIMITS } from './condense.mjs'

const longPrompt = `Please fix the login bug. ${'context '.repeat(2000)}END-OF-PROMPT`
const longReply = `I changed the auth flow.\n\n\`\`\`js\n${'const x = 1\n'.repeat(400)}\`\`\`\n\n${'prose '.repeat(800)}\nWant me to run the tests?`
const notification = [
  '<task-notification>',
  '<task-id>a1</task-id>',
  '<output-file>/tmp/x.output</output-file>',
  '<status>completed</status>',
  '<summary>Agent "Find the bug" finished</summary>',
  `<result>Found it in auth.js. ${'detail '.repeat(500)}</result>`,
  '</task-notification>',
].join('\n')

const TRANSCRIPT = [
  '---',
  'session_id: abc',
  'user: person-A',
  '---',
  '',
  '# Session abc',
  '',
  '## Turn 1 — 2026-10-01 10:00:00Z',
  '',
  '### Prompt',
  '',
  '```',
  longPrompt,
  '```',
  '',
  '### Activity',
  '',
  '- tool Read — ok — 12ms',
  '- tool Read — ok — 3ms',
  '- tool Read — ok',
  '- tool Edit — FAILED — 5ms',
  '- tool Read — ok — 1ms',
  '- tool Bash — ok — 35ms',
  '- skill tdd',
  '',
  '### Reply',
  '',
  '````',
  longReply,
  '````',
  '',
  '### Subagent reply (Explore)',
  '',
  '```',
  'I searched 40 files. '.repeat(100),
  '```',
  '',
  '## Background notification — 2026-10-01 10:05:00Z',
  '',
  '### Notification',
  '',
  '```',
  notification,
  '```',
  '',
  '## Turn 2 — 2026-10-01 10:06:00Z',
  '',
  '### Prompt',
  '',
  '```',
  'thanks',
  '```',
  '',
  '### Reply',
  '',
  '```',
  'Done.',
  '```',
  '',
].join('\n')

test('typed prompts are never shortened, however long', () => {
  const { markdown } = condense(TRANSCRIPT)
  assert.ok(markdown.includes(longPrompt))
  assert.ok(markdown.includes('```\nthanks\n```'))
})

test('a long reply keeps its opening and ending, loses code, and gets a numbered cut line', () => {
  const { markdown, cuts } = condense(TRANSCRIPT)
  assert.ok(markdown.includes('I changed the auth flow.'))
  assert.ok(markdown.includes('Want me to run the tests?'))
  assert.ok(markdown.includes('[code block: 400 lines]'))
  assert.ok(!markdown.includes('const x = 1'))
  const reply = cuts.find(c => c.kind === 'Reply')
  assert.equal(reply.text, longReply)
  assert.ok(markdown.includes(`_(cut ${reply.n}: shortened from ${longReply.length} characters)_`))
})

test('short replies are left alone and get no cut line', () => {
  const { markdown, cuts } = condense(TRANSCRIPT)
  assert.ok(markdown.includes('```\nDone.\n```\n'))
  assert.equal(cuts.filter(c => c.kind === 'Reply').length, 1)
})

test('subagent replies become a stub; notifications keep summary, status and the start of the result', () => {
  const { markdown, cuts } = condense(TRANSCRIPT)
  assert.ok(markdown.includes('[subagent working text not shown]'))
  assert.ok(!markdown.includes('I searched 40 files.'))
  assert.ok(markdown.includes('Agent "Find the bug" finished'))
  assert.ok(markdown.includes('status: completed'))
  assert.ok(markdown.includes('Found it in auth.js.'))
  assert.ok(!markdown.includes('/tmp/x.output'))
  assert.equal(cuts.find(c => c.kind === 'Notification').text, notification)
  assert.deepEqual(cuts.map(c => c.n), [1, 2, 3])
})

test('runs of successful calls to one tool collapse; failures, skills and Bash counts stay', () => {
  const { markdown, bash_calls } = condense(TRANSCRIPT)
  assert.ok(markdown.includes('- tool Read — ok ×3\n- tool Edit — FAILED — 5ms\n- tool Read — ok — 1ms\n- tool Bash — ok ×1 (lines removed)\n- skill tdd'))
  assert.equal(bash_calls, 1)
})

test('condensing twice changes nothing', () => {
  const once = condense(TRANSCRIPT).markdown
  const twice = condenseTranscript(once)
  assert.equal(twice.skipped, true)
  assert.equal(twice.text, once)
  assert.match(once, /^---\n[\s\S]*condensed: true\n---\n/)
})

test('the result is much smaller than the input', () => {
  const { markdown } = condense(TRANSCRIPT)
  // The long prompt is kept whole, so measure everything else.
  assert.ok(markdown.length - longPrompt.length < (TRANSCRIPT.length - longPrompt.length) / 2)
  assert.ok(LIMITS.replyHead > 0)
})

test('condenseBundle keeps the untouched transcript under full/ and names it in the front matter', () => {
  const dir = mkdtempSync(join(tmpdir(), 'condense-'))
  try {
    const rel = 'transcripts/person-A/abc.md'
    mkdirSync(join(dir, 'transcripts/person-A'), { recursive: true })
    writeFileSync(join(dir, rel), TRANSCRIPT)
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ sessions: [{ transcript: rel }] }))

    const r = condenseBundle(dir)
    assert.equal(r.cuts, 3)
    assert.ok(r.bytes_after < r.bytes_before)
    assert.equal(readFileSync(join(dir, 'full', rel), 'utf8'), TRANSCRIPT)
    assert.ok(readFileSync(join(dir, rel), 'utf8').includes(`full_transcript: full/${rel}`))

    const again = condenseBundle(dir)
    assert.equal(again.cuts, 0)
    assert.ok(existsSync(join(dir, 'full', rel)))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('replies before the last one in a turn become a single cut line', () => {
  const t = [
    '## Turn 1 — x', '', '### Prompt', '', '```', 'go', '```', '',
    '### Reply', '', '```', 'Now let me check the config.', '```', '',
    '### Reply', '', '```', 'Now the tests.', '```', '',
    '### Reply', '', '```', 'All fixed. Shall I commit?', '```', '',
    '## Turn 2 — y', '', '### Reply', '', '```', 'Committed.', '```', '',
  ].join('\n')
  const { markdown, cuts } = condense(t)
  assert.ok(markdown.includes('_(cut 1: in-between reply, 28 characters)_'))
  assert.ok(markdown.includes('_(cut 2: in-between reply, 14 characters)_'))
  assert.ok(!markdown.includes('Now let me check'))
  assert.ok(markdown.includes('All fixed. Shall I commit?'))
  assert.ok(markdown.includes('Committed.'))
  assert.deepEqual(cuts.map(c => c.text), ['Now let me check the config.', 'Now the tests.'])
})

test('merged runs list the files written, harness files always and others up to a cap', () => {
  const edits = [
    '/home/person-A/app/src/a.js', '/home/person-A/app/src/b.js', '/home/person-A/app/src/c.js',
    '/home/person-A/app/src/d.js', '/home/person-A/app/src/e.js', '/home/person-A/app/src/f.js',
    '/home/person-A/app/src/g.js', '/home/person-A/app/CLAUDE.md', '/home/person-A/app/.claude/rules/testing.md',
    '/home/person-A/app/src/a.js',
  ]
  const md = ['## Turn 1 — 10:00', '', '### Activity', ...edits.map(f => `- tool Edit — ok — 3ms — file: ${f}`), '- tool Write — ok — file: /home/person-A/notes.md', ''].join('\n')
  const lines = condenseTranscript(md).text.split('\n')
  assert.ok(lines.includes('- tool Edit — ok ×10 — files: /home/person-A/app/CLAUDE.md, /home/person-A/app/.claude/rules/testing.md, /home/person-A/app/src/a.js, /home/person-A/app/src/b.js, /home/person-A/app/src/c.js, /home/person-A/app/src/d.js, +3 more'))
  // A single call keeps its own line, path and all.
  assert.ok(lines.includes('- tool Write — ok — file: /home/person-A/notes.md'))
})
