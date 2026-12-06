---
name: practice-review
description: Review your own Claude Code habits from the session transcripts Claude Code keeps on this machine (~/.claude/projects), and write a personal report on what you do well, habits worth changing, the setup of each project you worked in, instructions you keep repeating that belong in CLAUDE.md, and gaps in the data. Use when someone asks to review how they use Claude Code, wants feedback on their prompting or sessions, asks "what could I do better with Claude", "check my Claude Code habits", "practice review", or wants their own usage turned into a growth plan. Runs entirely on the local machine.
---

# Practice review

Reads your own Claude Code sessions over a window (30 days by default) and writes a report addressed to you: what you already do well, habits worth changing, how each project you worked in is set up, instructions you keep typing that belong in CLAUDE.md, and what the data couldn't show. It is written to help you grow, and every claim in it points at a session you can open.

**Privacy.** Everything stays on this machine. The scripts read the session files Claude Code already keeps, write a working copy and the report under `~/claude-practice-review/<from>-to-<to>/`, and send nothing anywhere. Never write the bundle or the report inside a git repository. The bundle folder holds the text of your prompts (obvious secrets such as API keys, tokens, `password=` values and private keys are replaced with `[redacted secret]` as it is built, but anything else you typed is there as you typed it), so it can be deleted once the report is written. Never quote a secret, credential, token or customer data in the report even if a transcript holds one; write "sensitive content present in <path>" instead.

`<skill-dir>` below is the folder this SKILL.md is in.

## Step 1: Gather

Two inputs, with these defaults:
- **Window:** the last 30 days. Another number of days, or a start and end date.
- **Projects:** all projects. Or one project folder (a path, or part of the folder name).

If the request already gives them ("review my last 14 days", "just the shop repo"), or says to use the defaults, don't ask: go straight to Step 2. Otherwise ask once, in one question. Ask nothing else up front; if something in the sessions needs context, ask about it when you get there.

## Step 2: Build the local bundle

```bash
node <skill-dir>/scripts/local-bundle.mjs --days 30
# or: --from 2026-11-01 --to 2026-11-30, and optionally --project <path-or-part-of-name>
node <skill-dir>/scripts/strip-bash.mjs <bundle>
node <skill-dir>/scripts/condense.mjs <bundle>
node <skill-dir>/scripts/index.mjs <bundle>
node <skill-dir>/scripts/repeats.mjs <bundle>
```

`local-bundle.mjs` finds the sessions under `$CLAUDE_CONFIG_DIR/projects`, or `~/.claude/projects` (`%USERPROFILE%\.claude\projects` on Windows), and writes `~/claude-practice-review/<from>-to-<to>/bundle-local-<from>-<to>/`. It prints a JSON line with the bundle path, sessions kept, projects, prompts, sessions skipped by reason and secrets redacted. Pass `--out <dir>` to write somewhere else (never inside a repo). Running it again for the same window replaces that bundle.

It leaves out, and counts in `manifest.skipped_sessions` (with the reasons in `skipped_reasons`):
- **teammate:** agent-team teammate sessions. They open with a message from the lead session, so their prompts were written by Claude.
- **headless** and **no_typed_prompt:** `claude -p` runs, background jobs and sessions opened and closed without a prompt.
- **clear_only:** sessions whose only prompts are `/clear`, `/exit` or `/quit`.

The bundle holds:
- `manifest.json`: the window; one entry per session (`session_id`, `project`, `git_root`, `cwd`, `started_at`, `ended_at`, `prompts`, `shell_commands`, `notifications`, `tool_calls`, `tool_failures`, `main_models`, `models`, `product`, `transcript`); `projects` (sessions per project, where a project is a git repository with its subfolders and worktrees, or a plain folder outside one); `skipped_sessions`; and `metrics`. `metrics_not_available` lists what the session files can't give.
- `transcripts/<project>/<date>-<session-id>.md`: one markdown transcript per session. `references/common-mistakes.md` ("What a transcript shows") explains every heading and line. Every turn has an anchor, so `<transcript>#turn-3` points at Turn 3.
- `full/transcripts/…`: the same transcripts as built, before strip-bash and condense touch them. Open these when a shortened excerpt isn't enough.

The other scripts:
- **strip-bash** folds successful Bash calls into one `- tool Bash — ok ×N (lines removed) — cmd: …` line per section and keeps failed ones. Totals go into `bash-counts.json`.
- **condense** never touches a typed prompt. It shortens Claude's replies to their opening and closing lines with code replaced by `[code block: N lines]`, cuts notifications and compaction summaries to a short opening, replaces subagent working text with a stub, and merges runs of successful calls to one tool. Each cut is marked `_(cut N: shortened from C characters)_`.
- **index** writes `index.md`: one line per turn across every session, with the anchor, time, gap since the previous turn (`COLD` marks an hour or more before a typed prompt), slash command, skills, tool counts, failures and refusals, flags (plan mode, compaction and how it started, subagent, interrupted) and the first words of the prompt.
- **repeats** writes `repeats.md`: sentences typed in two or more sessions, exact and loosely matched rule-like ones ("always…", "never…", "use … instead"), with where each appears.

