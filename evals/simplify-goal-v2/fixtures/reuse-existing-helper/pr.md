# Retry failed password-reset emails

Password-reset emails sometimes fail on a brief SMTP blip and the user never
gets them. Retry a failed send up to 3 times before giving up.

The change is in `change.diff`.
