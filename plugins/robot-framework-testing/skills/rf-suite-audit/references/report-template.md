# Audit Report Template

Use this order. Omit no section; write "Not assessed" with the reason where
evidence is unavailable.

## Robot Framework suite audit

### Verdict

- **Score:** `[0–100]`
- **Rating:** `[Strong | Sound | Fragile | Weak | Unsafe]`
- **What breaks first:** `[one sentence — the concrete failure this suite is closest to]`
- **Scope inspected:** `[paths]`
- **Evidence limits:** `[what you could not check read-only — live markup, CI history, whether the suite passes]`

Lead with "what breaks first". The score tracks progress between audits; the
sentence is what the reader acts on.

### Scorecard

| Category | Score | Maximum | Main reason |
|---|---:|---:|---|
| Layering |  | 30 |  |
| Assertions |  | 20 |  |
| BDD hygiene |  | 15 |  |
| Suite hygiene |  | 15 |  |
| Locators |  | 10 |  |
| Configuration and drift |  | 10 |  |
| **Total** |  | **100** |  |

### Suite map

| Layer | Path | Files | Status |
|---|---|---:|---|
| Tests |  |  |  |
| BDD vocabulary |  |  |  |
| Page / screen / service keywords |  |  |  |
| Element / endpoint locators |  |  |  |
| Shared configuration |  |  |  |
| CI |  |  |  |

Record what the suite actually has, using its own vocabulary. A project with
`screens/` instead of `pages/` is following the architecture under a different
name — say so in Status rather than marking it missing.

### Findings

Ordered by severity, then by how few files the fix touches.

#### `[ID]` — `[short title]`

- **Severity:** `[Critical | High | Medium | Low]`
- **Category:** `[Layering | Assertions | BDD hygiene | Suite hygiene | Locators | Configuration]`
- **Location:** `path:line` (list every occurrence, or the count plus the first three)
- **Evidence:** the actual line, quoted
- **Consequence:** what breaks, and on what kind of change. Be concrete — "fails
  when the catalogue changes", not "reduces maintainability"
- **Disposition:** `[Fix now | Fix next | Accept | Investigate]`
- **Fix:** the specific change, naming the files and the layer each part lands in

Finding IDs use the category prefix: `LAY-01`, `ASR-01`, `BDD-01`, `SUI-01`,
`LOC-01`, `CFG-01`.

### Style notes

Deviations from these conventions that the suite applies **consistently** —
explicit BDD prefixes, a different directory vocabulary, its own tag scheme.
List them so the reader knows they were seen and deliberately not scored.

Consistency beats these conventions. Only flag a style as a finding when the
suite contradicts itself.

### What is working

Name at least the strongest two or three things. This is not padding: a reader
deciding what to preserve during a refactor needs to know which parts are load-
bearing and correct. An audit that lists only defects gets read as an argument
for a rewrite, which is almost never the right call.

### Recommended order

| # | Finding | Effort | Why first |
|---:|---|---|---|
| 1 |  |  |  |
| 2 |  |  |  |
| 3 |  |  |  |

Sequence by dependency, not just severity. Extracting locators into `elements/`
usually has to happen before the tests can be cleaned up, even when a test-level
finding scores higher on its own.

---

## After the report

Ask whether the user wants any of it applied, and which finding ID to start
with. Apply one, show the result, then ask about the next.

Do not batch-apply. Do not apply anything that was not named.