If the bundle has no sessions, say so, suggest a longer window or another project, and stop.

## Step 3: Start from the numbers

Use `manifest.metrics` as the starting point. A raw count is never a verdict on its own:
- `summary`: `turns_per_session`, `tool_calls_per_turn`, `tool_failure_rate`, `avg_prompt_length`. `prompts` and `turns` count typed prompts only; `shell_commands` and `notifications` are counted apart.
- `tools`: tools with a high `failures / uses` ratio.
- `skills.used`: which skills and slash commands appear at all. Compare against the Claude Code features that matter for this work (subagents, skills, hooks, MCP servers, plan mode, CLAUDE.md, `/clear`, `/compact`, `/rewind`). A feature that never appears is only a candidate until the transcripts back it.
- `stuck`: the heaviest turns you typed (work after a notification, hand-back or shell command is left out). Each has `session_id`, `turn`, `anchor` and `heading`, which find it in the transcript. `effort` counts Claude's requests in the main conversation; a high `subagent_requests` with low `effort` is a planned fan-out of subagents, which is fine.
- `friction`: tools refused, split into `by_you` and `by_settings_or_auto_mode`.

Write down 5 to 10 candidate patterns before reading any transcript, and note candidate strengths too (a low failure rate, skills or subagents in regular use, short sessions with few stuck turns). Steps 4 and 6 check them.

## Step 4: Read the index, then the transcripts that matter

Read `references/common-mistakes.md`, `references/practices.md` and `references/subagents.md` in full first. Then work through `index.md`, the map of the whole window with one line per turn. A month of heavy use can run to tens of thousands of tokens, so read it in parts or search it (for `COLD`, `failed`, `compaction auto`, `subagent`) rather than in one go. Most checks can be shortlisted from it:
- gaps marked `COLD` (mistake 11), `/model` after the first turn (mistake 2), `compaction auto` (mistake 14), turns with many tools and no subagent (mistake 12), runs of short prompts minutes apart (mistake 9), a turn followed by several short corrections (mistake 3);
- `/clear`, `plan`, `subagent`, skills and review commands for the practices;
- `repeats.md` for repeated instructions. Its "Repeated phrases" table catches the same instruction worded differently; open a few of the places before treating a phrase as one instruction.

Then open the transcripts the candidates point at, and read the turns around each one in the condensed transcript (open `full/` when you need the whole reply). Read a session in full when the question is about the whole session (a kitchen-sink session, a big build without a plan). Don't read every transcript: a month of condensed transcripts is far more than fits in one context.

When more than about 15 sessions need reading, split them into batches of 5 to 10 sessions and hand each batch to a subagent with: the two reference files, the candidate list, the bundle path, and the instruction to return for each candidate the sessions and anchors that show it, one example described in words, and any strength it saw. Read the citations it returns before you rely on them.

`## Turn <n>` is a prompt the person typed. `## Background notification` is a message Claude Code injected (a task finishing, a subagent hand-back, a message from another session); the person did not write it. `## Shell command` is a `!` command they ran themselves. `### Subagent reply (<type>)` and `### Compaction summary` are not Claude's answers to the person.

Look for:
- **Stuck turns:** what was asked, what Claude tried, where it looped. Is the cause missing context, an unclear request, a failing tool, or a capability the person didn't know about?
- **Repeated instructions:** start from `repeats.md` and keep the ones that tell Claude how to work ("always run the tests", "use pnpm", "don't touch the migrations"). These belong in CLAUDE.md; list them word for word with their sessions.
- **Unused capabilities:** moments where a feature would have removed the problem (a workflow typed out again that a skill could hold).
- **Subagents:** turns where a subagent would have helped, and subagents used where they made things worse. Apply `references/subagents.md` strictly: suggest one only when a turn matches one of its four benefits and none of its "makes things worse" cases.
- **Recovery habits:** what happens when Claude is wrong: rephrasing, interrupting, rewinding, starting over, or giving the missing context.
- **Each common mistake:** apply its "Before you count" filter, then run each check.
- **Each practice:** look for the transcript evidence the practice names.

The evidence bar:
- Keep only findings with clear evidence. Count the sessions for every one, and keep one or two citations plus one example you can describe in words (what was typed, what happened, roughly what it cost).
- One instance is not a pattern unless it was costly (a cold-session re-read for an unrelated task, a turn that went round in circles).
- Never raise a session for its length alone. Long sessions have many good reasons; report one only as a kitchen-sink session or a cold-session return where the transcript shows the old history clearly wasn't needed.
- "The biggest model for everything" uses `main_models` and counts only when it happens in both the earlier and the later half of the window. One-off Opus sessions for routine tasks are not reported anywhere, not even under Data gaps.

Drop any candidate the transcripts don't support.

