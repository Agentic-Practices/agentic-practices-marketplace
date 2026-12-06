# Common Claude Code mistakes

Habits that waste usage or make answers worse, limited to the ones your own transcripts can show. Each entry has the mistake in plain words, why it matters, what to look for in a transcript, and the better habit instead. The first two and the last are written so they can go into the report almost as they are: the reader of the report has no other context.

## What a transcript shows

The transcripts come from `scripts/local-bundle.mjs`, which turns the session files Claude Code keeps under `~/.claude/projects/` into markdown.

- `## Turn n — <time>` headers: one per prompt you typed, with its timestamp (UTC). Gaps between turns come from these. Turns are in time order, also in a resumed session. Each heading has an anchor line above it (`<a id="turn-n"></a>`), so `<transcript>#turn-n` links to it.
- `_command: <name>_` under a prompt: a slash command, written without the slash (`clear`, `compact`, `model`, `effort`). The prompt block above it shows the command with any arguments typed after it. A model or effort level picked from the command's menu is not recorded, so the value is known only when it was typed (`/model sonnet`, `/effort max`).
- `## Shell command`: a `!` command you ran yourself in the prompt box. It is not counted as a prompt.
- `### Activity`: one line per tool call (`tool Read — ok`), so tool counts per turn are countable. Successful Bash calls are the exception: `scripts/strip-bash.mjs` folds them into one `tool Bash — ok ×N (lines removed)` line per section, so read N as N Bash calls. Failed Bash calls keep their own lines. Bash lines end in `— cmd: <programs>` (program names only, such as `npm test` or `git push`), and lines for a file written or edited end in `— file: <path>` (merged runs list them as `— files: …`).
- Other Activity lines: `permission REJECTED for <tool> (user_reject)` when you said no at the permission prompt, `(denied_by_settings)` or `(auto_mode)` when a deny rule or auto mode blocked it; `skill <name>` when Claude ran a skill; `plan mode` when the turn ran in plan mode; `compaction (auto)` or `compaction (manual)`; `interrupted by you` when you pressed Esc; `API ERROR`.
- `### Subagent reply (<type>)`: work handed to a subagent, with the last thing it wrote. The subagent's own tool calls are listed in the Activity of the turn that started it, so tool counts per turn include subagent work.
- `### Compaction summary`: the session was compacted in that turn.
- `## Background notification`: a turn started by a message Claude Code injected (a background task finishing, a subagent hand-back, a message from another session or an agent-team teammate). You didn't type it, and it is not counted as a prompt.
- Front matter `main_models:`: the models that answered in the main conversation, which is what you picked. `models:` adds the models subagents ran on; Haiku often appears there for subagents and background jobs, so it does **not** mean you picked Haiku.
- `secrets_redacted:` in the front matter: how many obvious secrets (keys, tokens, `password=` values) were replaced with `[redacted secret]` as the bundle was built.

### Things a transcript does not record

- **How long each tool call took.** Durations are not in the session files.
- **The effort level.** The session files record an effort value on every reply, but it does not follow the `/effort` setting, so the bundle leaves it out. The level is known only when a prompt shows it.
- **Search commands run through Bash** are visible only through the `cmd:` tail (`grep`, `find`, `rg`).
- **Sessions outside Claude Code on this machine**, such as Cowork or claude.ai chats. Only sessions Claude Code wrote here are in the bundle.

## Before you count

Count sessions only where you actually worked. The bundle already leaves out, and counts in `manifest.skipped_sessions`, agent-team teammate sessions (their prompts come from the lead session, so Claude wrote them), headless runs, sessions with no typed prompt, and sessions whose only prompts are `/clear` or `/exit`. Also leave out, and say how many you left out under Data gaps:
- background jobs from hooks, plugins or mods (many tiny sessions, often on Haiku, with prompts written by a program),
- scripted captures, such as a test harness opening dozens of sessions.

These sessions also pull down the per-session averages in `manifest.metrics`, so note that when quoting them.

