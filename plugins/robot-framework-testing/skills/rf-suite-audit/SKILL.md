---
name: rf-suite-audit
description: Audit an existing Robot Framework test suite against a three-layer architecture and score it — finds layer violations such as inline locators in tests, hardcoded expected values, duplicate prefixed BDD keywords, missing teardowns and tags, fragile locators, and configuration drift, then reports prioritised fixes. Use when asked to review, grade, health-check, or clean up a Robot Framework suite, when RF tests have become hard to maintain or flaky, or before adopting an inherited .robot codebase.
---

# Robot Framework Suite Audit

Grade an existing suite against the architecture, and report what to fix in
what order.

**Stay read-only through the audit.** Report first, then offer changes, then
apply only the finding IDs the user explicitly approves. An audit that starts
editing halfway through gives the user no chance to disagree with the premise.

## Workflow

1. **Establish scope.** The repository root, and which directories hold tests.
   Ask if it is ambiguous.
2. **Map what exists.** Find every `.robot` and `.resource` file, excluding
   `.venv/`, `node_modules/`, and `results/`. Work out which layer each file is
   trying to be — a file in `resources/` full of `New Browser` calls is a page
   file regardless of where it sits.
3. **Read before judging.** Read the files, not just their names. A suite may
   use a different vocabulary for the same architecture — `screens/` instead of
   `pages/`, `locators/` instead of `elements/`. That is not a violation.
4. **Apply every category** in [references/audit-rubric.md](references/audit-rubric.md).
5. **Verify each finding against the file.** Cite `path:line`. A finding you
   cannot point at is a guess, and a guess in an audit report costs the reader
   more time than it saves.
6. **Assign a disposition** to each finding:
   - **Fix now** — small, safe, high value
   - **Fix next** — real but needs a deliberate refactor
   - **Accept** — a violation the project has a good reason for
   - **Investigate** — you suspect a problem but cannot confirm it read-only
7. **Report** using [references/report-template.md](references/report-template.md).
8. **Ask whether to apply anything.** If yes, ask which finding ID first. Apply
   that one, show the result, then ask about the next. Never batch-apply.

## Judge the suite it is, not the suite you would write

Two rules before you flag anything:

**Consistency beats these conventions.** A suite that defines every BDD keyword
with an explicit `Given`/`When` prefix is following a legitimate older style. It
is only a finding if the suite does it *inconsistently*, or defines the same
step twice under different prefixes. Note the deviation, do not score it as a
defect.

**Different names, same architecture.** `screens/`, `locators/`, `po/`,
`components/` — what matters is whether the dependency runs one way and whether
a selector has exactly one home. Do not report a naming preference as a
structural failure.

## The false positive to avoid

**A BDD keyword using an element variable that arrived transitively is not a
violation.**

```robot
*** Settings ***
Resource         pages/inventory_page.robot     # imports elements/inventory_page_elements.robot

*** Keywords ***
the user sorts the products by price from low to high
    Sort Products By    ${SORT_PRICE_ASC}       # legitimate — do not flag
```

Robot Framework resolves resource variables globally through the import chain.
`${SORT_PRICE_ASC}` is a business fact reaching the vocabulary layer without
being retyped as a literal, which is the right outcome.

What **is** a violation:

- a `Resource` import of an element file in the BDD layer
- a `${LOC_*}` variable referenced anywhere above `pages/`
- a raw selector string (`data-test=…`, `css=…`, `//div[…]`) outside `elements/`

The test: **business constants may travel up; selectors may not.**

## Severity

| Severity | Meaning | Example |
| --- | --- | --- |
| **Critical** | Will produce false passes or silent gaps | A test asserting nothing; a teardown that never runs so state leaks between tests |
| **High** | Will break on a routine change | Inline selectors in tests; hardcoded expected prices |
| **Medium** | Slows maintenance or hides failures | Missing `[Documentation]`; assertions with no `msg=`; untagged suites |
| **Low** | Consistency and hygiene | Naming drift; tag vocabulary sprawl; stale doc counts |

Rank by severity, then by how many files the fix touches — a one-line change
that removes a High finding outranks a refactor that removes three Mediums.

## Reporting the score

The rubric totals 100. Report the number, but lead with the sentence that
actually matters: what will break first, and why. A score is a way to track
progress across audits; it is not the finding.

Do not soften a Critical finding to keep a score respectable, and do not pad the
list with Lows to look thorough. Ten real findings beat forty.
