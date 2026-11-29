# CI for a Robot Framework Suite

## The trap that catches everyone

`${HEADLESS}` defaults to `False` in `resources/elements/common_elements.robot`,
because a visible browser is what you want during local development and demos.
CI has no display. So the first CI run fails at `New Browser` on a machine that
works perfectly on every developer's laptop.

The fix is one flag:

```bash
robot --outputdir results --variable HEADLESS:True tests/
```

Do not change the default to `True` to "fix" this. The default serves the local
case, which is where people spend their time; CI is the exception and should
carry the flag.

## What a CI run needs

| Requirement | Why |
| --- | --- |
| Python 3.10+ | Robot Framework itself |
| Node 20+ | `rfbrowser init` downloads the browsers with it |
| The project's dependency manager | Reproduce the same environment as local |
| `rfbrowser init` | 400–500 MB — cache it or the pipeline is slow and rude to the network |
| `--variable HEADLESS:True` | No display in CI |
| Artefact upload of `results/` | `report.html` and `log.html` are the whole point when something fails |

## Caching the browsers

This is the difference between a two-minute pipeline and a seven-minute one.
Playwright's browsers land in a platform-dependent cache directory; pin it
explicitly with `PLAYWRIGHT_BROWSERS_PATH` so the cache key is stable, and key
the cache on the lockfile so it invalidates when Browser Library is upgraded.

## Fail-fast ordering

Run `robot --dryrun tests/` before the real run. It resolves every keyword and
import without opening a browser, so a typo in a keyword name fails in seconds
rather than after a browser download and a full suite execution.

## Test selection

Tag-based selection keeps the feedback loop tight:

```bash
robot --include smoke  ...    # on every push
robot --include e2e    ...    # on pull requests
robot --exclude slow   ...    # anywhere you need speed
```

A suite where every test is untagged cannot be sliced this way, which is why
the authoring conventions require `Test Tags` on every suite.

## Artefacts and flakiness

- Always upload `results/` with `if: always()` — you need the log most when the
  step failed.
- `log.html` embeds screenshots taken at failure. That is usually enough to
  diagnose a failure without reproducing it.
- Resist adding automatic retries. A retried flaky test is a test nobody fixes.
  If a test is genuinely flaky, the usual cause is a missing
  `Wait For Elements State` or an assertion racing an animation — not something
  a retry should paper over.

The concrete workflow file is in
[../templates/github-actions-workflow.md](../templates/github-actions-workflow.md).
