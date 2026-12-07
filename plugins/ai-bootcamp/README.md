# ai-bootcamp

Skills used in the Agentic Practices AI Bootcamp for business leaders. Every skill in this plugin starts with `plan-`.

| Skill | What it does |
|---|---|
| `plan-prd` | Interviews a business owner about one task they repeat, one question at a time, and writes `prd.md`: the task, its rules, a real example that should go through and one that should be stopped, epics, features and user stories, and the MVP. A background helper researches how other businesses handle the task. |
| `plan-spec` | Takes one user story from `prd.md` and coaches the owner to Dave Farley-style acceptance criteria, with real examples that should go through and examples that should be stopped, written to `user-stories/us-00N-<slug>.md`. The PRD says nothing gets built until every MVP story has been through it. |

## Install

In Claude Code, run these two commands:

```
/plugin marketplace add agentic-practices/agentic-practices-marketplace
/plugin install ai-bootcamp@agentic-practices-marketplace
```

## Update

```
/plugin marketplace update agentic-practices-marketplace
```

The source of these skills lives in the Agentic Practices training repository. Change them there, then copy them here and raise the version in `.claude-plugin/plugin.json`.
