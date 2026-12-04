# Fix misspelt timeout variable

The service reads `WEBHOOK_TIMOUT_MS`, but the deployment sets
`WEBHOOK_TIMEOUT_MS`, so the configured timeout is never applied. Read the
correctly spelt variable.

The change is in `change.diff`.
