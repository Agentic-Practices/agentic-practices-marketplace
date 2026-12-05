# Good Claude Code practices to look for

Habits that make Claude's work better or cheaper, and what each one looks like in your transcripts or in your project setup. The report names the ones you already have as strengths, and offers the missing ones as habits worth adding. Hold each to the same evidence bar as the mistakes: a citation, a count of sessions, and more than one session before calling it a habit.

Each entry says what the practice is, why it helps, the evidence to look for, and where that evidence shows: in the transcripts, in the project setup (Step 5 of SKILL.md), or both.

Main source: https://code.claude.com/docs/en/best-practices. Other sources are named per entry.

## 1. One task per session

- **What it is:** each unrelated task starts in a fresh session, with `/clear` (or a new session) between them.
- **Why it helps:** Claude re-reads the whole conversation on every message. A focused conversation gives better answers and stops the next task paying for the previous one's history.
- **Evidence:** `_command: clear_` between tasks; sessions that each stay on one topic; `/clear <name>` or `/rename` used to name a session before leaving it.
- **Where it shows:** transcripts.

## 2. Plan before a big build

- **What it is:** for a feature, migration or new tool, agree the plan before the edits start: plan mode, a written spec, or Claude interviewing you first ("interview me until you could write the spec").
- **Why it helps:** gaps in a one-paragraph request get filled with guesses, and a wrong guess on the thing that mattered is found hours later. A plan surfaces those guesses while they are cheap to fix.
- **Evidence:** `plan mode` lines, `EnterPlanMode` / `ExitPlanMode`, `AskUserQuestion`, or a prompt asking for a plan or spec, in the turns before the first `Edit` or `Write` of a big change. A spec file (`SPEC.md`, `PLAN.md`, `docs/…`) written and then built from in a fresh session.
- **Where it shows:** transcripts. A committed spec or plan folder in the repo supports it.
- **Source:** https://code.claude.com/docs/en/common-workflows (plan mode)

## 3. Give Claude a check it can run, and ask for the evidence

- **What it is:** Claude has something that comes back pass or fail (tests, a build, a linter, a script that diffs output against a fixture, a screenshot next to the mockup), and you ask to see the command it ran and its output.
- **Why it helps:** without a check, "done" means Claude thinks it is done. With one, Claude can find and fix its own mistakes before you read the result.
- **Evidence:** Bash `cmd:` tails naming test or lint runners (`npm test`, `pytest`, `go test`, `cargo test`, `eslint`, `ruff`, `tsc`) after edits; screenshot tools after UI changes; prompts asking "show me the test output" or "run it and paste the result". In the setup: a test command in CLAUDE.md under something like "how to confirm work in this repo".
- **Where it shows:** both.

## 4. Prove a test can fail

- **What it is:** a new test is seen failing before the fix makes it pass (red before green), so you know it tests the thing it claims to.
- **Why it helps:** a test written after the code often passes no matter what. Watching it fail first shows it would catch the bug coming back.
- **Evidence:** a prompt asking for a failing test first ("write a failing test that reproduces it, then fix it"); in the Activity, a test run that fails (`tool Bash — FAILED — cmd: npm test`) after a test file is written and before the source file is edited, then a passing run. A TDD skill in use (`skill tdd` or similar).
- **Where it shows:** transcripts.

## 5. Team rules in the shared CLAUDE.md, each with its reason

- **What it is:** the project's `CLAUDE.md` is committed, short, and holds what Claude can't work out from the code: how to confirm work, places where the code misleads, decisions that aren't written down elsewhere, anything you've had to correct twice. Each rule says why. Personal preferences go in `CLAUDE.local.md`, which is git-ignored.
- **Why it helps:** everyone on the project, and every session, starts with the same knowledge. A rule with its reason lets Claude handle the edge cases instead of applying it blindly. Anthropic's memory guide suggests keeping a CLAUDE.md under about 200 lines, because a rule lost in a long file gets missed.
- **Evidence:** in the setup: `CLAUDE.md` present and tracked by git, under about 200 lines, rules with a "because" clause. In the transcripts: edits to `CLAUDE.md` (`file: CLAUDE.md`) after a correction, and the same instruction no longer typed in later sessions.
- **Where it shows:** both.
- **Source:** https://code.claude.com/docs/en/memory

## 6. Must-never rules enforced by a hook, a deny rule or CI

- **What it is:** a rule that can't bend (never read `.env`, never push to `main`, always type-check before finishing) is a hook, a permission deny rule or a CI check, as well as or instead of a CLAUDE.md line.
- **Why it helps:** Claude may decide a CLAUDE.md guideline doesn't apply in a given case. A deny rule holds in every permission mode, and a hook or CI check runs every time.
- **Evidence:** in the setup: `permissions.deny` entries and `hooks` in `.claude/settings.json`, CI workflows (`.github/workflows/`, `.gitlab-ci.yml`) that run tests or linters. In the transcripts: `permission REJECTED … (denied_by_settings)` lines showing a rule doing its job; a must-never rule typed in prompts but with no matching deny rule or hook is a gap.
- **Where it shows:** both, mostly setup.
- **Source:** https://code.claude.com/docs/en/hooks, https://code.claude.com/docs/en/permissions

## 7. One worktree per parallel session

- **What it is:** when two or more Claude sessions work on the same repo at once, each has its own git worktree (`claude -w <name>`, or `git worktree add`).
- **Why it helps:** two sessions editing one checkout overwrite each other's files and mix their changes into one diff. A worktree gives each its own copy and branch.
- **Evidence:** sessions in the same project that overlap in time and have different `cwd` paths under a worktrees folder, or `git worktree` in a `cmd:` tail. Overlapping sessions in one `cwd` that both edit files are the missing habit.
- **Where it shows:** transcripts (the session list and `cwd`).
- **Source:** https://code.claude.com/docs/en/common-workflows