## Desktop app sessions

Sessions with `product: claude-desktop` ran in the Claude desktop app rather than the terminal. Most slash commands work there too, but the statusline does not show. For a desktop-heavy window, state the fix as the habit ("start a new session for unrelated work", "compact or start fresh before a break") as well as the command.

## The checks

### 1. Kitchen-sink session
- **The mistake:** One session kept open for everything: a bug fix, then an email, then a question about another repo, all in the same conversation.
- **Why it matters:** Claude re-reads the whole conversation on every message. Unrelated history costs usage on every turn and distracts Claude, so answers get worse as the session grows.
- **Look for:** one session that moves between unrelated tasks (a bug, then an email, then a different repo) with no `_command: clear_` between them.
- **Not a mistake:** a long session on its own. Length, turn count or token count is never evidence. A long session on one problem, a feature carried through a day, or a resumed session all keep history that is worth having. Count it only when the next task clearly didn't need the earlier history.
- **Better habit:** one task per session. Type `/clear` when switching to something unrelated. A useful test: if the next prompt would make sense in a brand-new session, clear first.
- **Source:** https://code.claude.com/docs/en/best-practices

### 2. Switching models mid-session
- **The mistake:** Changing model part-way through a conversation, for example dropping from Opus to Haiku for a quick question.
- **Why it matters:** each model has its own prompt cache, so the whole conversation is re-read at full price. Deep in a session, switching to a cheaper model for one question costs more than staying put. Changing effort mid-session is fine on the current models.
- **Look for:** `_command: model_` in any turn after the first typed turn of a session.
- **Better habit:** pick the model with `/model` before the first prompt of a task and keep it for that task. For a quick question that suits a cheaper model, open a new session for it instead of switching.
- **Source:** https://code.claude.com/docs/en/prompt-caching

### 3. Arguing instead of rewinding
- **The mistake:** Claude gets something wrong, you correct it, it's still wrong, and you correct it again, several rounds deep.
- **Why it matters:** Every failed attempt stays in the conversation and pulls the next answer towards the same mistake, while the growing conversation is re-read on every turn.
- **Look for:** three or more typed prompts in a row correcting the same problem ("still wrong", "no, I said…", "that didn't fix it"), with no `/clear` or `/rewind` between them. Stuck turns from `metrics.stuck` are a good place to start.
- **Better habit:** after two failed corrections, press Esc twice (or type `/rewind`) and go back to before it went wrong. Or `/clear` and write one better prompt with what you learned.
- **Source:** https://code.claude.com/docs/en/best-practices

### 4. Side questions in the main session
- **The mistake:** Asking a quick unrelated question ("what's a webhook?") in the middle of a task, in the same conversation.
- **Why it matters:** The detour stays in the conversation, is re-sent with every later message, and can confuse Claude about the task it was doing.
- **Look for:** short off-task questions in the middle of a task ("what's a webhook?", "what did you say earlier about X?") answered in the main thread.
- **Better habit:** `/btw <question>`. The answer appears in a side panel and never enters the conversation, so it isn't re-sent on every later turn.
- **Source:** https://code.claude.com/docs/en/best-practices

### 5. Max effort by default
- **The mistake:** Setting effort (how hard Claude thinks before answering) to the maximum for routine work, on the idea that more thinking is always better.
- **Why it matters:** Thinking counts as output and uses the limit. Anthropic notes max shows diminishing returns and is prone to overthinking: a little better than high, for a lot more usage.
- **Look for:** prompt text only: `/effort max` typed in routine sessions (the prompt block shows it), or a prompt that asks for maximum effort. The session files don't record the effort level reliably, so a bare `_command: effort_` with no level shown is unconfirmed; mention it under Data gaps rather than counting it. Requests that turn into large multi-agent runs for routine work point the same way.
- **Better habit:** medium for everyday work, high or xhigh when it matters, max rarely.
- **Source:** https://code.claude.com/docs/en/model-config

