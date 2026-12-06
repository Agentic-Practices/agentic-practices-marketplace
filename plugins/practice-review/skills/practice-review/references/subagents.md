# Where subagents help, and where they make things worse

A subagent is a separate Claude that gets a task from the main session, works in its own context window and hands back a short report. It is a tool with a cost: it starts without your conversation, spends tokens of its own (Anthropic measured multi-agent research runs at about 15 times the tokens of a chat), and can end up slower than doing the work in place. The report only suggests a subagent where one of the benefits below clearly outweighs that cost, and it says so when the person already reaches for subagents where they don't fit.

Sources:
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/best-practices
- https://www.anthropic.com/engineering/multi-agent-research-system
- https://www.anthropic.com/engineering/building-effective-agents

## Where a subagent helps

Suggest one only when a turn matches one of these, and name which one.

1. **Reading that would flood the main conversation.** A broad search, a long log, a test run or a scan of many files whose detail you won't need again. The subagent reads it all and hands back only the summary, so the main session stays focused. The built-in **Explore** agent does read-only searches. Transcript sign: one turn with a long run of `Read`, `Grep`, `Glob` or search `Bash` calls, where the reply that follows uses only a small part of what was read.
2. **Independent pieces of work that can run at the same time.** Separate questions or separate files that don't depend on each other, such as researching three libraries, or checking five unrelated folders. Several subagents run in parallel and the whole task finishes sooner. Transcript sign: a run of prompts that each ask the same kind of question about a different thing, answered one after another.
3. **A reviewer that hasn't seen how the work was done.** A reviewer subagent (or `/code-review`, or a second session) sees only the result, so it doesn't share the reasoning that produced a mistake. Giving it read-only tools (`tools: Read, Grep, Glob`) keeps it from changing anything. Transcript sign: a change merged or pushed with no review by anything outside the conversation (see practice 10).
4. **A routine task on a cheaper model.** A simple, well-defined chore (renaming, a sync, a formatting pass, a status summary) can run in a subagent or a skill with `model: haiku`, at a fraction of the cost. Transcript sign: the same routine task typed often, answered on the biggest model.

## Where a subagent makes things worse

Don't suggest one in these cases, even when the tool count is high. When the person used a subagent in one of these situations across several sessions, it is a habit worth changing.

- **Quick, targeted changes.** Editing one or two known files, a small fix, a short question. A fresh subagent first has to gather context the main session already has, so it is slower and costs more.
- **Work with a lot of back-and-forth.** When you steer every few minutes ("no, the other button", "now make it blue"), the work belongs in the main conversation. A subagent can't be steered while it runs.
- **Steps that build on each other.** When each step needs what the last one found (investigate, then change, then test that change), splitting the steps loses context at every hand-off. Use one session, with plan mode for a big change.
- **Tightly coupled edits.** Changes across files that must fit together (an API and its callers, a schema and its migration) go wrong when separate agents make them without seeing each other's work. Anthropic notes that most coding tasks have fewer truly parallel parts than research.
- **Reading the main session needs anyway.** When the files read in a long turn are the ones edited straight after, the reading was the work. Moving it to a subagent means reading the same files twice.
- **Hoping for a better answer.** The same task handed to a subagent doesn't come back smarter: a subagent runs on the same or a smaller model. Use a subagent for isolation, parallel work, review or cost, never as a second opinion on the same reasoning.
- **Many subagents for a simple question.** Fan-out multiplies the token cost. A simple lookup needs one agent and a handful of tool calls.

Transcript signs of subagents used where they don't fit: an `Agent` call for a one-file change; a `### Subagent reply` followed straight away by the main session reading the same files again; several subagents started for one short question; a subagent asked to make edits in the middle of a back-and-forth.

## Writing a suggestion

For each place a subagent would have helped, give the turn citation, which of the four benefits applies, and a prompt to copy, such as "Use the Explore agent to find every place we call the payments API and report back a list; don't change anything." Add one line saying when not to do it, taken from the list above. Two or three well-chosen suggestions are enough. When the evidence shows none of the four benefits, leave the section out of the report.