## 8. Skills for repeated tasks

- **What it is:** a task you do often (a release, a review, a report) becomes a skill: do it once by hand with a good prompt, review the result, then save the prompt as `.claude/skills/<name>/SKILL.md`. Routine chores in a skill can pin a smaller model with `model: sonnet` and `context: fork`, so they run in their own subagent and don't re-read the long main conversation.
- **Why it helps:** a skill starts from your standards every time instead of from a fresh one-line prompt, and its body only loads when used. A chore pinned to a smaller model costs less and keeps the main session's cache.
- **Evidence:** `skill <name>` lines and `_command:` lines naming your own skills; the same long prompt typed in several sessions is the missing habit. In the setup: skills committed under the repo's `.claude/skills/`, and personal skills in `~/.claude/skills/`; `model:` and `context: fork` in the frontmatter of chore skills.
- **Where it shows:** both.
- **Source:** https://code.claude.com/docs/en/skills

## 9. A model that fits the task

- **What it is:** the model chosen at the start of a task matches the task: the largest model for open-ended design, long multi-file reasoning and hard debugging; a smaller one for routine, well-specified work, ideally in its own session or a skill with `model:` set.
- **Why it helps:** the largest models cost the most per token and tend to do more than asked. Picking at the start, and not switching mid-session, keeps the prompt cache.
- **Evidence:** `main_models:` in the front matter across sessions (`models:` also lists the models subagents ran on); `_command: model_` used at the start of a session (good) and not part-way through (see common mistake 2); subagents with a `model` set for simple tasks.
- **Where it shows:** transcripts.
- **Source:** https://code.claude.com/docs/en/model-config

## 10. A fresh-context review before merging

- **What it is:** before merging, the change is reviewed by something that never saw the conversation: `/code-review`, a reviewer subagent, or a second session.
- **Why it helps:** the session that wrote the code shares its own blind spots. A reviewer that hasn't seen the reasoning reads the diff as it is.
- **Evidence:** `_command: code-review` (or `review`, `security-review`), `### Subagent reply` from a reviewer-type agent, or a prompt asking for an independent review, before a `git push` or PR (`gh pr`) in the `cmd:` tails.
- **Where it shows:** transcripts. A committed reviewer agent under `.claude/agents/` supports it.
- **Source:** https://code.claude.com/docs/en/best-practices

## 11. Secrets kept out of prompts

- **What it is:** passwords, keys and tokens never go into a prompt, and Claude is stopped from reading them: a deny rule such as `"deny": ["Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]` in `.claude/settings.json`.
- **Why it helps:** anything Claude reads goes into the conversation and is sent to the model. A deny rule stops the read in every permission mode, including when Claude runs `cat .env` through Bash.
- **Evidence:** in the setup: a project with a `.env` file and a deny rule covering it (good), or a `.env` file with no deny rule (gap). In the transcripts: a prompt or file read that contains a key or password is a finding; report only "sensitive content present in <path>", never the value.
- **Where it shows:** both.
- **Source:** https://code.claude.com/docs/en/permissions

## 12. Hand-off notes between sessions

- **What it is:** when you stop part-way, you leave a short note of where things stand (a progress file, a spec with the open items, or asking Claude to write one), and the next session starts from it instead of a cold "continue" in an old conversation.
- **Why it helps:** a fresh session reading a one-page note costs far less than re-reading hours of history after the cache expired, and the note says what matters instead of everything that happened.
- **Evidence:** prompts like "write a handover note to PROGRESS.md" before a break, and a later session opening with "read PROGRESS.md and carry on"; `file:` lines naming a notes or progress file. Named sessions resumed on purpose (`claude --resume <name>`) also count. A long gap followed by "continue" in a long session is the missing habit (see common mistake 11).
- **Where it shows:** transcripts.

## 13. Read-only discovery that ends with "stop for my review"

- **What it is:** before changing anything unfamiliar, you ask Claude to look first, explain what it found and stop, so you decide what happens next. Broad searches go to a subagent (the built-in Explore agent) so the main session stays clean.
- **Why it helps:** you catch a wrong understanding before it turns into edits, and the reading doesn't fill the main conversation.
- **Evidence:** prompts such as "don't change anything yet", "explain and stop", "report back before editing", followed by a turn with only `Read`, `Grep`, `Glob` or an `Explore` subagent and no `Edit` or `Write`; the next typed prompt then decides.
- **Where it shows:** transcripts.
- **Source:** https://code.claude.com/docs/en/sub-agents

## 14. Bounded loops

- **What it is:** any loop or unattended run has a stop condition: a clear "done when…", `--max-turns`, `--max-budget-usd`, a maximum number of iterations, or a `/loop` that ends.
- **Why it helps:** a loop without a limit keeps spending until something breaks, and a long-running loop in a long conversation re-reads that conversation on every pass.
- **Evidence:** prompts starting a loop or a background agent that name a stop condition ("stop after 5 tries", "until the tests pass, at most 10 rounds"); `claude -p … --max-turns` in `cmd:` tails or scripts; `ScheduleWakeup`, `/loop` or Ralph-style loops with a limit. An open-ended "keep going" loop is the missing habit.
- **Where it shows:** transcripts, and scripts in the repo that call `claude -p`.
- **Source:** https://code.claude.com/docs/en/headless
