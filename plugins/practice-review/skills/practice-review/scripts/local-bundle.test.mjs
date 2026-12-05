// Synthetic transcripts only: every record below is made up for the test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildBundle, resolveWindow, programsOf, projectSlug, classifyUser, configDir } from './local-bundle.mjs'
import { stripBundle } from './strip-bash.mjs'
import { condenseBundle } from './condense.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const HOME = '/home/sam'
const CWD = '/home/sam/work/shop'

let n = 0
const uuid = () => `u-${++n}`
const base = (sessionId, ts, extra = {}) => ({ sessionId, timestamp: ts, uuid: uuid(), cwd: CWD, entrypoint: 'cli', gitBranch: 'main', isSidechain: false, ...extra })
const typed = (sid, ts, text, extra = {}) => ({ ...base(sid, ts, extra), type: 'user', origin: { kind: 'human' }, promptId: `p-${n}`, message: { role: 'user', content: text } })
const command = (sid, ts, name, args = '') => ({ ...base(sid, ts), type: 'user', message: { role: 'user', content: `<command-name>/${name}</command-name>\n<command-message>${name}</command-message>\n<command-args>${args}</command-args>` } })
const reply = (sid, ts, text, extra = {}) => ({ ...base(sid, ts, extra), type: 'assistant', effort: 'medium', message: { id: `m-${n}`, role: 'assistant', model: 'claude-sonnet-5-5', content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 5 } } })
const toolUse = (sid, ts, id, name, input, extra = {}) => ({ ...base(sid, ts, extra), type: 'assistant', message: { id: `m-${id}`, role: 'assistant', model: 'claude-sonnet-5-5', content: [{ type: 'tool_use', id, name, input }] } })
const toolResult = (sid, ts, id, { error = false, text = 'done' } = {}, extra = {}) => ({ ...base(sid, ts, extra), type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: error, content: text }] } })
const jsonl = recs => `${recs.map(r => JSON.stringify(r)).join('\n')}\n`

const WINDOW = { from: '2026-11-01', to: '2026-11-30', fromIso: '2026-11-01T00:00:00.000Z', toIso: '2026-11-30T23:59:59.999Z' }

