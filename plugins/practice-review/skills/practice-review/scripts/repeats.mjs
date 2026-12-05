#!/usr/bin/env node
// Find instructions you typed in more than one session: the candidates for a
// line in CLAUDE.md.
//
//   node repeats.mjs <bundle> [--min-sessions 2]
//
// Splits every typed prompt (slash commands left out) into sentences and lines,
// and lists those that appear in at least --min-sessions sessions:
//   - exact repeats, after lower-casing and dropping punctuation;
//   - loose repeats of rule-like sentences ("always…", "never…", "don't…",
//     "make sure…", "use … instead"), matched on their content words in any
//     order, so "always run the tests first" and "run the tests first, always"
//     meet.
// Writes <bundle>/repeats.md with each sentence, how many sessions it is in,
// and where (<transcript>#turn-n), and prints a summary. A human or Claude still
// decides which repeats are instructions worth keeping. Node built-ins only.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { parseTranscript } from './index.mjs'

const RULE = /\b(always|never|don'?t|do not|make sure|remember|stop|avoid|instead|must|prefer|please use|use \w+)\b/i
const STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'are', 'was', 'but', 'not', 'can', 'all', 'any', 'its', 'our', 'from', 'then', 'when', 'what', 'have', 'has', 'will', 'just', 'please', 'also', 'into', 'them', 'they', 'there'])
const MAX_ROWS = 60

const normalise = s => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()

export function sentences(prompt) {
  return String(prompt)
    .split(/\n+|(?<=[.!?])\s+/)
    .map(s => s.replace(/^[-*>\d.)\s]+/, '').trim())
    .filter(s => {
      const words = normalise(s).split(' ').filter(Boolean)
      return words.length >= 4 && words.length <= 40 && !/^[`{[<]/.test(s)
    })
}

const looseKey = s => [...new Set(normalise(s).split(' ').filter(w => w.length >= 3 && !STOP.has(w)))].sort().join(' ')

export function findRepeats(prompts, minSessions = 2) {
  // prompts: [{ session, where, text }]
  const exact = new Map()
  const loose = new Map()
  for (const p of prompts) {
    for (const s of sentences(p.text)) {
      const add = (map, key) => {
        if (!key) return
        const row = map.get(key) ?? { text: s, sessions: new Set(), where: [] }
        row.sessions.add(p.session)
        if (row.where.length < 6) row.where.push(p.where)
        map.set(key, row)
      }
      add(exact, normalise(s))
      if (RULE.test(s)) add(loose, looseKey(s))
    }
  }
  const keep = map => [...map.values()].filter(r => r.sessions.size >= minSessions)
  const exactRows = keep(exact)
  // A loose match that adds nothing to an exact one (same sessions) is left out.
  const exactCount = new Map(exactRows.map(r => [normalise(r.text), r.sessions.size]))
  const looseRows = keep(loose).filter(r => (exactCount.get(normalise(r.text)) ?? 0) < r.sessions.size)
  const sort = rows => rows.sort((a, b) => b.sessions.size - a.sessions.size || a.text.localeCompare(b.text))
  return { exact: sort(exactRows), loose: sort(looseRows) }
}

export function bundlePrompts(bundle) {
  const manifest = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'))
  const prompts = []
  for (const s of manifest.sessions) {
    const full = join(bundle, 'full', s.transcript)
    const text = readFileSync(existsSync(full) ? full : join(bundle, s.transcript), 'utf8')
    for (const t of parseTranscript(text)) {
      if (t.kind !== 'prompt' || t.text === null || t.command) continue
      prompts.push({ session: s.session_id, where: `${s.transcript}#${t.anchor ?? `turn-${t.number}`}`, text: t.text })
    }
  }
  return prompts
}

function table(rows) {
  if (!rows.length) return ['None found.', '']
  const cell = s => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ')
  return [
    '| Sentence | Sessions | Where |',
    '|---|---|---|',
    ...rows.slice(0, MAX_ROWS).map(r => `| ${cell(r.text)} | ${r.sessions.size} | ${r.where.join('<br>')} |`),
    ...(rows.length > MAX_ROWS ? [`| …and ${rows.length - MAX_ROWS} more | | |`] : []),
    '',
  ]
}

export function writeRepeats(bundle, minSessions = 2) {
  const { exact, loose } = findRepeats(bundlePrompts(bundle), minSessions)
  const out = [
    '# Repeated sentences in your prompts',
    '',
    `Sentences typed in ${minSessions} or more sessions. Not every repeat is an instruction; pick the ones that tell Claude how to work.`,
    '',
    '## Exact repeats',
    '',
    ...table(exact),
    '## Rule-like sentences with the same words',
    '',
    ...table(loose),
  ]
  writeFileSync(join(bundle, 'repeats.md'), `${out.join('\n').trimEnd()}\n`)
  return { repeats: join(bundle, 'repeats.md'), exact: exact.length, loose: loose.length }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'min-sessions': { type: 'string' } } })
    if (!positionals[0]) throw new Error('Usage: repeats.mjs <bundle folder> [--min-sessions 2]')
    process.stdout.write(`${JSON.stringify(writeRepeats(positionals[0], Number(values['min-sessions'] ?? 2)))}\n`)
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
