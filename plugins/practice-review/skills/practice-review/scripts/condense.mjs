#!/usr/bin/env node
// Shrink an export bundle's transcripts to what usage-pattern analysis needs,
// before an LLM reads them. Runs strip-bash first, then:
//
// - Typed prompts are never touched. They are the evidence for how people
//   ask, and only a few percent of a bundle.
// - The last reply in a turn, which is what the person read before typing
//   again, loses its code blocks (one `[code block: N lines]` line each) and
//   keeps its opening and closing lines. The opening says what Claude did; the
//   end is where it asks or claims it's done. Replies before it in the same
//   turn are Claude narrating its own steps ("Now let me check…"), so each
//   becomes a single cut line.
// - Subagent hand-backs, task notifications and compaction summaries are cut
//   to a short opening, and subagent replies to a stub. Together they were
//   over half of a month's bundle, and the analysis mostly needs that they
//   happened.
// - Runs of successful calls to one tool in an Activity section become one
//   `- tool Read — ok ×N` line, so per-turn tool counts still work. Failures,
//   rejections, skills and errors are kept as they are. When the lines name
//   the files written (`— file: <path>`), the merged line lists them:
//   `- tool Edit — ok ×N — files: a, b`. Agent setup files (CLAUDE.md,
//   AGENTS.md, anything under .claude/, .mcp.json) are always listed, since
//   they are the evidence of someone improving the shared harness; other
//   files are listed up to a cap.
//
// Nothing is lost for good. Each shortened block is followed by a line
// `_(cut N: shortened from C characters)_`, numbered per transcript, and
// condense() returns the original text of every cut. The API hands those to
// the model through a lookup tool; the CLI keeps the untouched transcripts
// under <bundle>/full/, named in each transcript's front matter.
//
// Runs in place on an unzipped bundle and is safe to run twice. The API
// imports condense(), so keep that function free of file system access.

import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripTranscript, transcriptPaths } from './strip-bash.mjs'

const MARKER = 'condensed: true'

export const LIMITS = {
  replyHead: 800,
  replyTail: 300,
  notification: 500,
  compaction: 1200,
}

const OK_LINE = /^- tool (\S+) — ok(?: — \d[\d.]*(?:ms|s|m\d+s))?(?: — file: (.+))?$/
const HARNESS_FILE = /(^|[\\/])(CLAUDE(\.local)?\.md|AGENTS\.md|\.mcp\.json)$|(^|[\\/])\.claude[\\/]/i
const MAX_FILES = 6

// Harness files first and all of them, then others up to MAX_FILES in total.
function fileList(files) {
  const harness = files.filter(f => HARNESS_FILE.test(f))
  const other = files.filter(f => !HARNESS_FILE.test(f))
  const shown = [...harness, ...other.slice(0, Math.max(0, MAX_FILES - harness.length))]
  const more = files.length - shown.length
  return `${shown.join(', ')}${more > 0 ? `, +${more} more` : ''}`
}

function head(text, n) {
  if (text.length <= n) return text
  return `${text.slice(0, n).trimEnd()}\n[…]`
}

function headAndTail(text, h, t) {
  if (text.length <= h + t + 200) return text
  return `${text.slice(0, h).trimEnd()}\n[…]\n${text.slice(-t).trimStart()}`
}

// Fenced code inside a reply becomes one line. The reply itself is wrapped in a
// longer fence by the renderer, so these fences are always shorter than it.
function dropCode(text) {
  return text.replace(/^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm, (_, _fence, body) => {
    const lines = body.split('\n').length - 1
    return `[code block: ${lines} line${lines === 1 ? '' : 's'}]`
  })
}

// <task-notification> carries ids and an output path before the useful part;
// keep its summary and status, then the start of the result.
function condenseNotification(text) {
  const tag = name => text.match(new RegExp(`<${name}>([\\s\\S]*?)(?:</${name}>|$)`))?.[1]?.trim()
  if (/^\s*<task-notification>/.test(text)) {
    const parts = [tag('summary'), tag('status') && `status: ${tag('status')}`].filter(Boolean)
    const result = tag('result')
    if (result) parts.push(head(result, LIMITS.notification))
    return `<task-notification>\n${parts.join('\n')}\n</task-notification>`
  }
  return head(text, LIMITS.notification)
}

function condenseBody(kind, text) {
  if (kind === 'Reply') return headAndTail(dropCode(text), LIMITS.replyHead, LIMITS.replyTail)
  if (kind === 'Notification') return condenseNotification(text)
  // The heading, the Agent tool line and the hand-back notification already
  // show the subagent ran and what came back; its own working text doesn't
  // say anything about how the person works.
  if (kind.startsWith('Subagent reply')) return '[subagent working text not shown]'
  if (kind === 'Compaction summary') return head(text, LIMITS.compaction)
  return text // Prompt, and anything unknown: untouched
}

