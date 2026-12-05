---
name: practice-review
description: Review your own Claude Code habits from the session transcripts Claude Code keeps on this machine (~/.claude/projects), and write a personal report on what you do well, habits worth changing, the setup of each project you worked in, instructions you keep repeating that belong in CLAUDE.md, and gaps in the data. Use when someone asks to review how they use Claude Code, wants feedback on their prompting or sessions, asks "what could I do better with Claude", "check my Claude Code habits", "practice review", or wants their own usage turned into a growth plan. Runs entirely on the local machine.
---

# Practice review

Reads your own Claude Code sessions over a window (30 days by default) and writes a report addressed to you: what you already do well, habits worth changing, how each project you worked in is set up, instructions you keep typing that belong in CLAUDE.md, and what the data couldn't show. It is written to help you grow, and every claim in it points at a session you can open.

**Privacy.** Everything stays on this machine. The scripts read the session files Claude Code already keeps, write a working copy and the report under `~/claude-practice-review/<from>-to-<to>/`, and send nothing anywhere. Never write the bundle or the report inside a git repository, because the transcripts hold your prompts. Never quote a secret, credential, token or customer data in the report even if a transcript holds one; write "sensitive content present in <path>" instead.

`<skill-dir>` below is the folder this SKILL.md is in.

## Step 1: Gather

Ask the person once, in one question, with these defaults:
- **Window:** the last 30 days. They can pick another number of days, or a start and end date.
- **Projects:** all projects. They can name one project folder (a path, or part of the folder name) to review only that one.

If they just want to go, use the defaults. Also ask once whether there is anything you should know (for example "I switched teams halfway through", "most of my work is in the desktop app"); accept "none".

## Step 2: Build the local bundle

```bash
node <skill-dir>/scripts/local-bundle.mjs --days 30
# or: --from 2026-11-01 --to 2026-11-30, and optionally --project <path-or-part-of-name>
node <skill-dir>/scripts/strip-bash.mjs <bundle>
node <skill-dir>/scripts/condense.mjs <bundle>
```

`local-bundle.mjs` finds the sessions under `$CLAUDE_CONFIG_DIR/projects`, or `~/.claude/projects` (`%USERPROFILE%\.claude\projects` on Windows), and writes `~/claude-practice-review/<from>-to-<to>/bundle-local-<from>-<to>/`. It prints a JSON line with the bundle path, the session and project counts, and how many sessions it skipped. Pass `--out <dir>` to write somewhere else (never inside a repo). Running it again for the same window replaces that bundle.

The bundle holds:
- `manifest.json`: the window, one entry per session (`session_id`, `project`, `cwd`, `started_at`, `ended_at`, `prompts`, `tool_calls`, `tool_failures`, `models`, `effort`, `tokens_in`, `tokens_out`, `product`, `transcript`), `skipped_sessions`, and `metrics`. `metrics_not_available` lists what the session files can't give.
- `transcripts/<project>/<date>-<session-id>.md`: one markdown transcript per session. `references/common-mistakes.md` ("What a transcript shows") explains every heading and line.

Then strip and condense, so the reading goes on how you work. Both edit the bundle in place and are safe to run twice:
- **strip-bash** folds successful Bash calls into one `- tool Bash — ok ×N (lines removed) — cmd: …` line per section and keeps failed ones. Totals go into `bash-counts.json`.
- **condense** never touches a typed prompt. It shortens Claude's replies to their opening and closing lines with code replaced by `[code block: N lines]`, cuts notifications and compaction summaries to a short opening, replaces subagent working text with a stub, and merges runs of successful calls to one tool. Each cut is marked `_(cut N: shortened from C characters)_`, and the untouched transcript is under `<bundle>/full/`; open it when an excerpt isn't enough.

If the bundle has no sessions, say so, suggest a longer window or another project, and stop.

## Step 3: Start from the numbers

