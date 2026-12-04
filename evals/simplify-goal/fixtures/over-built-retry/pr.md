# Retry failed webhook deliveries

Webhook deliveries sometimes fail on a brief network blip and are lost. Retry a
failed delivery up to 3 times before giving up.

The change is in `change.diff`.
