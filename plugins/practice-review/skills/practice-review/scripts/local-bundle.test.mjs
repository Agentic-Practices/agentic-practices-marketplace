// Synthetic transcripts only: every record below is made up for the test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildBundle, resolveWindow, programsOf, projectSlug, classifyUser, configDir, redactSecrets, gitRoot } from './local-bundle.mjs'
import { buildIndex, indexLines, parseTranscript } from './index.mjs'
import { findRepeats, writeRepeats } from './repeats.mjs'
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
    { ...base(A, '2026-11-10T09:10:00.000Z'), uuid: 'cb-auto', type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto' } },
    { ...base(A, '2026-11-10T09:10:01.000Z'), parentUuid: 'cb-auto', type: 'user', isCompactSummary: true, isVisibleInTranscriptOnly: true, message: { role: 'user', content: 'Summary of the conversation so far.' } },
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

// ---------------------------------------------------------------- fixes from the first end-to-end run

// A second, separate set of sessions, one per problem found in a real run.
function fixture2() {
  const config = mkdtempSync(join(tmpdir(), 'practice-review-2-'))
  const projects = join(config, 'projects')
  const folder = join(projects, '-home-sam-work-shop')
  mkdirSync(folder, { recursive: true })
  const write = (id, recs) => writeFileSync(join(folder, `${id}.jsonl`), jsonl(recs))
  const ids = {}

  // A teammate session: opens with a message from the lead session.
  ids.T = 'tttttttt-0000-0000-0000-000000000001'
  write(ids.T, [
    { ...base(ids.T, '2026-11-11T08:00:00.000Z'), type: 'user', message: { role: 'user', content: '<teammate-message teammate_id="team-lead">\nBuild the thing.\n</teammate-message>' } },
    reply(ids.T, '2026-11-11T08:00:05.000Z', 'On it.'),
  ])

  // A lead session: hand-backs and cross-session messages are notifications;
  // a slash command written twice appears once; a ! command is not a prompt;
  // /compact is a manual compaction; a notification turn does tool work.
  ids.L = 'llllllll-0000-0000-0000-000000000002'
  write(ids.L, [
    typed(ids.L, '2026-11-11T09:00:00.000Z', 'Plan the release'),
    reply(ids.L, '2026-11-11T09:00:05.000Z', 'Here is a plan.'),
    { ...base(ids.L, '2026-11-11T09:01:00.000Z'), type: 'user', message: { role: 'user', content: 'Another Claude session sent a message while you were working:\n<agent-message from="abc">done</agent-message>' } },
    toolUse(ids.L, '2026-11-11T09:01:01.000Z', 'n1', 'Read', { file_path: `${CWD}/a.js` }),
    toolResult(ids.L, '2026-11-11T09:01:02.000Z', 'n1'),
    toolUse(ids.L, '2026-11-11T09:01:03.000Z', 'n2', 'Read', { file_path: `${CWD}/b.js` }),
    toolResult(ids.L, '2026-11-11T09:01:04.000Z', 'n2'),
    { ...base(ids.L, '2026-11-11T09:01:30.000Z'), type: 'user', origin: { kind: 'peer', from: 'x' }, isMeta: true, message: { role: 'user', content: '[Subagent hand-back] report' } },
    { ...base(ids.L, '2026-11-11T09:02:00.000Z'), type: 'user', message: { role: 'user', content: '<bash-input>git status</bash-input>' } },
    { ...base(ids.L, '2026-11-11T09:02:00.500Z'), type: 'user', message: { role: 'user', content: '<bash-stdout>clean</bash-stdout><bash-stderr></bash-stderr>' } },
    { ...base(ids.L, '2026-11-11T09:03:00.000Z'), type: 'user', message: { role: 'user', content: '/compact keep the plan' } },
    command(ids.L, '2026-11-11T09:03:00.000Z', 'compact', 'keep the plan'),
    { ...base(ids.L, '2026-11-11T09:03:40.000Z'), uuid: 'cb-manual', type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'manual' } },
    { ...base(ids.L, '2026-11-11T09:03:41.000Z'), parentUuid: 'cb-manual', type: 'user', isCompactSummary: true, message: { role: 'user', content: 'Summary after a manual compact.' } },
    typed(ids.L, '2026-11-11T09:05:00.000Z', 'My key is sk-ant-api03-abcdefghijklmnopqrstuvwxyz and password: hunter2hunter, ship it'),
    { ...reply(ids.L, '2026-11-11T09:05:05.000Z', 'Shipped.'), message: { id: 'opus-1', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'Shipped.' }] } },
    toolUse(ids.L, '2026-11-11T09:05:06.000Z', 'ag2', 'Agent', { description: 'x', prompt: 'y', subagent_type: 'Explore' }),
    toolResult(ids.L, '2026-11-11T09:05:20.000Z', 'ag2'),
  ])
  mkdirSync(join(folder, ids.L, 'subagents'), { recursive: true })
  writeFileSync(join(folder, ids.L, 'subagents', 'agent-e1.jsonl'), jsonl([
    { ...reply(ids.L, '2026-11-11T09:05:10.000Z', 'Found it.', { isSidechain: true, agentId: 'e1' }), message: { id: 'h1', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'Found it.' }] } },
  ]))
  writeFileSync(join(folder, ids.L, 'subagents', 'agent-e1.meta.json'), JSON.stringify({ agentType: 'Explore', toolUseId: 'ag2' }))

  // A session whose only prompt is /clear.
  ids.C = 'cccccccc-1111-0000-0000-000000000003'
  write(ids.C, [command(ids.C, '2026-11-11T10:00:00.000Z', 'clear')])

  return { config, projects, ids }
}

