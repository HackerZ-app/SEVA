---
trigger: always_on
glob:
description:
---


## Running Pytest & Shell Commands (Windows)
- Always run `pytest` sequentially and wait for completion; NEVER spawn a second `pytest` background task while one is already running.
- Execute pytest via `cmd /c "pytest -q"` (or `cmd /c "python -m pytest -q"`) so the subprocess exits cleanly and signals completion immediately to the shell.
- Do not chain `&&` or `;` commands onto `pytest` runs unless wrapped inside `cmd /c "..."`.
- If a test run takes longer than 60 seconds, inspect the existing terminal output rather than re-running the command.