Use `manifest.metrics` as the starting point. A raw count is never a verdict on its own:
- `summary`: `turns_per_session`, `tool_calls_per_turn`, `tool_failure_rate`, `avg_prompt_length`. `prompts` and `turns` count typed prompts only.
- `tools`: tools with a high `failures / uses` ratio.
- `skills.used`: which skills and slash commands appear at all. Compare against the Claude Code features that matter for this work (subagents, skills, hooks, MCP servers, plan mode, CLAUDE.md, `/clear`, `/compact`, `/rewind`). A feature that never appears is only a candidate until the transcripts back it.
- `stuck`: the heaviest turns, each with `session_id` and `turn`. `effort` counts Claude's requests in the main conversation; a high `subagent_requests` with low `effort` is a planned fan-out of subagents, which is fine.
- `friction`: tools refused, split into `by_you` and `by_settings_or_auto_mode`.
- `skipped_sessions`: background and headless sessions left out.

Write down 5 to 10 candidate patterns before reading any transcript, and note candidate strengths too (a low failure rate, skills or subagents in regular use, short sessions with few stuck turns). Steps 4 and 6 check them.

## Step 4: Read transcripts against the references

Read `references/common-mistakes.md` and `references/practices.md` in full first. For each candidate, open the transcripts that show it (`sessions[].transcript`; stuck turns by `session_id` and `turn`). **Read long transcripts in full**; never summarise a transcript in chunks and then discard the chunks.

`## Turn <n>` is a prompt the person typed. `## Background notification` is a message Claude Code injected; the person did not write it. `### Subagent reply (<type>)` and `### Compaction summary` are not Claude's answers to the person.

Look for:
- **Stuck turns:** what was asked, what Claude tried, where it looped. Is the cause missing context, an unclear request, a failing tool, or a capability the person didn't know about?
- **Repeated instructions:** the same instruction typed in two or more sessions ("always run the tests", "use pnpm", "don't touch the migrations"). These belong in CLAUDE.md; list them word for word with their sessions.
- **Unused capabilities:** moments where a feature would have removed the problem (a long manual search where a subagent fits; a workflow typed out again that a skill could hold).
- **Recovery habits:** what happens when Claude is wrong: rephrasing, interrupting, rewinding, starting over, or giving the missing context.
- **Each common mistake:** apply its "Before you count" filter, then run each check.
- **Each practice:** look for the transcript evidence the practice names.

The evidence bar:
- Keep only findings with clear evidence. Count the sessions for every one, and keep one or two citations plus one example you can describe in words (what was typed, what happened, roughly what it cost).
- One instance is not a pattern unless it was costly (a cold-session re-read for an unrelated task, a turn that went round in circles).
- Never raise a session for its length alone. Long sessions have many good reasons; report one only as a kitchen-sink session or a cold-session return where the transcript shows the old history clearly wasn't needed.
- "The biggest model for everything" counts only when it happens in both the earlier and the later half of the window. One-off Opus sessions for routine tasks are not reported anywhere, not even under Data gaps.

Drop any candidate the transcripts don't support.

## Step 5: Check the setup of each project

For each distinct `cwd` in `manifest.sessions` (group by `project`), look at the folder read-only. Never change anything here. If a folder no longer exists, skip it and list it under Data gaps. If there are more than about ten projects, check the ones with the most sessions and say which you skipped.