### 6. One-line vague prompts
- **The mistake:** Opening a task with a few words ("write tests", "make it better") and leaving Claude to guess the rest.
- **Why it matters:** Claude fills the gaps with the most average guess and scans broadly to work out what's wanted. You then spend several follow-ups steering it back.
- **Look for:** a task-opening prompt of a dozen words or so ("make the dashboard better", "write tests") followed by several turns of correction.
- **Better habit:** name the output, who it's for, the goal and what done looks like. For work that repeats, give Claude a skill or a design system so it starts from your standards.
- **Source:** https://code.claude.com/docs/en/costs (vague requests trigger broad scanning)

### 7. Rules without a reason
- **The mistake:** Giving bare rules ("never use X", "don't touch Y") without saying why.
- **Why it matters:** Without the reason, Claude applies the rule blindly: it misses the point in edge cases or applies it where it makes no sense.
- **Look for:** bare rules in prompts ("never use X", "don't touch Y") with no reason given, especially ones repeated across sessions. Also apply this to the "Repeated instructions that belong in CLAUDE.md" table and to the CLAUDE.md files in the setup check: every rule should carry its reason.
- **Better habit:** add the "because" in one clause. Claude works out the edge cases from the reason.
- **Source:** https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices

### 8. "Make it not look like AI"
- **The mistake:** Asking for something to "not look like AI" or "look modern" without saying what that means.
- **Why it matters:** Anthropic tested this: a generic line mostly swaps one default style for another.
- **Look for:** generic style instructions such as "avoid a generic AI look", "make it look less AI", "make it modern", with no specific patterns named.
- **Better habit:** name the exact patterns to avoid, or point Claude at a design system or style guide.
- **Source:** https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices

### 9. Drip-feeding follow-ups
- **The mistake:** Sending half a request, then adding to it in a string of short follow-ups ("shorter", "also for the API", "actually use pnpm").
- **Why it matters:** Each follow-up re-reads the conversation and makes Claude write its whole answer again, and the result drifts a little each time.
- **Look for:** a run of short prompts within a few minutes of each other that each add to or change the same request ("shorter", "also do it for the API", "actually use pnpm").
- **Better habit:** put everything into one complete message. If the prompt was missing something, rewind to it and resend it.
- **Source:** https://support.claude.com/en/articles/9797557-usage-limit-best-practices

### 10. Old-style prompting
- **The mistake:** Prompt habits from older models: "think step by step", "don't be lazy", or rules in capitals ("you MUST ALWAYS").
- **Why it matters:** Current models follow instructions closely. Shouting doesn't help and can make Claude over-apply the rule; the effort setting is what controls how hard it thinks.
- **Look for:** "think carefully", "think step by step", "don't be lazy", "take a deep breath", or rules written in capitals ("you MUST ALWAYS", "CRITICAL:"), in prompts and in CLAUDE.md files.
- **Better habit:** state the instruction plainly and use the effort setting to control how hard Claude thinks.
- **Source:** https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices

### 11. Coming back to a cold session
- **The mistake:** Leaving a long conversation for an hour or more (lunch, a meeting, overnight) and then carrying on with it.
- **Why it matters:** Claude keeps a recent conversation in a short-term cache that makes re-reading it cheap. On a Claude subscription that cache expires after about an hour (five minutes on API keys), so the first message back re-reads the whole conversation at full price. The longer the session, the bigger the cost.
- **Look for:** a gap of 60 minutes or more between two typed turns in the same session, with no `/clear` or `/compact` just before the gap, where the turn after the gap clearly didn't need the old history: unrelated work, or a small standalone ask that a fresh session could have answered.
- **Not a mistake:** carrying on the same work after a break ("continue", "ok, next"). That history is worth keeping, and re-reading it once is the price of continuing. A long session with gaps is not a mistake either.
- **Better habit:** `/compact` before a break if the work continues, or `/clear` when coming back if it doesn't. So you can see the timer instead of guessing, add a hot / cooling / cold countdown to your statusline. The report pastes `references/cache-timer-statusline.md` verbatim for this (see SKILL.md Step 7).
- **Source:** https://code.claude.com/docs/en/costs, https://code.claude.com/docs/en/statusline, https://code.claude.com/docs/en/prompt-caching

