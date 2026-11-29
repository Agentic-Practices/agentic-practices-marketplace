# Gotchas

Each of these bites once. The reason is included so it is memorable rather than
a rule to look up again.

## F-strings do not work in `Evaluate`

```robot
${result}    Evaluate    f"${value:.2f}"            # breaks
${result}    Evaluate    "{:.2f}".format(${value})  # works
```

**Why:** Robot resolves `${...}` *before* Python ever sees the expression. In
the first line Robot looks for a variable literally named `value:.2f`, does not
find it, and fails. The f-string prefix never gets evaluated because there is no
valid expression left by then.

The same applies anywhere Robot syntax and Python syntax use `{}`. When in
doubt, resolve values into Python first:

```robot
${price}    Evaluate    float("${price_text}".replace("$", ""))
```

Note the quotes around `"${price_text}"` — after Robot substitutes, Python needs
a string literal, not a bare word.

## Escape the variable name in `Set Test Variable`

```robot
Set Test Variable    \${item_price}    ${item_price}    # correct
Set Test Variable    ${item_price}     ${item_price}    # fails
```

**Why:** the first argument is the *name* of the variable to create. Without
the backslash, Robot resolves it — and on the first run there is nothing to
resolve, so you get an undefined-variable error. With the backslash it stays a
literal name.

For lists and dictionaries: `\@{prices}`, `\&{user}`.

## `${HEADLESS}` defaults to `False`

Set in `resources/elements/common_elements.robot`, deliberately, so local runs
and demos are visible.

**The consequence:** CI has no display, so the first pipeline run fails at
`New Browser` on a suite that is green on every laptop. CI must pass
`--variable HEADLESS:True`.

Do not flip the default to fix this. Local development is where people spend
their time; CI is the exception and should carry the flag.

## Never use `Sleep`

Browser Library auto-waits for actionability before every interaction. A
`Sleep` is either unnecessary (the wait already happened) or hiding a real
synchronisation problem that will resurface on a slower machine.

If something genuinely needs waiting for, name it:

```robot
Wait For Elements State    ${LOC_SPINNER}    hidden    timeout=10s
```

## Prefix commands with the project runner

```bash
uv run robot --outputdir results tests/      # or poetry run / .venv/bin/
robot --outputdir results tests/             # may be a different Python entirely
```

**Why:** a bare `robot` resolves through `PATH` and may find a system or conda
installation without Browser Library. The failure is confusing — either an
import error, or worse, a *different version* that behaves subtly differently
from everyone else's.

## Two spaces is not a separator

Robot Framework separates a keyword from its arguments with **at least four
spaces** (or a tab). Two spaces are read as part of the keyword name, producing
a "No keyword with name ... found" error where the name looks right.

## `[Return]` is deprecated

Use `RETURN` (RF 5.0+):

```robot
Get First Item Price
    ${price}    Get Text    ${LOC_INVENTORY_ITEM} >> nth=0 >> ${LOC_ITEM_PRICE}
    RETURN    ${price}
```

## `Set Test Variable` vs `Set Suite Variable`

`Set Test Variable` is scoped to the current test and cleared afterwards — this
is what you want for a value captured in one step and asserted in another.

`Set Suite Variable` persists across every test in the file. Reach for it only
for genuinely shared setup. Used for step-to-step data it creates order
dependencies between tests: the suite passes when run whole and fails when a
single test is run alone.

## `Test Tags` and `[Tags]` merge

They add together, they do not override. Listing `e2e` in both produces one
`e2e` tag and a misleading impression that the test carries more than it does.
Put shared tags at suite level and only what is unique on the test.

## The dry run catches more than you expect

```bash
robot --dryrun tests/
```

Resolves every keyword name, import, and argument count without opening a
browser. It catches typos, missing resources, and wrong argument counts in
seconds. Run it before every real run, and first in CI.

It does **not** catch bad locators — those only fail against a live page. That
is what the `robotmcp` MCP server is for.
