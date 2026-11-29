# Robot Framework Suite Audit Rubric

Six categories, 100 points. Award points only for what you observed in the
files. Explain every deduction and cite `path:line`.

Finding IDs use the category prefix: `LAY-01`, `BDD-02`, `ASR-01`, and so on.

---

## 1. Layering — 30 points

The load-bearing category. Everything else is hygiene by comparison.

| Check | Points | How to find it |
| --- | --- | --- |
| No raw selectors outside `elements/` | 8 | `grep -rnE '(data-test\|data-testid\|css=\|xpath=\|//)' tests/ resources/pages/` |
| No `${LOC_*}` referenced above `pages/` | 5 | `grep -rn '\${LOC_' tests/ resources/*_bdd_keywords.robot` |
| Element files contain no keywords | 4 | `grep -ln 'Keywords' resources/elements/*.robot` |
| Tests import only the BDD resource | 5 | Check every `Resource` line in `tests/` |
| BDD file does not `Resource`-import an element file | 4 | Check its `*** Settings ***` |
| Page files do not import each other (except shared components) | 2 | Check `Resource` lines in `pages/` |
| Browser lifecycle owned by one file | 2 | `grep -rn 'New Browser' resources/` |

### Deductions

- **Selector in a test file** — High. Every UI change now means grepping
  `tests/`. This is the finding the whole architecture exists to prevent.
- **Selector inline in a page keyword** rather than in the element file —
  High. Same problem, one layer down.
- **Keywords defined in an element file** — Medium. The layer no longer has a
  single responsibility, and the next person will add more.
- **A test importing a page object directly** — High. The BDD vocabulary is
  being bypassed, so the test now depends on implementation naming.
- **`New Browser` in more than one file** — Medium. Two lifecycle owners means
  two places to change a browser option, and eventually they disagree.

### Not a deduction

A BDD keyword using a **business constant** that arrived transitively
(`${SORT_PRICE_ASC}`, `${STATUS_APPROVED}`). Robot resolves resource variables
through the import chain; this is correct and avoids a duplicated literal.

Only `${LOC_*}` references and raw selector strings count as leakage.

---

## 2. Assertions — 20 points

| Check | Points | How to find it |
| --- | --- | --- |
| Expected values derived from the application, not hardcoded | 8 | Look for currency symbols and literal numbers in `Should Be Equal` |
| Every test asserts something | 5 | A test whose last step is an action, not a `Then` |
| Comparisons carry `msg=` | 4 | `grep -rn 'Should Be Equal' \| grep -v 'msg='` |
| No assertion-free "smoke" tests that only navigate | 3 | Read the `Then` steps |

### Deductions

- **A hardcoded expected value** — High. `Should Be Equal ${total} $49.66`
  fails the day someone changes a price, and the fix is usually to edit the
  number without checking the maths. The test now guards nothing.
- **A test with no `Then`** — Critical. It passes as long as nothing throws,
  which means it will pass through most regressions. Worse than no test,
  because it shows green.
- **A derived comparison with no `msg=`** — Medium. "Expected 43.18, got
  39.98" in a CI report does not say which value came from where.

Distinguish a hardcoded *expectation* from a hardcoded *input*. `When the user
logs in as "locked_out_user"` is a deliberate fixture, not a defect. The
problem is asserting on data the application owns and can change.

---

## 3. BDD hygiene — 15 points

| Check | Points | How to find it |
| --- | --- | --- |
| No keyword defined twice under different prefixes | 4 | Compare keyword names after stripping Given/When/Then/And/But |
| Keywords use business language, not UI mechanics | 4 | Read the names |
| `[Documentation]` on every BDD keyword | 3 | Count keywords vs `[Documentation]` lines |
| Tests are Given/When/Then throughout | 2 | Look for bare keyword calls in `tests/` |
| No Browser Library calls in the BDD layer | 2 | `grep -nE '(Click\|Fill Text\|Get Text\|New Page)' resources/*_bdd_keywords.robot` |

### Deductions

- **Duplicate prefixed definitions** — High. Two keywords doing one job drift
  apart, and the one nobody edited is the one the failing test used.
- **UI mechanics in a keyword name** — Medium. `the user clicks the green
  button` breaks on a restyle and cannot be read by anyone outside the team.