### 12. Unbounded exploration in the main session
- **The mistake:** Asking an open-ended question ("look into why…", "go through all the…") in the working session, so Claude reads dozens of files there.
- **Why it matters:** Every file read lands in the main conversation before the real work starts, and stays there to be re-read on every later turn.
- **Look for:** one turn with a long run of `Read`, `Grep`, `Glob` or search `Bash` calls (roughly 25 or more) and no `### Subagent reply` in that turn. Subagent tool calls are listed in the same Activity, so a turn with a subagent reply doesn't count. The prompt is usually open-ended ("look into why…", "go through all the…").
- **Before you count:** leave the turn out when the files read are the ones edited straight after in the same turn (the reading was the work), when it was a quick change to known files, or when the turn sits in a run of back-and-forth corrections. A subagent would make those slower and dearer; `references/subagents.md` lists when one fits.
- **Better habit:** scope the request ("only the files under `api/src/routes`"), or, for a broad search whose detail you won't need again, say "use the Explore agent to find … and report back a list; don't change anything". A subagent reads in its own context and hands back only a summary.
- **Source:** https://code.claude.com/docs/en/sub-agents

### 13. Skipping alignment on a big build
- **The mistake:** Starting a big piece of work (a feature, a migration, a new tool) from one paragraph and hoping Claude fills the gaps.
- **Why it matters:** Claude fills them with guesses, and a wrong guess on the thing that mattered is found hours later, followed by rework.
- **Look for:** a large build requested in one prompt (a new feature, a portal, a migration) with no plan mode (`plan mode` lines, `EnterPlanMode` / `ExitPlanMode`) and no clarifying questions (`AskUserQuestion`) before the edits start, followed by stuck turns or many corrections.
- **Better habit:** let Claude interview you first, write a spec, then build it in a fresh session. Plan mode does the same for smaller changes.
- **Source:** https://code.claude.com/docs/en/best-practices

### 14. Letting compaction happen on its own
- **The mistake:** Letting the conversation fill up until Claude summarises it by itself (compaction), often in the middle of a task.
- **Why it matters:** Automatic compaction decides on its own what to keep, at the worst moment, and details that mattered get dropped.
- **Look for:** `- compaction (auto)` in an Activity section, or a `### Compaction summary` in a turn whose prompt has no `_command: compact_`.
- **Better habit:** compact at a natural break and say what to keep (`/compact keep the API contract and open decisions`), or add a "Compact instructions" section to CLAUDE.md. `/clear` instead when the old context isn't needed.
- **Source:** https://code.claude.com/docs/en/costs

### 15. The biggest model for everything
- **The mistake:** Using the largest model (Opus or Fable) for every task, including renames, commit messages and one-line questions.
- **Why it matters:** The largest models cost the most per token and tend to do more than asked. Anthropic says unexpected costs usually trace back to this habit.
- **Look for:** sessions whose `main_models` are only Opus or Fable, doing small, well-defined tasks: git work, renames, a commit message, a one-line question, a config tweak. Count it only when it continues over time: it happens in both the earlier and the later half of the window (order `sessions` by `started_at`). A handful of one-off sessions is not a pattern.
- **Better habit:** keep Opus for open-ended or hard problems and move routine work off it without switching model mid-session: set the model in the frontmatter of git and other routine skills, or keep a second terminal open on Sonnet or Haiku for routine skills and commands (see SKILL.md Step 7, "When a smaller model is enough").
- **House rule:** Opus as a default is a reasonable choice. Never tell the reader to drop it. Name the specific tasks where a smaller model is enough instead.
- **Source:** https://code.claude.com/docs/en/costs, https://code.claude.com/docs/en/skills