function fenceFor(text) {
  let longest = 0
  for (const m of text.matchAll(/`+/g)) longest = Math.max(longest, m[0].length)
  return '`'.repeat(Math.max(3, longest + 1))
}

// Merge consecutive successful calls to the same tool into one counted line.
function collapseActivity(lines) {
  const out = []
  let run = null
  const flush = () => {
    if (run && run.n === 1) out.push(run.line)
    else if (run) out.push(`- tool ${run.tool} — ok ×${run.n}${run.files.length ? ` — files: ${fileList(run.files)}` : ''}`)
    run = null
  }
  const addFile = (file) => {
    if (file && !run.files.includes(file)) run.files.push(file)
  }
  for (const line of lines) {
    const m = line.match(OK_LINE)
    if (m && run && run.tool === m[1]) { run.n++; addFile(m[2]); continue }
    flush()
    if (m) { run = { tool: m[1], n: 1, line, files: [] }; addFile(m[2]) }
    else out.push(line)
  }
  flush()
  return out
}

// Is there another main reply in this turn after line `from`?
function laterReply(lines, from) {
  for (let j = from; j < lines.length; j++) {
    if (lines[j] === '### Reply') return true
    if (lines[j].startsWith('## ')) return false
  }
  return false
}

// Returns { text, cuts: [{ n, kind, text }], skipped }. fullPath, when given,
// is written into the front matter so a reader knows where the original is.
export function condenseTranscript(text, { fullPath = null } = {}) {
  const fmEnd = text.startsWith('---\n') ? text.indexOf('\n---\n', 4) : -1
  const fm = fmEnd === -1 ? '' : text.slice(0, fmEnd + 1)
  if (fm.includes(MARKER)) return { text, cuts: [], skipped: true }
  const body = fmEnd === -1 ? text : text.slice(fmEnd + 5)

  const lines = body.split('\n')
  const out = []
  const cuts = []
  let section = null
  let activity = null
  const endActivity = () => {
    if (activity) out.push(...collapseActivity(activity))
    activity = null
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const heading = line.match(/^#{2,3} (.*)$/)
    if (heading) {
      endActivity()
      section = line.startsWith('### ') ? heading[1].replace(/ —.*$/, '') : null
      out.push(line)
      if (section === 'Activity') activity = []
      continue
    }
    const open = line.match(/^(`{3,})$/)
    if (open && section && section !== 'Activity') {
      const close = lines.indexOf(open[1], i + 1)
      if (close !== -1) {
        const original = lines.slice(i + 1, close).join('\n')
        if (section === 'Reply' && laterReply(lines, close + 1)) {
          const n = cuts.length + 1
          cuts.push({ n, kind: 'Reply', text: original })
          out.push(`_(cut ${n}: in-between reply, ${original.length} characters)_`)
          i = close
          continue
        }
        const content = condenseBody(section, original)
        const fence = fenceFor(content)
        out.push(fence, content, fence)
        if (content !== original) {
          const n = cuts.length + 1
          cuts.push({ n, kind: section, text: original })
          out.push(`_(cut ${n}: shortened from ${original.length} characters)_`)
        }
        i = close
        continue
      }
    }
    if (activity && line.startsWith('- ')) activity.push(line)
    else if (activity && activity.length === 0 && line === '') out.push(line) // blank after the heading
    else {
      endActivity()
      out.push(line)
    }
  }
  endActivity()

  const extra = `${MARKER}\n${fullPath && cuts.length ? `full_transcript: ${fullPath}\n` : ''}`
  const newFm = fm ? `${fm}${extra}---\n` : `---\n${extra}---\n`
  return { text: newFm + out.join('\n'), cuts, skipped: false }
}

// strip-bash, then condense: the one transform both the API and the CLI apply.
export function condense(markdown, options) {
  const stripped = stripTranscript(markdown)
  const r = condenseTranscript(stripped.text, options)
  return {
    markdown: r.text,
    cuts: r.cuts,
    bash_calls: stripped.bash_calls,
    bash_failures: stripped.bash_failures,
  }
}

// In place. The untouched transcript goes to <bundle>/full/<path> first, so an
// agent that needs a cut block's full text can open it there.
export function condenseBundle(bundle) {
  let before = 0
  let after = 0
  let cutCount = 0
  const paths = transcriptPaths(bundle)
  for (const path of paths) {
    const file = join(bundle, path)
    const text = readFileSync(file, 'utf8')
    const fullPath = `full/${path}`
    const { markdown, cuts } = condense(text, { fullPath })
    if (markdown === text) continue
    const full = join(bundle, fullPath)
    if (!existsSync(full)) {
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, text)
    }
    writeFileSync(file, markdown)
    before += Buffer.byteLength(text)
    after += Buffer.byteLength(markdown)
    cutCount += cuts.length
  }
  return { transcripts: paths.length, cuts: cutCount, bytes_before: before, bytes_after: after }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const bundle = process.argv[2]
  if (!bundle) {
    process.stderr.write('Usage: condense.mjs <unzipped bundle folder>\n')
    process.exit(1)
  }
  try {
    process.stdout.write(`${JSON.stringify(condenseBundle(bundle))}\n`)
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
