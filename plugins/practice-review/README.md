# practice-review

A personal review of how you use Claude Code, built from the session transcripts Claude Code
already keeps on your machine. It writes a report addressed to you: what you already do well,
habits worth changing, how each project you worked in is set up, instructions you keep typing
that belong in CLAUDE.md, and what the data couldn't show. Every point cites a session you can
open. It is meant to help you grow, and it gives no score.

## Install

```
/plugin marketplace add agentic-practices/agentic-practices-marketplace
/plugin install practice-review@agentic-practices-marketplace
```

## Use

Ask Claude Code something like "review my Claude Code habits" or "run a practice review".
It asks for a window (the last 30 days unless you pick another) and whether to look at all
projects or one, then:

1. Builds a local bundle from `~/.claude/projects/*/*.jsonl` (or `$CLAUDE_CONFIG_DIR/projects`,
   `%USERPROFILE%\.claude\projects` on Windows), one markdown transcript per session.
   Agent-team teammate sessions, headless runs and sessions with only `/clear` in them are
   left out and counted, and obvious secrets in what you typed are redacted.
2. Shrinks the transcripts to what matters for the review, and writes a one-line-per-turn
   index and a list of sentences you typed in more than one session.
3. Reads the index, then the sessions it points at, against a list of common Claude Code
   mistakes and a list of good practices.
4. Checks the setup of each project folder you worked in, read-only: CLAUDE.md, CLAUDE.local.md,
   deny rules (including for `.env`), hooks, committed skills and CI.
5. Writes `practice-review-<from>-to-<to>.md`, and a PDF if you want one.

You can also run the bundle step on its own:

```
node skills/practice-review/scripts/local-bundle.mjs --days 30
node skills/practice-review/scripts/local-bundle.mjs --from 2026-11-01 --to 2026-11-30 --project my-repo
```

Needs Node.js 18 or later. The PDF step needs pandoc with a PDF engine, or pandoc and Chrome.

## Privacy

Everything stays on your machine. The scripts only read the session files Claude Code already
wrote, and nothing is uploaded. The bundle and the report go under
`~/claude-practice-review/<from>-to-<to>/`, never inside a repository, because the transcripts
hold your prompts. Obvious secrets (API keys, tokens, `password=` values, private keys) are
replaced with `[redacted secret]` as the bundle is built, and the report never quotes secrets or
credentials it finds; it names the file instead. Everything else you typed is in the bundle as
you typed it, so delete the bundle folder when the report is written; the skill offers to.

The review itself runs in your Claude Code session, so the transcripts it reads are sent to
the model like any other file Claude reads in that session.

## What's inside

- `skills/practice-review/SKILL.md`: the review, step by step.
- `skills/practice-review/references/common-mistakes.md`: the mistake checks and the evidence for each.
- `skills/practice-review/references/practices.md`: the good practices to look for.
- `skills/practice-review/references/subagents.md`: where a subagent helps, and where it makes things worse.
- `skills/practice-review/references/cache-timer-statusline.md` and `assets/statusline/`: a
  prompt-cache timer for your statusline, offered when the review finds cold-session returns.
- `skills/practice-review/scripts/local-bundle.mjs`: turns the session files into a bundle.
- `skills/practice-review/scripts/index.mjs`: one line per turn across the bundle.
- `skills/practice-review/scripts/repeats.mjs`: sentences typed in two or more sessions.
- `skills/practice-review/scripts/strip-bash.mjs`, `condense.mjs`, `pdf.mjs`: shrink the
  transcripts and render the PDF.

For a deeper CLAUDE.md audit, install `audit-claude-md` from the same marketplace.

## Source

`strip-bash.mjs`, `condense.mjs`, `pdf.mjs` (with their tests), `assets/report.css`,
`assets/statusline/` and `references/cache-timer-statusline.md` are copied unchanged from the
Agentic Practices `training-insights` skill at commit `31974e3`, so they can be resynced from
there. `references/common-mistakes.md` started from the same commit and was reworded for local
transcripts; the checks are the same. `local-bundle.mjs` writes transcripts in the same
markdown shape as the Agentic Practices dashboard export (bundle version 2), so the copied
scripts read them unchanged.