For each project, find the git root (`git -C <cwd> rev-parse --show-toplevel`; if it isn't a repo, use the folder itself) and check:
- **CLAUDE.md:** present at the root (or `.claude/CLAUDE.md`)? Tracked by git (`git ls-files`)? Its length in lines (Anthropic's memory guide suggests staying under about 200). Do its rules say why ("use pnpm, because the lockfile is pnpm's")? Does it say how to confirm work (a test or build command)? Any shouting ("MUST", "CRITICAL") or stale content?
- **CLAUDE.local.md:** present, and git-ignored? This is where personal preferences belong.
- **`.claude/settings.json`:** `permissions.deny` rules, and whether they cover reading `.env` and other secrets files when the project has them (`Read(./.env)`, `Read(./.env.*)`, `Read(./secrets/**)`). Hooks configured, and what they enforce. Note `.claude/settings.local.json` too, without quoting any values from it.
- **Skills and agents:** skills committed in the repo (`.claude/skills/*/SKILL.md`) and agents (`.claude/agents/`), against personal-only skills in `~/.claude/skills/` (and `$CLAUDE_CONFIG_DIR/skills`). A personal skill the whole team would use is a candidate to commit. Note any chore skills with `model:` and `context: fork` set.
- **CI:** a workflow that runs tests or linters (`.github/workflows/`, `.gitlab-ci.yml` and the like), for practice 6.

Never print the contents of `.env` files or settings values that look like keys or tokens. Tie findings back to the transcripts where you can ("the instruction to use pnpm was typed in 4 sessions in this project, and its CLAUDE.md doesn't mention pnpm"). For a deeper CLAUDE.md audit, point to the `audit-claude-md` plugin in the Agentic Practices marketplace rather than doing that audit here.

## Step 6: Strengths and improvement over the window

Hold strengths to the same bar as problems: each needs citations to transcripts, metrics or setup files, and a count of sessions. One good moment is not a habit. Generic praise ("you're engaged") doesn't count.

**Strengths.** The practices in `references/practices.md` that the evidence shows, and the opposites of the common mistakes: context given up front, plan mode before big changes, `/clear` between unrelated tasks, rewinding instead of arguing, CLAUDE.md doing work you'd otherwise type again, subagents or skills where they fit, checking Claude's work before accepting it. Say why each habit helps.

**Improvement over the window.** Order `sessions` by `started_at` and compare the earlier part of the window with the later part (halves, or first and last weeks for a longer window). Signals:
- per-session `tool_failures / tool_calls`, and prompts per session;
- stuck turns and common mistakes getting rarer later on;
- a habit that appears partway through and sticks (plan mode starts showing up, first prompts get fuller, a CLAUDE.md line is added and the instruction stops being typed).

Only report an improvement when it is clear: several sessions on both sides, the change visible in the transcripts and not only in one number, and no obvious other cause (different kind of work). If there is no clear improvement, say nothing about it.

## Step 7: Write the report

Write `practice-review-<from>-to-<to>.md` in the output folder (`~/claude-practice-review/<from>-to-<to>/`, next to the bundle), with `<from>` and `<to>` from the bundle folder name.

```
# Your Claude Code practice review

Window: <from> to <to> · <n> sessions · <n> projects · <n> sessions left out (background or headless)

## Summary
Three to five sentences: the biggest opportunities, in priority order.

Then a second paragraph, two to three sentences: what you already do well and, if Step 6 found one, the clearest improvement over the window.

## What you do well
### <Strength title>
- **What we see:** the habit, in plain words.
- **How often:** <k of n sessions>, in <projects>.
- **Why it works:** what it saves or improves, in a sentence or two.
- **Evidence:** citations.

## Habits worth changing
### <n>. <Title>
- **What we see:** 2–3 sentences.
- **How often:** <k of n sessions>.
- **Evidence:** bullets, each citing `transcripts/<project>/<file>.md#Turn <n>` or a metric name.
- **The principle:** why the current habit costs you and what makes the better one work, in a sentence or two.
- **The better habit:** what it looks like in practice, with an example prompt or command to copy. Say when it doesn't apply.
- **How to tell it's working:** what should change next time you run this review.

## Common mistakes
One or two sentences: these are habits that waste usage or make answers worse, and only the ones seen in your sessions are listed.

| Mistake | Sessions |
|---|---|
| <name from references/common-mistakes.md> | <count> |

### <Mistake name>
- **The mistake:** what happens, in plain words.
- **Why it matters:** what it costs in usage, time or answer quality, and the mechanism behind it.
- **What we saw here:** how many sessions, one concrete example described in words, then the citations.
- **The better habit:** what to do instead, step by step, with the exact command or an example prompt to copy.
- **How to tell it's working:** what should change next time.

## Project setup
One block per project checked:
### <project> (<k> sessions)
- **CLAUDE.md:** present or missing, tracked or not, <n> lines, rules with or without reasons, how to confirm work.
- **Personal settings:** CLAUDE.local.md and settings.local.json, git-ignored or not.
- **Guard rails:** deny rules (and whether `.env` is covered), hooks, CI.
- **Skills and agents:** committed in the repo; personal-only skills that belong in the repo.
- **Suggested changes:** the few that matter most, each with its reason, and the transcript evidence behind it where there is some.
Then one line pointing to the `audit-claude-md` plugin for a deeper audit.

## Repeated instructions that belong in CLAUDE.md
| Instruction | Seen in sessions | Project | Suggested CLAUDE.md line |

Each suggested line carries its reason in one clause ("Use pnpm, because the lockfile is pnpm's"). An instruction repeated across several projects belongs in `~/.claude/CLAUDE.md` instead; say so.

## Improvements over the window
Only when Step 6 found a clear one; otherwise leave out this heading.

## Data gaps
Sessions left out and why, project folders that no longer exist, projects not checked, and anything else that limits these conclusions.
```

Write for a reader with no other context: they get only this report. Address them as "you", constructively. Explain each Claude Code term (prompt cache, compaction, subagent, plan mode, effort, skill, hook, deny rule, `/clear`, `/rewind`) in a few words the first time it appears, and say what a fix achieves as well as what to type. Don't suggest training sessions, timings or schedules.

Two mistakes get fixed extra content:

- **Coming back to a cold session:** whenever it shows up at all (as the check defines it), end its "The better habit" with the section in `references/cache-timer-statusline.md`, pasted word for word (demote its heading to `####`). The same scripts are in `<skill-dir>/assets/statusline/`, and `assets/statusline/setup-prompt.md` is a prompt the reader can paste into Claude Code to set it up. Put one sentence before it tying it to their sessions ("in 3 sessions you came back after more than an hour; the longest gap was …"). If most sessions are from the desktop app, say the statusline won't show there and lead with the rule of thumb: more than an hour away means start fresh. The `setup-statusline` plugin in the same marketplace sets up a different statusline (a context-window gauge); mention it only if they ask.
- **The biggest model for everything:** never tell the reader to drop Opus as a default. Only when the mistake met its over-time bar, add `#### When a smaller model is enough: examples from your sessions`, with 4–8 examples, each with what was asked, the citation, the suggested model and why it is enough, in one clause:
  - Sonnet for routine, well-specified work: git, commits, pushes and PRs, write-ups, running tests and reading the results, applying a list of review comments, small edits, summaries.
  - Haiku for trivial lookups, formatting and simple routine commands, run from its own terminal.

  Add 1–2 examples where Opus *was* the right call (ambiguous design, long multi-file reasoning, tricky debugging), so the line is clear. Then "How to keep routine work off Opus", with these two options:
  - **Pin the model in the skill.** For routine skills you run often (name the real ones from the sessions), set the model in the skill's frontmatter and add `context: fork`, so the skill runs in its own subagent from a fresh context on Sonnet while the main session stays on Opus. The model applies when you run the skill as `/name`; when Claude picks the skill itself, the session's model is used. Show this example:

    ```markdown
    ---
    name: commit-and-push
    description: Stage, commit and push the current changes with a clear message.
    model: sonnet
    context: fork
    ---
    ```
  - **Keep a second terminal for routine work.** Leave a terminal open on a smaller model (`claude --model sonnet`, or `claude --model haiku` for trivial lookups) and run routine skills and commands from there. The Opus session never switches, so it keeps its prompt cache.

  Close with one line: switching model part-way through a session (`/model`) throws the prompt cache away, so use one of the two options instead. Use only examples you can cite; if there are fewer than 4, say so.

Citations: cite transcripts by their path in the bundle (`transcripts/<project>/<file>.md#Turn <n>`), which the reader can open. Project names in the report come from the bundle's `project` field.

## Step 8: Optional PDF

Offer a PDF. If wanted:

```bash
node <skill-dir>/scripts/pdf.mjs render <output-folder>/practice-review-<from>-to-<to>.md --css <skill-dir>/assets/report.css
```

It uses pandoc with whichever PDF engine it finds (weasyprint, wkhtmltopdf, prince, typst or a LaTeX engine), or pandoc plus Chrome, Chromium or Edge. `node <skill-dir>/scripts/pdf.mjs check` shows which route it will take; set `SKILL_PDF_ENGINE=pandoc:<engine>|chrome:<path>|none` to force one. If no converter is available, say what is missing and leave the markdown as the deliverable.

Finish by telling the person where the report is, the three things most worth trying first, and that the bundle folder holds their prompts, so they can delete it when they're done (`<output-folder>/bundle-local-<from>-<to>/`).