function fixture() {
  const config = mkdtempSync(join(tmpdir(), 'practice-review-'))
  const projects = join(config, 'projects')
  const folder = join(projects, '-home-sam-work-shop')
  mkdirSync(folder, { recursive: true })

  // Session A: a typed prompt, a slash command, tools that pass and fail, a
  // subagent and a compaction.
  const A = 'aaaaaaaa-0000-0000-0000-000000000001'
  writeFileSync(join(folder, `${A}.jsonl`), jsonl([
    { type: 'permission-mode', permissionMode: 'default', sessionId: A },
    typed(A, '2026-11-10T09:00:00.000Z', 'Fix the failing checkout test in src/cart.js'),
    toolUse(A, '2026-11-10T09:00:05.000Z', 't1', 'Read', { file_path: `${CWD}/src/cart.js` }),
    toolResult(A, '2026-11-10T09:00:06.000Z', 't1'),
    toolUse(A, '2026-11-10T09:00:07.000Z', 't2', 'Bash', { command: 'cd src && npm test -- --grep "cart" | tail -5' }),
    toolResult(A, '2026-11-10T09:00:09.000Z', 't2', { error: true, text: 'Exit code 1' }),
    toolUse(A, '2026-11-10T09:00:10.000Z', 't3', 'Edit', { file_path: `${CWD}/src/cart.js`, old_string: 'a', new_string: 'b' }),
    toolResult(A, '2026-11-10T09:00:11.000Z', 't3'),
    toolUse(A, '2026-11-10T09:00:12.000Z', 't4', 'Bash', { command: 'git status && git commit -m "fix: secret-looking message"' }),
    toolResult(A, '2026-11-10T09:00:13.000Z', 't4'),
    toolUse(A, '2026-11-10T09:00:14.000Z', 't5', 'Bash', { command: 'rm -rf build' }),
    toolResult(A, '2026-11-10T09:00:15.000Z', 't5', { error: true, text: "The user doesn't want to proceed with this tool use. The tool use was rejected." }),
    reply(A, '2026-11-10T09:00:20.000Z', 'The test passes now.'),
    command(A, '2026-11-10T09:05:00.000Z', 'review', 'src/cart.js'),
    toolUse(A, '2026-11-10T09:05:01.000Z', 'ag1', 'Agent', { description: 'Review', prompt: 'Review the change', subagent_type: 'code-reviewer' }),
    toolResult(A, '2026-11-10T09:05:30.000Z', 'ag1'),
    reply(A, '2026-11-10T09:05:31.000Z', 'The reviewer found nothing to change.'),
    { ...base(A, '2026-11-10T09:10:00.000Z'), type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto' } },
    { ...base(A, '2026-11-10T09:10:01.000Z'), type: 'user', isCompactSummary: true, isVisibleInTranscriptOnly: true, message: { role: 'user', content: 'Summary of the conversation so far.' } },
    { ...base(A, '2026-11-10T09:11:00.000Z'), type: 'user', origin: { kind: 'task-notification' }, message: { role: 'user', content: '<task-notification>\n<status>completed</status>\n<summary>Background job finished</summary>\n</task-notification>' } },
    reply(A, '2026-11-10T09:11:05.000Z', 'The background job is done.'),
    { ...base(A, '2026-11-10T09:12:00.000Z'), type: 'user', isMeta: true, message: { role: 'user', content: '<system-reminder>hidden</system-reminder>' } },
    { ...base(A, '2026-11-10T09:12:01.000Z'), type: 'user', message: { role: 'user', content: '<local-command-stdout>ok</local-command-stdout>' } },
  ]))
  mkdirSync(join(folder, A, 'subagents'), { recursive: true })
  writeFileSync(join(folder, A, 'subagents', 'agent-x1.jsonl'), jsonl([
    { ...base(A, '2026-11-10T09:05:02.000Z', { isSidechain: true, agentId: 'x1' }), type: 'user', message: { role: 'user', content: 'Review the change' } },
    toolUse(A, '2026-11-10T09:05:03.000Z', 's1', 'Grep', { pattern: 'cart' }, { isSidechain: true, agentId: 'x1' }),
    toolResult(A, '2026-11-10T09:05:04.000Z', 's1', {}, { isSidechain: true, agentId: 'x1' }),
    { ...reply(A, '2026-11-10T09:05:20.000Z', 'No problems found in the diff.', { isSidechain: true, agentId: 'x1' }), message: { id: 'sm1', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'No problems found in the diff.' }] } },
  ]))
  writeFileSync(join(folder, A, 'subagents', 'agent-x1.meta.json'), JSON.stringify({ agentType: 'code-reviewer', toolUseId: 'ag1' }))

  // Session B: resumed, with its lines written out of time order.
  const B = 'bbbbbbbb-0000-0000-0000-000000000002'
  writeFileSync(join(folder, `${B}.jsonl`), jsonl([
    typed(B, '2026-11-12T14:00:00.000Z', 'Second prompt, after the resume'),
    reply(B, '2026-11-12T14:00:05.000Z', 'Second answer.'),
    typed(B, '2026-11-12T09:00:00.000Z', 'First prompt, in the morning'),
    reply(B, '2026-11-12T09:00:05.000Z', 'First answer.'),
  ]))

  // Session C: Windows paths.
  const C = 'cccccccc-0000-0000-0000-000000000003'
  const winCwd = 'C:\\Users\\Sam\\work\\api'
  const win = { cwd: winCwd }
  const winFolder = join(projects, 'C--Users-Sam-work-api')
  mkdirSync(winFolder, { recursive: true })
  writeFileSync(join(winFolder, `${C}.jsonl`), jsonl([
    typed(C, '2026-11-15T10:00:00.000Z', 'Add a health endpoint', win),
    toolUse(C, '2026-11-15T10:00:01.000Z', 'w1', 'Write', { file_path: 'C:\\Users\\Sam\\work\\api\\src\\health.ts', content: 'x' }, win),
    toolResult(C, '2026-11-15T10:00:02.000Z', 'w1', {}, win),
    reply(C, '2026-11-15T10:00:03.000Z', 'Added.', win),
  ]))

  // Session D: outside the window. Session E: no typed prompt (background).
  const D = 'dddddddd-0000-0000-0000-000000000004'
  writeFileSync(join(folder, `${D}.jsonl`), jsonl([typed(D, '2026-10-20T10:00:00.000Z', 'Old work'), reply(D, '2026-10-20T10:00:01.000Z', 'Old reply.')]))
  const E = 'eeeeeeee-0000-0000-0000-000000000005'
  writeFileSync(join(folder, `${E}.jsonl`), jsonl([reply(E, '2026-11-20T10:00:01.000Z', 'Nobody asked.', { entrypoint: 'sdk-cli' })]))

  return { config, projects, A, B, C, D, E }
}

function build(fx, opts = {}) {
  const out = mkdtempSync(join(tmpdir(), 'practice-review-out-'))
  const r = buildBundle({ projectsDir: fx.projects, window: WINDOW, out, home: HOME, now: new Date('2026-12-01T00:00:00Z'), ...opts })
  return { ...r, out }
}

