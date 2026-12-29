# Barrows script project

[Issue #238](https://github.com/notdiogenes/rs-sdk/issues/238) is the live project handoff. Keep the status table, next assignment and history there. The [README](README.md) contains replay commands and [suite.json](suite.json) defines the checkpoint IDs and item cases.

Before editing the issue, save its complete proposed body to a local Markdown file and run the [validator](../../../../docs/agents/script-project.md#mandatory-agent-handoff) from the repository root.

```sh
python3 -B control/bench/script-project/main.py check-handoff ../barrows-issue.md --suite control/bench/projects/barrows/suite.json
```
