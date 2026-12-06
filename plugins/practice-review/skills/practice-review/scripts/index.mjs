#!/usr/bin/env node
// One line per turn across a whole bundle, so a reader can find the sessions
// worth opening without reading every transcript.
//
//   node index.mjs <bundle>          writes <bundle>/index.md and prints a summary
//
// Each session gets a heading line (transcript path, project, start and end,
// prompts, the models that answered in the main conversation), then one line
// per turn:
//
//   turn-3  2026-11-10 09:05  +1h12m COLD  /review  tools 7, failed 1  plan, subagent  "first words of the prompt…"
//
//   - the anchor (turn-n, notification-n, shell-n, activity-n): cite or link as
//     <transcript>#turn-3
//   - the time (UTC) and the gap since the previous turn in the same session;
//     COLD marks a gap of an hour or more before a prompt you typed
//   - the slash command, if any, and skills Claude ran
//   - tool calls, failures and refusals; flags: plan (plan mode),
//     compaction (auto|manual|…), subagent, interrupted, api-error
//   - the opening of the prompt or notification, on one line
//
// Reads full/<transcript> when it exists (the untouched copy), otherwise the
// transcript itself, so it works before or after strip-bash and condense.
// Node built-ins only.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OPENING = 140

// Turn sections of one transcript, in order.
export function parseTranscript(text) {
  const lines = text.split('\n')
  const sections = []
  let anchor = null
  let current = null
  let sub = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const a = line.match(/^<a id="([^"]+)"><\/a>$/)
    if (a) { anchor = a[1]; continue }
    const h = line.match(/^## (Turn (\d+)|Background notification|Shell command|Session activity) — (.+)$/)
    if (h) {
      const kind = h[2] ? 'prompt' : h[1] === 'Background notification' ? 'notification' : h[1] === 'Shell command' ? 'shell' : 'activity'
      current = { kind, number: h[2] ? Number(h[2]) : null, anchor, time: h[3].trim(), text: null, command: null, skills: [], tools: 0, failed: 0, rejected: 0, flags: [] }
      sections.push(current)
      anchor = null
      sub = null
      continue
    }
    if (!current) continue
    const s = line.match(/^### (.+)$/)
    if (s) {
      sub = s[1]
      if (sub.startsWith('Subagent reply') && !current.flags.includes('subagent')) current.flags.push('subagent')
      continue
    }
    const fence = line.match(/^(`{3,})$/)
    if (fence && sub) {
      const close = lines.indexOf(fence[1], i + 1)
      if (close !== -1) {
        if (current.text === null && ['Prompt', 'Notification', 'Shell command'].includes(sub)) current.text = lines.slice(i + 1, close).join('\n')
        i = close
        continue
      }
    }
    const cmd = line.match(/^_command: (.+)_$/)
    if (cmd) { current.command = cmd[1]; continue }
    if (sub !== 'Activity' || !line.startsWith('- ')) continue
    const tool = line.match(/^- tool \S+ — (ok|FAILED)(?: ×(\d+))?/)
    if (tool) {
      const n = Number(tool[2] ?? 1)
      current.tools += n
      if (tool[1] === 'FAILED') current.failed += n
    } else if (line.startsWith('- permission REJECTED')) current.rejected++
    else if (line.startsWith('- skill ')) current.skills.push(line.slice(8).trim())
    else if (line === '- plan mode') current.flags.push('plan')
    else if (line.startsWith('- compaction')) current.flags.push(line.slice(2).replace(/^compaction \((.+)\)$/, 'compaction $1'))
    else if (line === '- interrupted by you') current.flags.push('interrupted')
    else if (line.startsWith('- API ERROR')) current.flags.push('api-error')
  }
  return sections
}

const toDate = t => Date.parse(String(t).replace(' ', 'T'))

function fmtGap(ms) {
  if (!Number.isFinite(ms)) return '-'
  const m = Math.round(ms / 60000)
  if (m < 60) return `+${m}m`
  return `+${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
}

export function opening(text) {
  if (text === null || text === undefined) return ''
  const one = String(text).replace(/\s*\n\s*/g, ' ⏎ ').replace(/\s+/g, ' ').trim()
  return one.length > OPENING ? `${one.slice(0, OPENING)}…` : one
}

const EMPTY = new Set(['clear', 'exit', 'quit'])

export function indexLines(sections) {
  const out = []
  let prev = null
  let afterClear = false
  for (const s of sections) {
    const t = toDate(s.time)
    const gapMs = prev === null ? NaN : t - prev
    prev = t
    // After /clear the context is empty, so a long gap costs nothing: no COLD.
    const fresh = afterClear || EMPTY.has(s.command)
    afterClear = s.kind === 'prompt' ? EMPTY.has(s.command) : afterClear
    const bits = [
      (s.anchor ?? (s.number ? `turn-${s.number}` : s.kind)).padEnd(15),
      s.time.replace(/:\d\dZ$/, '').padEnd(16),
      `${fmtGap(gapMs)}${s.kind === 'prompt' && !fresh && gapMs >= 3600000 ? ' COLD' : ''}`.padEnd(13),
    ]
    if (s.command) bits.push(`/${s.command}`)
    if (s.skills.length) bits.push(`skills: ${[...new Set(s.skills)].join(', ')}`)
    const counts = [`tools ${s.tools}`]
    if (s.failed) counts.push(`failed ${s.failed}`)
    if (s.rejected) counts.push(`refused ${s.rejected}`)
    bits.push(counts.join(', '))
    if (s.flags.length) bits.push([...new Set(s.flags)].join(', '))
    if (s.kind !== 'prompt' && s.kind !== 'activity') bits.push(`[${s.kind}]`)
    if (s.text !== null) bits.push(`"${opening(s.text)}"`)
    out.push(bits.join('  ').trimEnd())
  }
  return out
}

const fm = (text, key) => text.match(new RegExp(`^${key}: (.*)$`, 'm'))?.[1]?.trim() ?? ''

export function buildIndex(bundle) {
  const manifest = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'))
  const out = [
    '# Turn index',
    '',
    `Window ${manifest.window.from_day ?? manifest.window.from} to ${manifest.window.to_day ?? manifest.window.to} · ${manifest.sessions.length} sessions. One line per turn: anchor, time (UTC), gap since the previous turn (COLD = an hour or more before a typed prompt), command, skills, tool counts, flags, opening words. Cite a turn as <transcript>#<anchor>.`,
    '',
  ]
  let lines = 0
  for (const s of manifest.sessions) {
    const full = join(bundle, 'full', s.transcript)
    const text = readFileSync(existsSync(full) ? full : join(bundle, s.transcript), 'utf8')
    const sections = parseTranscript(text)
    const main = (s.main_models ?? []).join(', ') || fm(text, 'main_models') || fm(text, 'models')
    out.push(`## ${s.transcript} · ${s.project} · ${String(s.started_at).slice(0, 16).replace('T', ' ')} to ${String(s.ended_at).slice(11, 16)} · ${s.prompts} prompts · ${main}`, '')
    const rows = indexLines(sections)
    lines += rows.length
    out.push('```', ...rows, '```', '')
  }
  writeFileSync(join(bundle, 'index.md'), `${out.join('\n').trimEnd()}\n`)
  return { index: join(bundle, 'index.md'), sessions: manifest.sessions.length, turns: lines }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const bundle = process.argv[2]
  if (!bundle) {
    process.stderr.write('Usage: index.mjs <bundle folder>\n')
    process.exit(1)
  }
  try {
    process.stdout.write(`${JSON.stringify(buildIndex(bundle))}\n`)
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
