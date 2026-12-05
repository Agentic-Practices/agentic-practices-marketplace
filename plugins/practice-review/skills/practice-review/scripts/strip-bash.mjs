#!/usr/bin/env node
// Count the Bash tool calls in an export bundle's transcripts, then delete the
// successful ones before an LLM reads the bundle.
//
// A busy session runs hundreds of Bash calls, and each one is a
// "- tool Bash — ok — 35ms" line that tells the reader nothing on its own.
// Failed calls stay: they mark where someone got stuck. Each Activity section
// that lost lines gets one "- tool Bash — ok ×N (lines removed)" line instead,
// so per-turn tool counts still work. When the removed lines named what they
// ran (`— cmd: npm test`, program names only), the count line keeps those
// names: "- tool Bash — ok ×N (lines removed) — cmd: git status, npm test".
// That is how a reader still sees that tests were run or a branch pushed.
// Totals go into each transcript's front matter and into bash-counts.json at
// the bundle root.
//
// Runs in place on an unzipped bundle; the original zip is the full copy.
// Running it twice is safe: a stripped transcript is skipped.
//
// The API imports stripBash() to apply the same transform to bundles it builds
// in memory, so keep that function free of file system access.

import { readFileSync, writeFileSync, readdirSync, statSync, realpathSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASH_LINE = /^- tool Bash — (ok|FAILED)\b/
const CMD = / — cmd: (.+)$/
const MAX_CMDS = 12
const MARKER = 'bash_ok_lines_removed: true'

function frontMatterValue(text, key) {
  const m = text.match(new RegExp(`^${key}: (.*)$`, 'm'))
  return m ? m[1].trim() : null
}

export function stripTranscript(text) {
  const fmEnd = text.startsWith('---\n') ? text.indexOf('\n---\n', 4) : -1
  const head = fmEnd === -1 ? '' : text.slice(0, fmEnd + 1)
  if (head.includes(MARKER)) {
    return {
      text,
      skipped: true,
      bash_calls: Number(frontMatterValue(head, 'bash_calls')),
      bash_failures: Number(frontMatterValue(head, 'bash_failures')),
      ok_lines_removed: 0,
    }
  }

  const body = fmEnd === -1 ? text : text.slice(fmEnd + 1)
  const kept = []
  let fence = null // the fence string while inside a prompt/reply block
  let calls = 0
  let failures = 0
  let okInSection = 0
  let cmdsInSection = []
  let summaryAt = -1 // where this Activity section's count line goes

  const closeSection = () => {
    if (okInSection > 0) {
      let line = `- tool Bash — ok ×${okInSection} (lines removed)`
      if (cmdsInSection.length) {
        const shown = cmdsInSection.slice(0, MAX_CMDS)
        const more = cmdsInSection.length - shown.length
        line += ` — cmd: ${shown.join(', ')}${more > 0 ? `, +${more} more` : ''}`
      }
      kept.splice(summaryAt, 0, line)
    }
    okInSection = 0
    cmdsInSection = []
    summaryAt = -1
  }

  for (const line of body.split('\n')) {
    const f = line.match(/^(`{3,})/)
    if (f && (fence === null || f[1] === fence)) {
      fence = fence === null ? f[1] : null
      kept.push(line)
      continue
    }
    if (fence === null && /^#{2,3} /.test(line)) closeSection()
    const m = fence === null && line.match(BASH_LINE)
    if (m) {
      calls++
      if (summaryAt === -1) summaryAt = kept.length
      if (m[1] === 'FAILED') {
        failures++
        kept.push(line)
      } else {
        okInSection++
        for (const c of (line.match(CMD)?.[1] ?? '').split(', ')) {
          if (c && c !== '…' && !cmdsInSection.includes(c)) cmdsInSection.push(c)
        }
      }
      continue
    }
    kept.push(line)
  }
  closeSection()

  const counts = `bash_calls: ${calls}\nbash_failures: ${failures}\n${MARKER}\n`
  const newHead = head ? head + counts : `---\n${counts}---\n`
  return {
    text: newHead + kept.join('\n'),
    skipped: false,
    bash_calls: calls,
    bash_failures: failures,
    ok_lines_removed: calls - failures,
  }
}

// The per-transcript transform without the bookkeeping fields.
export function stripBash(markdown) {
  const r = stripTranscript(markdown)
  return { markdown: r.text, bash_calls: r.bash_calls, bash_failures: r.bash_failures }
}

export function transcriptPaths(bundle) {
  const manifest = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'))
  const listed = (manifest.sessions ?? []).map(s => s.transcript).filter(Boolean)
  if (listed.length) return [...new Set(listed)]
  const found = []
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (name.endsWith('.md')) found.push(relative(bundle, p).split(sep).join('/'))
    }
  }
  walk(join(bundle, 'transcripts'))
  return found
}

export function stripBundle(bundle) {
  const byMember = {}
  const byTranscript = {}
  let calls = 0
  let failures = 0
  let removed = 0
  let before = 0
  let after = 0

  for (const path of transcriptPaths(bundle)) {
    const file = join(bundle, path)
    const text = readFileSync(file, 'utf8')
    const r = stripTranscript(text)
    if (!r.skipped) writeFileSync(file, r.text)
    before += Buffer.byteLength(text)
    after += Buffer.byteLength(r.text)

    // transcripts/<email or person-X>/<file>.md, so anonymised bundles key by label
    const member = path.split('/')[1] ?? 'unknown'
    byMember[member] ??= { bash_calls: 0, bash_failures: 0 }
    byMember[member].bash_calls += r.bash_calls
    byMember[member].bash_failures += r.bash_failures
    byTranscript[path] = { bash_calls: r.bash_calls, bash_failures: r.bash_failures }
    calls += r.bash_calls
    failures += r.bash_failures
    removed += r.ok_lines_removed
  }

  const counts = { bash_calls: calls, bash_failures: failures, by_member: byMember, by_transcript: byTranscript }
  writeFileSync(join(bundle, 'bash-counts.json'), `${JSON.stringify(counts, null, 2)}\n`)
  return { bash_calls: calls, bash_failures: failures, ok_lines_removed: removed, bytes_before: before, bytes_after: after }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const bundle = process.argv[2]
  if (!bundle) {
    process.stderr.write('Usage: strip-bash.mjs <unzipped bundle folder>\n')
    process.exit(1)
  }
  try {
    process.stdout.write(`${JSON.stringify(stripBundle(bundle))}\n`)
  } catch (err) {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  }
}
