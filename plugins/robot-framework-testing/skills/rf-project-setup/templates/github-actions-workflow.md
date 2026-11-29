# GitHub Actions Workflow Template

`.github/workflows/robot-tests.yml`. Only write this when the user opts in.

The example below uses `uv`; swap the install block for Poetry, Pipenv, or
pip/venv as the repo requires.

```yaml
name: Robot Framework Tests

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 30

    env:
      # Pin the browser cache location so the cache key is stable.
      PLAYWRIGHT_BROWSERS_PATH: ${{ github.workspace }}/.pw-browsers

    steps:
      - uses: actions/checkout@v4

      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Set up uv
        uses: astral-sh/setup-uv@v5
        with:
          enable-cache: true

      - name: Install dependencies
        run: uv sync --all-extras

      # 400-500 MB. Cache it or every run pays the download.
      - name: Cache Playwright browsers
        id: pw-cache
        uses: actions/cache@v4
        with:
          path: ${{ env.PLAYWRIGHT_BROWSERS_PATH }}
          key: pw-${{ runner.os }}-${{ hashFiles('uv.lock') }}

      - name: Install browsers
        if: steps.pw-cache.outputs.cache-hit != 'true'
        run: uv run rfbrowser init

      # Resolves every keyword and import without opening a browser.
      # A typo fails here in seconds instead of after a full suite run.
      - name: Dry run
        run: uv run robot --dryrun tests/

      # HEADLESS defaults to False so local runs are visible.
      # CI has no display, so it must be overridden here.
      - name: Run tests
        run: |
          uv run robot \
            --outputdir results \
            --variable HEADLESS:True \
            tests/

      - name: Upload results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: robot-results
          path: results/
          retention-days: 14
```

## Install block for other managers

```yaml
# Poetry
- uses: actions/setup-python@v5
  with:
    python-version: '3.12'
- run: pipx install poetry
- run: poetry install --with dev
# then prefix every robot command with `poetry run`

# pip / venv
- uses: actions/setup-python@v5
  with:
    python-version: '3.12'
    cache: 'pip'
- run: |
    python -m venv .venv
    .venv/bin/pip install -r requirements.txt
# then use `.venv/bin/robot`
```

## Variations worth offering

**Smoke on push, full suite on pull request** — keeps the push loop fast:

```yaml
- name: Run tests
  run: |
    TAGS="${{ github.event_name == 'push' && '--include smoke' || '' }}"
    uv run robot --outputdir results --variable HEADLESS:True $TAGS tests/
```

**Matrix across browsers** — only if the suite parameterises the browser; the
scaffold hardcodes `chromium` in `Open Application`, so this needs a
`${BROWSER}` variable in `common_elements.robot` first.

**Scheduled nightly run** — add a `schedule:` trigger. Worth it when the
application under test is a shared environment that others change.

## What not to add

**Automatic retries.** A retried flaky test is a test nobody fixes. The usual
cause of flakiness in a Browser Library suite is a missing
`Wait For Elements State` or an assertion racing an animation — fix the test.

**`continue-on-error: true`** on the test step. A test suite that cannot fail
the build is documentation, not a gate.