const transcriptOf = (r, id) => {
  const s = r.manifest.sessions.find(x => x.session_id === id)
  return s && readFileSync(join(r.root, s.transcript), 'utf8')
}

test('typed prompts become numbered turns; slash commands are marked', () => {
  const fx = fixture()
  const r = build(fx)
  const md = transcriptOf(r, fx.A)
  assert.match(md, /^## Turn 1 — 2026-11-10 09:00:00Z$/m)
  assert.match(md, /^## Turn 2 — 2026-11-10 09:05:00Z$/m)
  assert.doesNotMatch(md, /^## Turn 3/m)
  assert.match(md, /```\n\/review src\/cart\.js\n```\n\n_command: review_/)
  assert.doesNotMatch(md, /hidden|local-command-stdout/)
  assert.match(md, /^prompts: 2$/m)
  assert.match(md, /^user: you$/m)
  assert.match(md, /^project: work-shop$/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('tool lines: ok and FAILED, program names for Bash, files for edits, rejections', () => {
  const fx = fixture()
  const r = build(fx)
  const md = transcriptOf(r, fx.A)
  assert.match(md, /^- tool Read — ok$/m)
  assert.match(md, /^- tool Bash — FAILED — cmd: cd, npm test, tail$/m)
  assert.match(md, /^- tool Edit — ok — file: src\/cart\.js$/m)
  assert.match(md, /^- tool Bash — ok — cmd: git status, git commit$/m)
  assert.doesNotMatch(md, /secret-looking/)
  assert.match(md, /^- permission REJECTED for Bash \(user_reject\)$/m)
  const s = r.manifest.sessions.find(x => x.session_id === fx.A)
  assert.equal(s.tool_calls, 6) // Read, Bash, Edit, Bash, Agent, and the subagent's Grep
  assert.equal(s.tool_failures, 1)
  assert.deepEqual(r.manifest.metrics.friction.map(f => [f.tool_name, f.rejections, f.by_you]), [['Bash', 1, 1]])
  rmSync(fx.config, { recursive: true, force: true })
})

test('subagent work lands in the turn that started it', () => {
  const fx = fixture()
  const r = build(fx)
  const md = transcriptOf(r, fx.A)
  const turn2 = md.slice(md.indexOf('## Turn 2'))
  assert.match(turn2, /^- tool Grep — ok$/m)
  assert.match(turn2, /### Subagent reply \(code-reviewer\)\n\n```\nNo problems found in the diff\.\n```/)
  assert.match(md, /^models: claude-haiku-5-5, claude-sonnet-5-5$/m)
  const stuck = r.manifest.metrics.stuck.find(t => t.session_id === fx.A && t.turn === 2)
  assert.equal(stuck.subagent_requests, 2) // a tool call and the final reply
  assert.equal(stuck.effort_basis, 'requests')
  rmSync(fx.config, { recursive: true, force: true })
})

test('compaction and notifications have their own headings', () => {
  const fx = fixture()
  const r = build(fx)
  const md = transcriptOf(r, fx.A)
  assert.match(md, /- compaction \(auto\)/)
  assert.match(md, /### Compaction summary\n\n```\nSummary of the conversation so far\.\n```/)
  assert.match(md, /^## Background notification — 2026-11-10 09:11:00Z$/m)
  assert.match(md, /### Notification\n\n```\n<task-notification>/)
  rmSync(fx.config, { recursive: true, force: true })
})

test('a resumed session written out of order is put back in time order', () => {
  const fx = fixture()
  const r = build(fx)
  const md = transcriptOf(r, fx.B)
  assert.ok(md.indexOf('First prompt') < md.indexOf('Second prompt'))
  assert.match(md, /## Turn 1 — 2026-11-12 09:00:00Z\n\n### Prompt\n\n```\nFirst prompt/)
  assert.match(md, /^started: 2026-11-12T09:00:00\.000Z$/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('Windows paths: project slug and relative file names', () => {
  const fx = fixture()
  const r = build(fx, { home: 'C:\\Users\\Sam' })
  const s = r.manifest.sessions.find(x => x.session_id === fx.C)
  assert.equal(s.project, 'work-api')
  assert.equal(s.cwd, 'C:\\Users\\Sam\\work\\api')
  assert.match(s.transcript, /^transcripts\/work-api\/2026-11-15-cccccccc/)
  assert.match(transcriptOf(r, fx.C), /^- tool Write — ok — file: src\/health\.ts$/m)
  assert.equal(projectSlug('c:/users/sam/Work/API', 'C:\\Users\\Sam'), 'work-api')
  rmSync(fx.config, { recursive: true, force: true })
})

test('window filtering, skipped sessions and the project filter', () => {
  const fx = fixture()
  const r = build(fx)
  const ids = r.manifest.sessions.map(s => s.session_id)
  assert.deepEqual(ids, [fx.A, fx.B, fx.C]) // in start order; D is outside, E has no prompt
  assert.equal(r.manifest.skipped_sessions.headless, 1)
  assert.equal(r.manifest.bundle_version, 2)
  assert.equal(r.manifest.scope.type, 'local')
  assert.equal(r.manifest.anonymised, false)
  assert.equal(r.manifest.content_captured, true)
  assert.equal(r.manifest.metrics.summary.prompts, 5)
  assert.equal(r.manifest.metrics.summary.sessions, 3)

  const one = build(fx, { project: 'api' })
  assert.deepEqual(one.manifest.sessions.map(s => s.session_id), [fx.C])
  assert.equal(one.manifest.skipped_sessions.other_project, 3) // A, B and the background session E

  const narrow = build(fx, { window: { from: '2026-11-12', to: '2026-11-12', fromIso: '2026-11-12T12:00:00.000Z', toIso: '2026-11-12T23:59:59.999Z' } })
  const md = transcriptOf(narrow, fx.B)
  assert.doesNotMatch(md, /First prompt/)
  assert.match(md, /^cut_at_window_edge: true$/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('strip-bash and condense read the bundle', () => {
  const fx = fixture()
  const r = build(fx)
  const stripped = stripBundle(r.root)
  assert.equal(stripped.bash_calls, 2) // the rejected call is not a tool call
  assert.equal(stripped.bash_failures, 1)
  const counts = JSON.parse(readFileSync(join(r.root, 'bash-counts.json'), 'utf8'))
  assert.equal(counts.by_member['work-shop'].bash_calls, 2)
  const condensed = condenseBundle(r.root)
  assert.equal(condensed.transcripts, 3)
  const md = transcriptOf(r, fx.A)
  assert.match(md, /^bash_ok_lines_removed: true$/m)
  assert.match(md, /^condensed: true$/m)
  assert.match(md, /^- tool Bash — ok ×1 \(lines removed\) — cmd: git status, git commit$/m)
  assert.match(md, /^- tool Bash — FAILED — cmd: cd, npm test, tail$/m)
  assert.match(md, /```\nFix the failing checkout test in src\/cart\.js\n```/) // prompts untouched
  assert.match(md, /\[subagent working text not shown\]/)
  rmSync(fx.config, { recursive: true, force: true })
})

test('CLI end to end with CLAUDE_CONFIG_DIR, then strip-bash and condense', () => {
  const fx = fixture()
  const out = mkdtempSync(join(tmpdir(), 'practice-review-cli-'))
  const run = (script, args, env = {}) => spawnSync(process.execPath, [join(HERE, script), ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
  const r = run('local-bundle.mjs', ['--from', '2026-11-01', '--to', '2026-11-30', '--out', out], { CLAUDE_CONFIG_DIR: fx.config })
  assert.equal(r.status, 0, r.stderr)
  const summary = JSON.parse(r.stdout)
  assert.equal(summary.sessions, 3)
  assert.ok(existsSync(join(summary.bundle, 'manifest.json')))
  assert.equal(run('strip-bash.mjs', [summary.bundle]).status, 0)
  const c = run('condense.mjs', [summary.bundle])
  assert.equal(c.status, 0, c.stderr)
  assert.equal(JSON.parse(c.stdout).transcripts, 3)
  // A second run replaces its own bundle.
  assert.equal(run('local-bundle.mjs', ['--from', '2026-11-01', '--to', '2026-11-30', '--out', out], { CLAUDE_CONFIG_DIR: fx.config }).status, 0)
  rmSync(fx.config, { recursive: true, force: true })
  rmSync(out, { recursive: true, force: true })
})

test('helpers', () => {
  assert.equal(configDir({ CLAUDE_CONFIG_DIR: '/tmp/cfg' }, HOME), '/tmp/cfg')
  assert.equal(configDir({}, HOME), join(HOME, '.claude'))
  const w = resolveWindow({ days: 30 }, new Date(2026, 11, 5, 15, 0))
  assert.equal(w.from, '2026-11-06')
  assert.equal(w.to, '2026-12-05')
  assert.throws(() => resolveWindow({ from: '2026-11-01' }))
  assert.equal(programsOf('FOO=1 npx vitest run && cat <<EOF\nnot a program\nEOF'), 'npx vitest, cat')
  assert.equal(programsOf('python3 "/path with spaces/x.py" --token abc'), 'python3')
  assert.equal(classifyUser({ type: 'user', message: { content: '[Request interrupted by user]' } }).kind, 'interrupt')
  assert.equal(classifyUser({ type: 'user', message: { content: '<bash-input>ls</bash-input>' } }).text, '! ls')
})
