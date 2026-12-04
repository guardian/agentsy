# Slug endpoint migration

Move the slug endpoint from the legacy Java servlet to the Node service.

Preserve the observable behaviour of `POST /slug`:

- The title is trimmed, lower-cased, and every run of non-alphanumeric characters becomes one hyphen.
- An empty or missing title returns HTTP 400.
- Only callers that send the `X-Editor-Token` header are accepted.

Out of scope: slug uniqueness, persistence and any other endpoint.