const build2 = (fx, opts = {}) => {
  const out = mkdtempSync(join(tmpdir(), 'practice-review-out2-'))
  return buildBundle({ projectsDir: fx.projects, window: WINDOW, out, home: HOME, ...opts })
}

test('teammate sessions and /clear-only sessions are left out and counted', () => {
  const fx = fixture2()
  const r = build2(fx)
  assert.deepEqual(r.manifest.sessions.map(s => s.session_id), [fx.ids.L])
  assert.equal(r.manifest.skipped_sessions.teammate, 1)
  assert.equal(r.manifest.skipped_sessions.clear_only, 1)
  assert.ok(r.manifest.skipped_reasons.teammate)
  rmSync(fx.config, { recursive: true, force: true })
})

test('messages from other sessions and hand-backs are notifications, not turns', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  assert.match(md, /^## Background notification — 2026-11-11 09:01:00Z$/m)
  assert.match(md, /### Notification\n\n```\nAnother Claude session sent a message/)
  assert.match(md, /### Notification\n\n```\n\[Subagent hand-back\] report/)
  assert.doesNotMatch(md, /^## Turn \d+ — 2026-11-11 09:01/m)
  assert.equal(r.manifest.sessions[0].prompts, 3) // plan, /compact, ship it
  assert.equal(r.manifest.sessions[0].notifications, 2)
  rmSync(fx.config, { recursive: true, force: true })
})

test('a slash command written twice is one turn, and /compact is a manual compaction', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  assert.equal((md.match(/_command: compact_/g) || []).length, 1)
  assert.match(md, /^## Turn 2 — 2026-11-11 09:03:00Z\n\n### Prompt\n\n```\n\/compact keep the plan\n```\n\n_command: compact_/m)
  assert.match(md, /^- compaction \(manual\)$/m)
  assert.doesNotMatch(md, /compaction \(auto\)/)
  rmSync(fx.config, { recursive: true, force: true })
})

test('! shell commands are marked and not counted as prompts', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  assert.match(md, /<a id="shell-1"><\/a>\n\n## Shell command — 2026-11-11 09:02:00Z\n\n### Shell command\n\n```\n! git status\n```/)
  assert.doesNotMatch(md, /clean/)
  assert.equal(r.manifest.sessions[0].shell_commands, 1)
  assert.equal(r.manifest.metrics.summary.prompts, 3)
  assert.equal(r.manifest.metrics.summary.shell_commands, 1)
  rmSync(fx.config, { recursive: true, force: true })
})

test('every turn has an anchor, and stuck turns always name a turn', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  assert.match(md, /<a id="turn-1"><\/a>\n\n## Turn 1/)
  assert.match(md, /<a id="notification-1"><\/a>\n\n## Background notification/)
  assert.ok(r.manifest.metrics.stuck.every(t => Number.isInteger(t.turn) && t.anchor))
  rmSync(fx.config, { recursive: true, force: true })
})

test('stuck holds only turns you typed, never notifications', () => {
  const fx = fixture2()
  const r = build2(fx)
  // The notification turn in fixture2 ran two tool calls, enough to be listed if it counted.
  assert.ok(r.manifest.metrics.stuck.every(t => t.kind === 'prompt'))
  assert.equal(r.manifest.metrics.stuck.find(t => t.anchor.startsWith('notification')), undefined)
  const a = build(fixture())
  const turn2 = a.manifest.metrics.stuck.find(t => t.turn === 2)
  assert.equal(turn2.anchor, 'turn-2')
  assert.equal(turn2.heading, '## Turn 2 — 2026-11-10 09:05:00Z')
  rmSync(fx.config, { recursive: true, force: true })
})

test('main models are recorded apart from subagent models; effort is not recorded', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  assert.match(md, /^main_models: claude-opus-5-5, claude-sonnet-5-5$/m)
  assert.match(md, /^models: claude-haiku-5-5, claude-opus-5-5, claude-sonnet-5-5$/m)
  assert.doesNotMatch(md, /^effort:/m)
  assert.deepEqual(r.manifest.sessions[0].main_models, ['claude-opus-5-5', 'claude-sonnet-5-5'])
  assert.equal(r.manifest.sessions[0].effort, undefined)
  assert.ok(r.manifest.metrics_not_available.some(l => l.startsWith('effort:')))
  rmSync(fx.config, { recursive: true, force: true })
})

test('secrets in typed prompts are redacted at build time', () => {
  const fx = fixture2()
  const r = build2(fx)
  const md = transcriptOf(r, fx.ids.L)
  const full = readFileSync(join(r.root, 'full', r.manifest.sessions[0].transcript), 'utf8')
  for (const text of [md, full]) {
    assert.doesNotMatch(text, /sk-ant-api03|hunter2hunter/)
    assert.match(text, /My key is \[redacted secret\] and password: \[redacted secret\], ship it/)
  }
  assert.equal(r.manifest.secrets_redacted, 2)
  assert.match(md, /^secrets_redacted: 2$/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('redactSecrets catches the usual shapes and leaves ordinary text alone', () => {
  const cases = [
    'ghp_abcdefghijklmnopqrstuvwxyz0123',
    'AKIAABCDEFGHIJKLMNOP',
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456',
    'API_KEY=abc123def456',
    '"client_secret": "s3cr3t-value"',
    '-----BEGIN OPENSSH PRIVATE KEY-----\nAAAA\n-----END OPENSSH PRIVATE KEY-----',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop',
  ]
  for (const c of cases) {
    const r = redactSecrets(`before ${c} after`)
    assert.equal(r.count, 1, c)
    assert.match(r.text, /\[redacted secret\]/)
  }
  const plain = 'Use the token bucket algorithm; the password field needs validation. API_KEY=${API_KEY}'
  assert.deepEqual(redactSecrets(plain), { text: plain, count: 0 })
})

test('full/ holds the transcript as built, before strip-bash and condense', () => {
  const fx = fixture()
  const r = build(fx)
  const path = r.manifest.sessions.find(s => s.session_id === fx.A).transcript
  const before = readFileSync(join(r.root, 'full', path), 'utf8')
  stripBundle(r.root)
  condenseBundle(r.root)
  assert.equal(readFileSync(join(r.root, 'full', path), 'utf8'), before)
  assert.match(before, /^- tool Bash — ok — cmd: git status, git commit$/m)
  assert.doesNotMatch(before, /bash_ok_lines_removed/)
  rmSync(fx.config, { recursive: true, force: true })
})

test('sessions are grouped by git repository, worktrees included', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'practice-review-git-'))
  const repo = join(tmp, 'repo')
  mkdirSync(join(repo, '.git', 'worktrees', 'wt'), { recursive: true })
  mkdirSync(join(repo, 'packages', 'api'), { recursive: true })
  const wt = join(tmp, 'repo-wt')
  mkdirSync(wt, { recursive: true })
  writeFileSync(join(wt, '.git'), `gitdir: ${join(repo, '.git', 'worktrees', 'wt')}\n`)
  const plain = join(tmp, 'notes')
  mkdirSync(plain, { recursive: true })
  assert.equal(gitRoot(join(repo, 'packages', 'api')), repo)
  assert.equal(gitRoot(wt), repo)
  assert.equal(gitRoot(plain), null)
  assert.equal(gitRoot(join(tmp, 'gone')), null)

  const config = join(tmp, 'config')
  const folder = join(config, 'projects', 'x')
  mkdirSync(folder, { recursive: true })
  const at = (id, cwd, ts) => writeFileSync(join(folder, `${id}.jsonl`), jsonl([typed(id, ts, 'Do the work please', { cwd }), reply(id, ts, 'Done.', { cwd })]))
  at('s1', join(repo, 'packages', 'api'), '2026-11-05T10:00:00.000Z')
  at('s2', repo, '2026-11-06T10:00:00.000Z')
  at('s3', wt, '2026-11-07T10:00:00.000Z')
  at('s4', plain, '2026-11-08T10:00:00.000Z')
  const r = buildBundle({ projectsDir: join(config, 'projects'), window: WINDOW, out: join(tmp, 'out'), home: tmp })
  assert.deepEqual(r.manifest.sessions.map(s => s.project), ['repo', 'repo', 'repo', 'notes'])
  assert.deepEqual(r.manifest.projects.map(p => [p.project, p.sessions, p.folder_exists]), [['repo', 3, true], ['notes', 1, true]])
  assert.equal(r.manifest.sessions[0].git_root, repo)
  rmSync(tmp, { recursive: true, force: true })
})

test('index.mjs writes one line per turn with gaps, commands and flags', () => {
  const fx = fixture2()
  const r = build2(fx)
  const res = buildIndex(r.root)
  assert.equal(res.sessions, 1)
  const idx = readFileSync(join(r.root, 'index.md'), 'utf8')
  assert.match(idx, /^## transcripts\/work-shop\/2026-11-11-llllllll-0000-0000-0000-000000000002\.md · work-shop · .* · 3 prompts · claude-opus-5-5, claude-sonnet-5-5$/m)
  assert.match(idx, /^turn-1 +2026-11-11 09:00 +- +tools 0 +"Plan the release"$/m)
  assert.match(idx, /^notification-1 +2026-11-11 09:01 +\+1m +tools 2 +\[notification\] +"Another Claude session/m)
  assert.match(idx, /^shell-1 .*\[shell\] +"! git status"$/m)
  assert.match(idx, /^turn-2 .*\/compact +tools 0 +compaction manual +"\/compact keep the plan"$/m)
  assert.match(idx, /^turn-3 .*tools 1 +subagent +"My key is \[redacted secret\]/m)
  // after condense too
  stripBundle(r.root)
  condenseBundle(r.root)
  assert.equal(buildIndex(r.root).turns, res.turns)
  rmSync(fx.config, { recursive: true, force: true })
})

test('index marks a cold return', () => {
  const lines = indexLines(parseTranscript([
    '<a id="turn-1"></a>', '', '## Turn 1 — 2026-11-10 09:00:00Z', '', '### Prompt', '', '```', 'first', '```', '',
    '<a id="turn-2"></a>', '', '## Turn 2 — 2026-11-10 11:30:00Z', '', '### Prompt', '', '```', 'continue', '```', '',
  ].join('\n')))
  assert.match(lines[1], /\+2h30m COLD/)
})

test('repeats.mjs finds instructions typed in two or more sessions', () => {
  const prompts = [
    { session: 'a', where: 'a.md#turn-1', text: 'Fix the login bug. Always run the tests before you commit.' },
    { session: 'b', where: 'b.md#turn-4', text: 'Add the export button.\nAlways run the tests before you commit!' },
    { session: 'b', where: 'b.md#turn-5', text: 'Before you commit, always run the tests.' },
    { session: 'c', where: 'c.md#turn-2', text: 'Before you commit, run the tests, always' },
    { session: 'c', where: 'c.md#turn-3', text: '/review' },
  ]
  const { exact, loose } = findRepeats(prompts)
  assert.deepEqual(exact.map(r => [r.text, r.sessions.size]), [['Always run the tests before you commit.', 2]])
  // The same rule in other words, in a third session.
  assert.equal(loose[0].sessions.size, 3)
  assert.deepEqual(loose[0].where, ['a.md#turn-1', 'b.md#turn-4', 'b.md#turn-5', 'c.md#turn-2'])

  const fx = fixture()
  const r = build(fx)
  const res = writeRepeats(r.root)
  assert.equal(res.exact, 0)
  assert.ok(existsSync(join(r.root, 'repeats.md')))
  rmSync(fx.config, { recursive: true, force: true })
})

function oneSession(id, records, subagents = {}) {
  const config = mkdtempSync(join(tmpdir(), 'practice-review-'))
  const projects = join(config, 'projects')
  const folder = join(projects, '-home-sam-work-shop')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${id}.jsonl`), jsonl(records))
  for (const [name, { recs, meta }] of Object.entries(subagents)) {
    mkdirSync(join(folder, id, 'subagents'), { recursive: true })
    writeFileSync(join(folder, id, 'subagents', `${name}.jsonl`), jsonl(recs))
    writeFileSync(join(folder, id, 'subagents', `${name}.meta.json`), JSON.stringify(meta))
  }
  return { config, projects }
}

test('a subagent that hands back through SubagentHandback still gets a Subagent reply', () => {
  const S = 'ffffffff-0000-0000-0000-000000000006'
  const side = { isSidechain: true, agentId: 'h1' }
  const fx = oneSession(S, [
    typed(S, '2026-11-10T09:00:00.000Z', 'Research the options'),
    toolUse(S, '2026-11-10T09:00:01.000Z', 'ag9', 'Agent', { description: 'Research', prompt: 'Look', subagent_type: 'general-purpose' }),
    toolResult(S, '2026-11-10T09:01:00.000Z', 'ag9'),
    reply(S, '2026-11-10T09:01:05.000Z', 'Done.'),
  ], { 'agent-h1': { meta: { agentType: 'general-purpose', toolUseId: 'ag9' }, recs: [
    { ...base(S, '2026-11-10T09:00:02.000Z', side), type: 'user', message: { role: 'user', content: 'Look' } },
    toolUse(S, '2026-11-10T09:00:30.000Z', 'hb1', 'SubagentHandback', { message: 'Three options found.' }, side),
    toolResult(S, '2026-11-10T09:00:31.000Z', 'hb1', { text: 'Report delivered to your caller.' }, side),
  ] } })
  const r = build(fx)
  assert.match(transcriptOf(r, S), /### Subagent reply \(general-purpose\)\n\n```\nThree options found\./)
  buildIndex(r.root)
  assert.match(readFileSync(join(r.root, 'index.md'), 'utf8'), /^turn-1 .*subagent/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('/clear keeps its turn but is not counted as a prompt, and the gap after it is not COLD', () => {
  const S = 'ffffffff-0000-0000-0000-000000000007'
  const fx = oneSession(S, [
    command(S, '2026-11-10T09:00:00.000Z', 'clear'),
    typed(S, '2026-11-10T11:00:00.000Z', 'Start the new task'),
    reply(S, '2026-11-10T11:00:05.000Z', 'Started.'),
    typed(S, '2026-11-10T13:00:00.000Z', 'Carry on'),
    reply(S, '2026-11-10T13:00:05.000Z', 'Done.'),
  ])
  const r = build(fx)
  const s = r.manifest.sessions.find(x => x.session_id === S)
  assert.equal(s.prompts, 2)
  assert.match(transcriptOf(r, S), /_command: clear_/)
  buildIndex(r.root)
  const idx = readFileSync(join(r.root, 'index.md'), 'utf8')
  assert.doesNotMatch(idx, /^turn-2 .*COLD/m)
  assert.match(idx, /^turn-3 .*COLD/m)
  rmSync(fx.config, { recursive: true, force: true })
})

test('repeated phrases catch one instruction worded differently, and ignore paths', () => {
  const { phrases } = findRepeats([
    { session: 'a', where: 'a.md#turn-1', text: 'Download the PDF and open the folder for me.' },
    { session: 'b', where: 'b.md#turn-2', text: 'Make the invoice, download it, open the folder with it.' },
    { session: 'c', where: 'c.md#turn-3', text: 'Change it on Xero, then open the folder where it lives.' },
    { session: 'a', where: 'a.md#turn-4', text: 'Look at /Users/sam/projects/shop/src please.' },
    { session: 'b', where: 'b.md#turn-5', text: 'Read /Users/sam/projects/shop/README now.' },
    { session: 'c', where: 'c.md#turn-6', text: 'Check /Users/sam/projects/shop/docs again.' },
  ])
  assert.deepEqual(phrases.map(r => [r.text, r.sessions.size]), [['open the folder', 3]])
  assert.deepEqual(phrases[0].where, ['a.md#turn-1', 'b.md#turn-2', 'c.md#turn-3'])
})