- **A bare keyword call in a test** — Medium. Usually means the BDD vocabulary
  is missing a sentence and someone reached down a layer instead of adding it.

If the suite consistently uses explicit prefixes, that is a **style note**, not
a finding. Score it only when it is inconsistent.

---

## 4. Suite hygiene — 15 points

| Check | Points |
| --- | --- |
| Every suite sets a teardown | 4 |
| Every suite sets `Test Tags` | 3 |
| Every test has `[Documentation]` | 3 |
| Every suite has `[Documentation]` | 2 |
| No tag duplicated between `Test Tags` and `[Tags]` | 2 |
| No `Sleep` anywhere | 1 |

### Deductions

- **No teardown** — Critical. The browser leaks between tests, so a later test
  inherits the state of an earlier one. Symptom: the suite passes when run whole
  and fails when a single test is run alone, or the reverse.
- **`Sleep`** — Medium. Browser Library auto-waits, so a `Sleep` is either dead
  weight or hiding a synchronisation problem that will resurface on a slower
  machine. Flag every occurrence with its line.
- **Untagged suites** — Medium. Nothing can be sliced, so CI runs everything on
  every push and the feedback loop stretches.
- **Duplicated tags** — Low. Robot merges them; the duplicate is noise.

---

## 5. Locators — 10 points

| Check | Points |
| --- | --- |
| `data-test` / `data-testid` used where available | 4 |
| No XPath where CSS would do | 2 |
| All locators use the `${LOC_*}` prefix | 2 |
| No `:nth-child()` baked into a locator variable | 1 |
| No locator per data record | 1 |

### Deductions

- **CSS or XPath where a test attribute exists** — Medium. Check the
  application's markup if you can reach it; if the element has a `data-test`
  and the suite uses `.btn.btn-primary`, that is a self-inflicted fragility.
- **A locator per catalogue item** — Medium. `${LOC_ADD_BLUE_WIDGET}`,
  `${LOC_ADD_RED_WIDGET}` grows one entry per record and every one breaks
  together on a data change. The fix is one locator plus an index or name
  argument.
- **Deep CSS chains** — Low. `.a > .b > .c > .d > button` breaks on any markup
  change between the ends.
- **Missing `${LOC_*}` prefix** — Low on its own, but it defeats the grep that
  catches leakage, so mention it as blocking future checks.

---

## 6. Configuration and drift — 10 points

| Check | Points |
| --- | --- |
| `results/` and RF outputs gitignored | 2 |
| Headless default consistent with how CI invokes the suite | 2 |
| No hardcoded test counts in documentation | 2 |
| Commands in docs use the project's runner prefix | 2 |
| No stale file references in config or permissions | 1 |
| No committed credentials | 1 |

### Deductions

- **A committed credential** — Critical, regardless of anything else in the
  report. A demo application's public credentials are fine; a real one is an
  incident.
- **`${HEADLESS}` default vs CI** — High if CI does not pass
  `--variable HEADLESS:True`, because the pipeline fails at `New Browser` on a
  suite that is green locally.
- **A hardcoded test count in a README or CLAUDE.md** — Low, but check every
  copy. Counts go stale the first time someone adds a test, and multiple copies
  go stale independently, so the docs end up disagreeing with each other as well
  as with the suite.
- **Stale file references** — Low. Permissions or scripts naming `.robot` files
  that no longer exist mean someone renamed and moved on; harmless until
  somebody trusts the list.
- **Commands without the runner prefix** — Low. A bare `robot` may resolve to a
  system Python without Browser Library.

---

## Scoring

| Total | Rating | Reading |
| --- | --- | --- |
| 90–100 | **Strong** | Extend it as-is |
| 75–89 | **Sound** | Fix the Highs; the architecture is holding |
| 55–74 | **Fragile** | Real maintenance cost; refactor before growing it |
| 35–54 | **Weak** | Layering has broken down; plan deliberate remediation |
| 0–34 | **Unsafe** | Suite may be reporting green while testing very little |

An **Unsafe** score usually means Critical findings in the assertions category —
tests that cannot fail. Say that plainly. A suite that shows green without
testing anything is worse than no suite, because it buys false confidence.