## Step 5: Check the setup of each project

Use `manifest.projects`: one row per project, where sessions in a repository's subfolders and worktrees count as that repository (`git_root`), and a folder outside any repository is its own project. Check each project's folder read-only. Never change anything here. If `folder_exists` is false, skip it and list it under Data gaps. If there are more than about ten projects, check the ones with the most sessions and say which you skipped.

For each project, at its `git_root` (or the folder itself), check:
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

**Length:** aim for about 5 printed pages. Lead with what matters most and keep each block short; three well-evidenced habits are worth more than ten thin ones. A habit appears once in the report: a common mistake and a theme about the same behaviour are one block.

```
# Your Claude Code practice review

Window: <from> to <to> · <n> sessions · <n> projects · <n> prompts
Left out: <n> agent-team teammate sessions · <n> /clear-only sessions · <n> sessions with no prompt you typed (headless + no_typed_prompt in the manifest)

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
One or two sentences: these are habits that waste usage or make answers worse, most costly first. Where one matches a check in references/common-mistakes.md, use that check's name as the title.

| Habit | Sessions |
|---|---|
| <title> | <count> |

### <n>. <Title>
- **What we see:** what happens, in plain words, with one concrete example described in words ("in one session you came back after three hours with 'continue'; the next message re-read the whole conversation").
- **How often:** <k of n sessions>.
- **Evidence:** citations.
- **Why it matters:** what it costs in usage, time or answer quality, and the mechanism behind it, in a sentence or two.
- **The better habit:** what to do instead, with the exact command or an example prompt to copy. Say when it doesn't apply.
- **How to tell it's working:** what should change next time you run this review.

## Where subagents could help
Only when Step 4 found turns that fit `references/subagents.md`; otherwise leave out this heading. Two or three suggestions, each:
- **Where:** citation, and what the turn was doing.
- **Why a subagent fits:** which of the four benefits applies, in a sentence.
- **Prompt to copy:** the exact words to type next time.
- **When not to:** one line from the "makes things worse" list that applies to this kind of work.
If the person often used subagents where they don't fit, add one short block saying where, with citations, and what to do instead.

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
Sessions left out and why, project folders that no longer exist, projects not checked, checks that couldn't run (for example an unconfirmed /effort level), and anything else that limits these conclusions.
```

Write for a reader with no other context: they get only this report. Address them as "you", constructively. Explain each Claude Code term (prompt cache, compaction, subagent, plan mode, effort, skill, hook, deny rule, `/clear`, `/rewind`) in a few words the first time it appears, and say what a fix achieves as well as what to type. Don't suggest training sessions, timings or schedules.

**Citations.** The report sits next to the bundle folder, so link a turn as `bundle-local-<from>-<to>/transcripts/<project>/<file>.md#turn-<n>` (or with the anchor from the index, such as `#notification-2`). The manifest and index give transcript paths relative to the bundle, so put the bundle folder name in front. The anchor line in each transcript makes that link open at the turn, and the text still says which turn to look for when a viewer ignores anchors. Project names come from the bundle's `project` field.

Two habits get fixed extra content:

- **Coming back to a cold session:** whenever it shows up at all (as the check defines it), first check whether the person's statusline already shows the cache timer: read the `statusLine` entry in `~/.claude/settings.json` (and `$CLAUDE_CONFIG_DIR/settings.json`), and the script its `command` runs, and look for `prompt_cache`. If it is there, say in one line that their statusline already shows when the cache goes cold, and leave the section out. If not, end "The better habit" with the section in `references/cache-timer-statusline.md`, pasted word for word (demote its heading to `####`). The same scripts are in `<skill-dir>/assets/statusline/`, and `assets/statusline/setup-prompt.md` is a prompt the reader can paste into Claude Code to set it up. Put one sentence before it tying it to their sessions ("in 3 sessions you came back after more than an hour; the longest gap was …"). If most sessions are from the desktop app, say the statusline won't show there and lead with the rule of thumb: more than an hour away means start fresh.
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

## Step 8: Optional PDF, then tidy up

Offer a PDF. If wanted:

```bash
node <skill-dir>/scripts/pdf.mjs render <output-folder>/practice-review-<from>-to-<to>.md --css <skill-dir>/assets/report.css
```

It uses pandoc with whichever PDF engine it finds (weasyprint, wkhtmltopdf, prince, typst or a LaTeX engine), or pandoc plus Chrome, Chromium or Edge. `node <skill-dir>/scripts/pdf.mjs check` shows which route it will take; set `SKILL_PDF_ENGINE=pandoc:<engine>|chrome:<path>|none` to force one. If no converter is available, say what is missing and leave the markdown as the deliverable.

Finish by telling the person where the report is and the three things most worth trying first. Then offer to delete the bundle folder (`<output-folder>/bundle-local-<from>-<to>/`), since it holds the text of their prompts. Say that the report's turn links point into it and stop working once it is gone. Delete it only if they say yes, and keep the report either way.
