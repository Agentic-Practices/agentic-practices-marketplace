#!/usr/bin/env node
// Build a review bundle from your own Claude Code transcripts.
//
//   node local-bundle.mjs [--days 30 | --from YYYY-MM-DD --to YYYY-MM-DD]
//                         [--project <path-or-substring>] [--out <dir>]
//                         [--config-dir <dir>]
//
// Claude Code writes every session to <config>/projects/<folder>/<session>.jsonl,
// where <config> is CLAUDE_CONFIG_DIR or ~/.claude (%USERPROFILE%\.claude on
// Windows). Subagents write to <folder>/<session>/subagents/agent-<id>.jsonl,
// with an agent-<id>.meta.json beside it naming the agent type.
//
// This reads the sessions in a window and writes bundle-local-<from>-<to>/ with
// a manifest.json and one markdown transcript per session, in the shape the
// Agentic Practices dashboard export uses (bundle version 2), so strip-bash.mjs
// and condense.mjs work on it unchanged:
//
//   ## Turn n — <time>          a prompt you typed (not tool results, not hand-backs)
//   ### Prompt                   the prompt text, fenced
//   _command: <name>_            a slash command, without the slash
//   ### Activity                 one line per tool call:
//                                - tool <Name> — ok|FAILED[ — cmd: <programs>][ — file: <path>]
//   ### Reply                    Claude's text in the main conversation
//   ### Subagent reply (<type>)  the last text a subagent wrote
//   ### Compaction summary       the summary written when the session was compacted
//   ## Background notification   a turn started by an injected task notification
//   ### Notification             the notification text
//
// Everything stays on this machine. Nothing is sent anywhere. Node built-ins only.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, rmSync, realpathSync } from 'node:fs'
import { join, resolve, isAbsolute } from 'node:path'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'

export const BUNDLE_VERSION = 2
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])
// Programs whose first argument says what was done (git push, npm test).
const SUBCOMMANDS = new Set([
  'git', 'npm', 'pnpm', 'yarn', 'bun', 'npx', 'gh', 'docker', 'kubectl', 'cargo', 'go', 'uv', 'uvx',
  'pip', 'pip3', 'poetry', 'dotnet', 'make', 'mvn', 'gradle', 'terraform', 'az', 'aws', 'gcloud',
  'brew', 'claude', 'deno', 'rails', 'bundle', 'composer', 'mix', 'swift', 'flutter', 'wrangler',
])
const MAX_CMDS = 8
const STUCK_LIMIT = 20

// ---------------------------------------------------------------- small helpers

export function configDir(env = process.env, home = homedir()) {
  return env.CLAUDE_CONFIG_DIR ? resolve(env.CLAUDE_CONFIG_DIR) : join(home, '.claude')
}

const pad = n => String(n).padStart(2, '0')
const localDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function parseDay(s, name) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '')
  if (!m) throw new Error(`--${name} must be a date like 2026-11-01`)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

// Whole local days. --days 30 means today and the 29 days before it.
export function resolveWindow({ days, from, to } = {}, now = new Date()) {
  let start
  let end
  if (from || to) {
    if (!from || !to) throw new Error('Give both --from and --to, or use --days')
    start = parseDay(from, 'from')
    end = parseDay(to, 'to')
  } else {
    const n = days === undefined ? 30 : Number(days)
    if (!Number.isInteger(n) || n < 1) throw new Error('--days must be a whole number of 1 or more')
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    start = new Date(end)
    start.setDate(start.getDate() - (n - 1))
  }
  if (start > end) throw new Error('--from is after --to')
  const endOfDay = new Date(end)
  endOfDay.setHours(23, 59, 59, 999)
  return { from: localDay(start), to: localDay(end), fromIso: start.toISOString(), toIso: endOfDay.toISOString() }
}

function fmtTime(iso) {
  return typeof iso === 'string' ? iso.replace('T', ' ').replace(/\.\d+Z$/, 'Z') : ''
}

function fenceFor(text) {
  let longest = 0
  for (const m of String(text).matchAll(/`+/g)) longest = Math.max(longest, m[0].length)
  return '`'.repeat(Math.max(3, longest + 1))
}

function block(text) {
  const fence = fenceFor(text)
  return `${fence}\n${text}\n${fence}`
}

const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Forward slashes, no trailing slash, so Windows and POSIX paths compare alike.
const normPath = p => String(p || '').replace(/\\/g, '/').replace(/\/+$/, '')

// A readable folder name for a project: its path under your home folder.
// /Users/jan/work/shop → work-shop, C:\Users\jan\work\shop → work-shop.
export function projectSlug(cwd, home = homedir()) {
  const c = normPath(cwd)
  const h = normPath(home)
  let rel = c
  if (h && (c.toLowerCase() === h.toLowerCase())) rel = 'home'
  else if (h && c.toLowerCase().startsWith(`${h.toLowerCase()}/`)) rel = c.slice(h.length + 1)
  return slugify(rel) || 'unknown-project'
}

// A path inside the project is shown relative to it; anything else as it is.
function shownPath(file, cwd) {
  const f = normPath(file)
  const c = normPath(cwd)
  if (c && f.toLowerCase().startsWith(`${c.toLowerCase()}/`)) return f.slice(c.length + 1)
  return f
}

// Program names from a shell command, never their arguments: "git status, npm test".
export function programsOf(command) {
  let text = String(command || '')
  // Heredoc bodies and quoted strings hold text, not commands.
  text = text.replace(/<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\s*\1\b/g, '')
  text = text.replace(/'[^']*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""')
  const out = []
  for (let seg of text.split(/\n|&&|\|\||;|\||\$\(|`/)) {
    seg = seg.trim().replace(/^[({!\s]+/, '')
    let tokens = seg.split(/\s+/).filter(Boolean)
    while (tokens.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0]) || ['sudo', 'time', 'env', 'exec', 'nohup', 'then', 'do', 'else'].includes(tokens[0]))) tokens = tokens.slice(1)
    if (!tokens.length) continue
    const prog = tokens[0].replace(/^.*[\\/]/, '')
    if (!/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(prog) || /^\d+$/.test(prog)) continue
    if (['if', 'fi', 'for', 'while', 'done', 'case', 'esac', 'in', 'function', 'return', 'true', 'false'].includes(prog)) continue
    const sub = tokens[1]
    const name = SUBCOMMANDS.has(prog) && sub && /^[a-z][a-z0-9:-]*$/.test(sub) ? `${prog} ${sub}` : prog
    if (!out.includes(name)) out.push(name)
  }
  if (out.length > MAX_CMDS) return [...out.slice(0, MAX_CMDS), '…'].join(', ')
  return out.join(', ')
}

function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map(b => (b.type === 'text' ? b.text : b.type === 'image' ? '[image]' : '')).filter(Boolean).join('\n')
}

const tagValue = (text, tag) => text.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1]?.trim() ?? null

// What a user record is. Tool results, hidden reminders and local command
// output are not things you typed.
export function classifyUser(r) {
  const c = r.message?.content
  if (r.isCompactSummary) return { kind: 'compaction', text: textOf(c) }
  if (Array.isArray(c) && c.some(b => b.type === 'tool_result')) return { kind: 'tool_results', blocks: c.filter(b => b.type === 'tool_result') }
  const text = textOf(c)
  if (r.origin?.kind === 'peer' || r.origin?.kind === 'task-notification' || /^\s*<task-notification>/.test(text)) return { kind: 'notification', text }
  if (r.isMeta) return { kind: 'skip' }
  if (/^\s*<command-(name|message)>/.test(text)) {
    const name = (tagValue(text, 'command-name') ?? tagValue(text, 'command-message') ?? '').replace(/^\//, '')
    const args = tagValue(text, 'command-args') ?? ''
    return { kind: 'prompt', text: `/${name}${args ? ` ${args}` : ''}`, command: name }
  }
  if (/^\s*<bash-input>/.test(text)) return { kind: 'prompt', text: `! ${tagValue(text, 'bash-input') ?? ''}`, command: null }
  if (/^\s*<(local-command-|bash-std|system-reminder)/.test(text) || /^Caveat: /.test(text)) return { kind: 'skip' }
  if (/^\[Request interrupted by user/.test(text)) return { kind: 'interrupt' }
  if (!text.trim()) return { kind: 'skip' }
  return { kind: 'prompt', text, command: null }
}

function resultText(b) {
  return typeof b.content === 'string' ? b.content : textOf(b.content)
}

// A refused tool call: by you at the permission prompt, or by a deny rule or
// the auto mode classifier.
function rejection(text) {
  if (/^The user doesn't want to (proceed|take this action)/.test(text)) return 'user_reject'
  if (/^Permission (for|to) .* (was )?denied/.test(text) || /^Permission to use .* has been denied/.test(text)) return 'denied_by_settings'
  if (/auto mode classifier/i.test(text.slice(0, 120))) return 'auto_mode'
  return null
}

// ---------------------------------------------------------------- reading files

function readJsonl(file) {
  const out = []
  let text
  try { text = readFileSync(file, 'utf8') } catch { return out }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try { out.push(JSON.parse(line)) } catch { /* a half-written last line */ }
  }
  return out
}

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

const isDir = p => { try { return statSync(p).isDirectory() } catch { return false } }
const mtime = p => { try { return statSync(p).mtimeMs } catch { return 0 } }

// Every main session file and subagent file modified since the window began.
// A file last written before the window can't hold anything inside it.
export function findFiles(projectsDir, sinceMs = 0) {
  const main = []
  const subagents = []
  if (!isDir(projectsDir)) return { main, subagents }
  for (const folder of readdirSync(projectsDir)) {
    const dir = join(projectsDir, folder)
    if (!isDir(dir)) continue
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (name.endsWith('.jsonl')) {
        if (mtime(p) >= sinceMs) main.push({ folder, file: p })
      } else if (isDir(join(p, 'subagents'))) {
        const sd = join(p, 'subagents')
        for (const f of readdirSync(sd)) {
          if (!f.endsWith('.jsonl') || mtime(join(sd, f)) < sinceMs) continue
          subagents.push({ folder, file: join(sd, f), meta: readJson(join(sd, f.replace(/\.jsonl$/, '.meta.json'))) ?? {}, agentId: f.replace(/^agent-/, '').replace(/\.jsonl$/, '') })
        }
      }
    }
  }
  return { main, subagents }
}

const byTime = (a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a._order - b._order)

// ---------------------------------------------------------------- one session

// Tool calls and their results, from one stream of records (the main
// conversation or one subagent). Returns calls in the order they were made.
function collectTools(records) {
  const calls = []
  const byId = new Map()
  const results = new Map()
  for (const r of records) {
    if (r.type === 'assistant') {
      for (const b of r.message?.content ?? []) {
        if (b.type !== 'tool_use') continue
        const call = { id: b.id, name: b.name, input: b.input ?? {}, timestamp: r.timestamp, uuid: r.uuid }
        calls.push(call)
        byId.set(b.id, call)
      }
    } else if (r.type === 'user' && Array.isArray(r.message?.content)) {
      for (const b of r.message.content) if (b.type === 'tool_result') results.set(b.tool_use_id, { isError: b.is_error === true, text: resultText(b), timestamp: r.timestamp })
    }
  }
  return { calls, results, byId }
}

function activityFor(call, result, cwd) {
  if (!result) return { line: `- tool ${call.name} — no result`, ok: false, counted: false }
  const rej = result.isError ? rejection(result.text) : null
  if (rej) return { line: `- permission REJECTED for ${call.name} (${rej})`, rejected: rej, counted: false }
  const bits = [`tool ${call.name}`, result.isError ? 'FAILED' : 'ok']
  if (call.name === 'Bash' && call.input.command) {
    const cmds = programsOf(call.input.command)
    if (cmds) bits.push(`cmd: ${cmds}`)
  } else if (WRITE_TOOLS.has(call.name)) {
    const f = call.input.file_path ?? call.input.notebook_path
    if (f) bits.push(`file: ${shownPath(f, cwd).replace(/\s+/g, ' ')}`)
  }
  return { line: `- ${bits.join(' — ')}`, failed: result.isError, counted: true }
}

function lastReplyText(records) {
  let text = ''
  for (const r of records) {
    if (r.type !== 'assistant' || r.message?.model === '<synthetic>') continue
    const t = (r.message?.content ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
    if (t) text = t
  }
  return text
}

function usageOf(records) {
  const seen = new Map()
  for (const r of records) {
    if (r.type !== 'assistant' || !r.message?.usage) continue
    seen.set(r.message.id ?? r.uuid, r.message.usage)
  }
  let tin = 0
  let tout = 0
  for (const u of seen.values()) {
    tin += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
    tout += u.output_tokens ?? 0
  }
  return { tokens_in: tin, tokens_out: tout }
}

// Turns a session's records (already in the window, in time order) into turns.
// A turn starts at a typed prompt or an injected notification; anything before
// the first is "Session activity".
export function buildSession({ sessionId, records, subagents = [], window, home = homedir() }) {
  const inWindow = r => typeof r.timestamp === 'string' && r.timestamp >= window.fromIso && r.timestamp <= window.toIso
  const all = records.filter(r => typeof r.timestamp === 'string')
  const main = all.filter(inWindow).sort(byTime)
  const cut = main.length !== all.length
  const firstWith = key => main.find(r => r[key])?.[key] ?? all.find(r => r[key])?.[key] ?? null
  const cwd = firstWith('cwd') ?? ''
  const entrypoint = firstWith('entrypoint') ?? 'cli'
  const gitBranch = firstWith('gitBranch')

  const turns = []
  let turn = null
  let typedCount = 0
  const startTurn = (kind, r, extra = {}) => {
    if (kind === 'prompt') typedCount++
    turn = { kind, number: kind === 'prompt' ? typedCount : null, started: r.timestamp, ended: r.timestamp, promptId: r.promptId ?? null, prompts: [], activity: [], replies: [], mainRequests: new Set(), subagentRequests: 0, apiErrors: 0, toolCalls: 0, toolFailures: 0, rejections: 0, events: 0, ...extra }
    turns.push(turn)
  }
  const ensureTurn = r => { if (!turn) startTurn('activity', r) }

  const { results } = collectTools(main)
  const models = new Set()
  const efforts = new Set()
  const toolStats = new Map()
  const skills = []
  const rejectionsList = []
  const errorDays = new Map()
  const dayRow = ts => {
    const d = ts.slice(0, 10)
    if (!errorDays.has(d)) errorDays.set(d, { day: d, api_errors: 0, tool_failures: 0, tool_calls: 0 })
    return errorDays.get(d)
  }
  const countTool = (name, failed, ts) => {
    const s = toolStats.get(name) ?? { tool_name: name, uses: 0, failures: 0 }
    s.uses++
    if (failed) s.failures++
    toolStats.set(name, s)
    const row = dayRow(ts)
    row.tool_calls++
    if (failed) row.tool_failures++
  }
  const addActivity = (call, target) => {
    const a = activityFor(call, results.get(call.id), cwd)
    if (call.name === 'Skill' && call.input.skill) {
      target.activity.push(`- skill ${call.input.skill}`)
      skills.push({ name: call.input.skill, at: call.timestamp })
    }
    target.activity.push(a.line)
    if (a.counted) {
      target.toolCalls++
      if (a.failed) target.toolFailures++
      countTool(call.name, a.failed, call.timestamp)
    }
    if (a.rejected) {
      target.rejections++
      rejectionsList.push({ tool: call.name, source: a.rejected, at: call.timestamp })
    }
  }

  const agentCallTurn = new Map() // Agent tool_use id → turn
  let lastCompactTrigger = null
  for (const r of main) {
    if (turn) { turn.ended = r.timestamp; turn.events++ }
    if (r.type === 'user') {
      const u = classifyUser(r)
      if (u.kind === 'prompt') {
        startTurn('prompt', r)
        turn.prompts.push({ heading: 'Prompt', text: u.text, command: u.command })
        if (u.command) skills.push({ name: u.command, at: r.timestamp })
      } else if (u.kind === 'notification') {
        startTurn('notification', r)
        turn.prompts.push({ heading: 'Notification', text: u.text })
      } else if (u.kind === 'compaction') {
        ensureTurn(r)
        if (lastCompactTrigger) turn.activity.push(`- compaction (${lastCompactTrigger})`)
        lastCompactTrigger = null
        turn.replies.push({ heading: 'Compaction summary', text: u.text })
      } else if (u.kind === 'interrupt') {
        ensureTurn(r)
        turn.activity.push('- interrupted by you')
      }
    } else if (r.type === 'assistant') {
      ensureTurn(r)
      const model = r.message?.model
      if (model === '<synthetic>') {
        const t = textOf(r.message?.content)
        if (r.isApiErrorMessage || /^API Error/i.test(t)) { turn.activity.push('- API ERROR'); turn.apiErrors++; dayRow(r.timestamp).api_errors++ }
        continue
      }
      if (model) models.add(model)
      if (typeof r.effort === 'string') efforts.add(r.effort)
      turn.mainRequests.add(r.message?.id ?? r.requestId ?? r.uuid)
      for (const b of r.message?.content ?? []) {
        if (b.type === 'tool_use') {
          addActivity({ id: b.id, name: b.name, input: b.input ?? {}, timestamp: r.timestamp }, turn)
          if (b.name === 'Agent' || b.name === 'Task') agentCallTurn.set(b.id, turn)
        }
      }
      const text = (r.message?.content ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
      if (text) {
        // One reply per model call: blocks of one message arrive as separate records.
        const id = r.message?.id ?? r.uuid
        const last = turn.replies.at(-1)
        if (last && last.heading === 'Reply' && last.id === id) last.text += `\n\n${text}`
        else turn.replies.push({ heading: 'Reply', id, text })
      }
    } else if (r.type === 'system' && r.subtype === 'compact_boundary') {
      lastCompactTrigger = r.compactMetadata?.trigger ?? null
    } else if (r.type === 'attachment' && r.attachment?.type === 'plan_mode') {
      ensureTurn(r)
      if (!turn.activity.includes('- plan mode')) turn.activity.push('- plan mode')
    }
  }

  // Subagents: their tool calls count in the turn that started them, as in the
  // dashboard, and their last text becomes a "Subagent reply".
  const subagentModels = new Set()
  for (const sa of subagents) {
    const recs = sa.records.filter(inWindow).sort(byTime)
    if (!recs.length || !turns.length) continue
    let target = sa.meta?.toolUseId ? agentCallTurn.get(sa.meta.toolUseId) : null
    if (!target) target = [...turns].reverse().find(t => t.started <= recs[0].timestamp) ?? turns[0]
    const tools = collectTools(recs)
    for (const call of tools.calls) {
      const a = activityFor(call, tools.results.get(call.id), cwd)
      target.activity.push(a.line)
      if (a.counted) { target.toolCalls++; if (a.failed) target.toolFailures++; countTool(call.name, a.failed, call.timestamp) }
      if (a.rejected) { target.rejections++; rejectionsList.push({ tool: call.name, source: a.rejected, at: call.timestamp }) }
    }
    const reqs = new Set()
    for (const r of recs) {
      if (r.type !== 'assistant' || r.message?.model === '<synthetic>') continue
      if (r.message?.model) subagentModels.add(r.message.model)
      reqs.add(r.message?.id ?? r.uuid)
    }
    target.subagentRequests += reqs.size
    const reply = lastReplyText(recs)
    const type = sa.meta?.agentType || 'subagent'
    if (reply) target.replies.push({ heading: `Subagent reply (${type})`, text: reply })
  }

  const typed = turns.filter(t => t.kind === 'prompt')
  const promptTexts = typed.map(t => t.prompts[0].text)
  return {
    sessionId,
    cwd,
    gitBranch,
    product: entrypoint,
    project: projectSlug(cwd, home),
    started: main[0]?.timestamp ?? null,
    ended: main.at(-1)?.timestamp ?? null,
    cut,
    turns,
    typedPrompts: typed.length,
    promptLengths: promptTexts.map(t => t.length),
    toolCalls: turns.reduce((n, t) => n + t.toolCalls, 0),
    toolFailures: turns.reduce((n, t) => n + t.toolFailures, 0),
    models: [...new Set([...models, ...subagentModels])].sort(),
    efforts: [...efforts].sort(),
    tokens: usageOf(main),
    toolStats,
    skills,
    rejections: rejectionsList,
    errorDays,
  }
}

export function renderSession(s, window) {
  const out = [
    '---',
    `session_id: ${s.sessionId}`,
    'user: you',
    `product: ${s.product}`,
    `project: ${s.project}`,
    `cwd: ${s.cwd}`,
    ...(s.gitBranch ? [`git_branch: ${s.gitBranch}`] : []),
    `started: ${s.started}`,
    `ended: ${s.ended}`,
    `prompts: ${s.typedPrompts}`,
    `tool_calls: ${s.toolCalls}`,
    `tool_failures: ${s.toolFailures}`,
    `models: ${s.models.length ? s.models.join(', ') : 'unknown'}`,
    ...(s.efforts.length ? [`effort: ${s.efforts.join(', ')}`] : []),
    ...(s.cut ? [`window_from: ${window.fromIso}`, `window_to: ${window.toIso}`, 'cut_at_window_edge: true'] : []),
    '---',
    '',
    `# Session ${s.sessionId}`,
    '',
  ]
  if (s.cut) out.push(`> This session has activity outside the window (${window.from} to ${window.to}). Only what happened inside it is shown.`, '')

  for (const t of s.turns) {
    const lines = []
    const when = fmtTime(t.started)
    lines.push(t.kind === 'prompt' ? `## Turn ${t.number} — ${when}` : t.kind === 'notification' ? `## Background notification — ${when}` : `## Session activity — ${when}`, '')
    for (const p of t.prompts) {
      lines.push(`### ${p.heading}`, '', block(p.text), '')
      if (p.command) lines.push(`_command: ${p.command}_`, '')
    }
    if (t.activity.length) lines.push('### Activity', '', ...t.activity, '')
    for (const r of t.replies) lines.push(`### ${r.heading}`, '', block(r.text), '')
    if (lines.length <= 2) continue
    out.push(...lines)
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`
}

// ---------------------------------------------------------------- the bundle

function matchesProject(cwd, folder, filter) {
  if (!filter) return true
  const f = filter.trim()
  if ((isAbsolute(f) || /^[A-Za-z]:[\\/]/.test(f) || f.startsWith('~')) && !f.includes('*')) {
    const full = normPath(f.startsWith('~') ? join(homedir(), f.slice(1)) : resolve(f)).toLowerCase()
    const c = normPath(cwd).toLowerCase()
    return c === full || c.startsWith(`${full}/`)
  }
  const needle = f.toLowerCase()
  return normPath(cwd).toLowerCase().includes(needle) || folder.toLowerCase().includes(needle)
}

export function buildBundle({ projectsDir, window, project = null, out, home = homedir(), now = new Date() }) {
  const sinceMs = Date.parse(window.fromIso)
  const { main, subagents } = findFiles(projectsDir, sinceMs)

  // Group by session id, not by file: a resumed session can span files.
  const sessions = new Map()
  let order = 0
  for (const { folder, file } of main) {
    for (const r of readJsonl(file)) {
      r._order = order++
      const id = r.sessionId ?? file.replace(/^.*[\\/]/, '').replace(/\.jsonl$/, '')
      if (!sessions.has(id)) sessions.set(id, { id, folder, records: [], subagents: new Map() })
      const s = sessions.get(id)
      if (r.isSidechain) {
        // Older Claude Code versions kept subagent records in the main file.
        const key = r.agentId ?? 'sidechain'
        if (!s.subagents.has(key)) s.subagents.set(key, { meta: {}, records: [] })
        s.subagents.get(key).records.push(r)
      } else {
        s.records.push(r)
      }
    }
  }
  for (const sa of subagents) {
    const recs = readJsonl(sa.file)
    const id = recs.find(r => r.sessionId)?.sessionId
    if (!id || !sessions.has(id)) continue
    recs.forEach(r => { r._order = order++ })
    sessions.get(id).subagents.set(sa.agentId, { meta: sa.meta, records: recs })
  }

  // A record copied into a later session (a fork or resume) counts once, in the
  // session that wrote it first.
  const ordered = [...sessions.values()].map(s => ({ ...s, first: s.records.reduce((m, r) => (r.timestamp && (!m || r.timestamp < m) ? r.timestamp : m), null) }))
    .filter(s => s.first)
    .sort((a, b) => (a.first < b.first ? -1 : 1))
  const seen = new Set()
  for (const s of ordered) {
    s.records = s.records.filter(r => {
      if (!r.uuid) return true
      if (seen.has(r.uuid)) return false
      seen.add(r.uuid)
      return true
    })
  }

  const root = join(out, `bundle-local-${window.from}-${window.to}`)
  if (existsSync(root)) {
    const old = readJson(join(root, 'manifest.json'))
    if (old?.scope?.type !== 'local') throw new Error(`${root} exists and is not a bundle this script wrote; choose another --out`)
    rmSync(root, { recursive: true, force: true })
  }
  mkdirSync(join(root, 'transcripts'), { recursive: true })

  const built = []
  const skipped = { no_typed_prompt: 0, headless: 0, other_project: 0 }
  for (const s of ordered) {
    const session = buildSession({ sessionId: s.id, records: s.records, subagents: [...s.subagents.values()], window, home })
    if (!session.started) continue // nothing inside the window
    if (!matchesProject(session.cwd, s.folder, project)) { skipped.other_project++; continue }
    if (session.typedPrompts === 0) {
      if (/^sdk/.test(session.product)) skipped.headless++
      else skipped.no_typed_prompt++
      continue
    }
    const transcript = `transcripts/${session.project}/${session.started.slice(0, 10)}-${slugify(s.id) || 'session'}.md`
    mkdirSync(join(root, 'transcripts', session.project), { recursive: true })
    writeFileSync(join(root, transcript), renderSession(session, window))
    built.push({ session, transcript })
  }
  built.sort((a, b) => (a.session.started < b.session.started ? -1 : 1))

  const manifest = {
    bundle_version: BUNDLE_VERSION,
    anonymised: false,
    generated_at: now.toISOString(),
    scope: { type: 'local', name: 'local', project_filter: project },
    window: { from: window.fromIso, to: window.toIso, from_day: window.from, to_day: window.to },
    content_captured: true,
    source: { projects_dir: projectsDir },
    members: [{ label: 'you' }],
    sessions: built.map(({ session: s, transcript }) => ({
      session_id: s.sessionId,
      member: 'you',
      project: s.project,
      cwd: s.cwd,
      started_at: s.started,
      ended_at: s.ended,
      prompts: s.typedPrompts,
      tool_calls: s.toolCalls,
      tool_failures: s.toolFailures,
      models: s.models,
      effort: s.efforts,
      tokens_in: s.tokens.tokens_in,
      tokens_out: s.tokens.tokens_out,
      product: s.product,
      transcript,
      crosses_window_edge: s.cut,
    })),
    skipped_sessions: skipped,
    metrics: metricsFor(built.map(b => b.session), window),
    metrics_not_available: [
      'tools[].avg_duration_ms: transcripts do not record how long each tool call took',
      'skills.unused: needs other people\'s usage to compare against; always empty here',
      'stuck[].user_id: there is one person, so it is left out',
      'stuck[].api_errors: only API errors Claude Code wrote into the transcript are counted',
      'friction[].users: always 1',
    ],
    warnings: [],
  }
  writeFileSync(join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  return { root, manifest }
}

export function metricsFor(sessions, window) {
  const lengths = sessions.flatMap(s => s.promptLengths)
  const turns = sessions.reduce((n, s) => n + s.typedPrompts, 0)
  const toolCalls = sessions.reduce((n, s) => n + s.toolCalls, 0)
  const toolFailures = sessions.reduce((n, s) => n + s.toolFailures, 0)
  const skillUses = sessions.reduce((n, s) => n + s.skills.length, 0)

  const tools = new Map()
  for (const s of sessions) {
    for (const t of s.toolStats.values()) {
      const row = tools.get(t.tool_name) ?? { tool_name: t.tool_name, uses: 0, failures: 0, sessions: 0 }
      row.uses += t.uses
      row.failures += t.failures
      row.sessions++
      tools.set(t.tool_name, row)
    }
  }

  const skills = new Map()
  for (const s of sessions) {
    for (const k of s.skills) {
      const row = skills.get(k.name) ?? { name: k.name, uses: 0, last_used: k.at }
      row.uses++
      if (k.at > row.last_used) row.last_used = k.at
      skills.set(k.name, row)
    }
  }

  const stuck = []
  for (const s of sessions) {
    for (const t of s.turns) {
      if (t.toolCalls <= 1) continue
      const prompt = t.prompts[0]
      stuck.push({
        prompt_id: t.promptId ?? `${s.sessionId}:${t.number ?? t.started}`,
        session_id: s.sessionId,
        turn: t.number,
        started_at: t.started,
        ended_at: t.ended,
        event_count: t.events,
        tool_calls: t.toolCalls,
        tool_failures: t.toolFailures,
        api_errors: t.apiErrors,
        rejections: t.rejections,
        api_requests: t.mainRequests.size + t.subagentRequests,
        main_requests: t.mainRequests.size,
        subagent_requests: t.subagentRequests,
        prompt_length: prompt ? prompt.text.length : null,
        elapsed_seconds: (Date.parse(t.ended) - Date.parse(t.started)) / 1000,
        effort: t.mainRequests.size,
        effort_basis: 'requests',
      })
    }
  }
  const score = r => r.tool_failures * 3 + r.rejections * 2 + r.api_errors * 2 + r.main_requests
  stuck.sort((a, b) => score(b) - score(a) || b.elapsed_seconds - a.elapsed_seconds)

  const friction = new Map()
  for (const s of sessions) {
    for (const r of s.rejections) {
      const row = friction.get(r.tool) ?? { tool_name: r.tool, rejections: 0, by_you: 0, by_settings_or_auto_mode: 0, users: 1, last_rejected: r.at }
      row.rejections++
      if (r.source === 'user_reject') row.by_you++
      else row.by_settings_or_auto_mode++
      if (r.at > row.last_rejected) row.last_rejected = r.at
      friction.set(r.tool, row)
    }
  }

  const errors = new Map()
  for (const s of sessions) {
    for (const d of s.errorDays.values()) {
      const row = errors.get(d.day) ?? { day: d.day, api_errors: 0, tool_failures: 0, tool_calls: 0 }
      row.api_errors += d.api_errors
      row.tool_failures += d.tool_failures
      row.tool_calls += d.tool_calls
      errors.set(d.day, row)
    }
  }

  const n = sessions.length
  return {
    days: { from: window.fromIso, to: window.toIso },
    summary: {
      sessions: n,
      turns,
      prompts: turns,
      tool_calls: toolCalls,
      tool_failures: toolFailures,
      skill_uses: skillUses,
      avg_prompt_length: lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : 0,
      turns_per_session: n ? Number((turns / n).toFixed(1)) : 0,
      tool_calls_per_turn: turns ? Number((toolCalls / turns).toFixed(1)) : 0,
      tool_failure_rate: toolCalls ? Number((toolFailures / toolCalls).toFixed(3)) : 0,
    },
    tools: [...tools.values()].sort((a, b) => b.uses - a.uses),
    skills: { used: [...skills.values()].sort((a, b) => b.uses - a.uses), unused: [] },
    stuck: stuck.slice(0, STUCK_LIMIT),
    friction: [...friction.values()].sort((a, b) => b.rejections - a.rejections),
    errors: [...errors.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
  }
}

// ---------------------------------------------------------------- CLI

function main() {
  const { values } = parseArgs({
    options: {
      days: { type: 'string' },
      from: { type: 'string' },
      to: { type: 'string' },
      project: { type: 'string' },
      out: { type: 'string' },
      'config-dir': { type: 'string' },
    },
  })
  if (values.days && (values.from || values.to)) throw new Error('Use --days or --from/--to, not both')
  const window = resolveWindow({ days: values.days, from: values.from, to: values.to })
  const config = values['config-dir'] ? resolve(values['config-dir']) : configDir()
  const projectsDir = join(config, 'projects')
  if (!isDir(projectsDir)) throw new Error(`No Claude Code transcripts found at ${projectsDir}. Set CLAUDE_CONFIG_DIR if your config lives elsewhere.`)
  const out = resolve(values.out ?? join(homedir(), 'claude-practice-review', `${window.from}-to-${window.to}`))
  const { root, manifest } = buildBundle({ projectsDir, window, project: values.project ?? null, out })
  process.stdout.write(`${JSON.stringify({
    bundle: root,
    window: `${window.from} to ${window.to}`,
    sessions: manifest.sessions.length,
    projects: new Set(manifest.sessions.map(s => s.project)).size,
    skipped_sessions: manifest.skipped_sessions,
  })}\n`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main()
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
