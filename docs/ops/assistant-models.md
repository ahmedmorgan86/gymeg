# The free models the assistant answers with

Read `app/lib/assistant-models.ts` for the live list; this page says why it exists
and what each limit means.

## Why a chain

Each free model has its own daily request quota. When one is spent the API answers
`429`, which used to reach the visitor as "come back tomorrow" even though another
free model still had room. The route now walks the chain: the configured model
first, then the rest of the free list, and every move is logged as
`assistant_model_fallback` with `from`, `to` and the reason.

There is no paid model in the chain and no paid fallback anywhere on this path. If
every free model is spent, the answer is an honest `429` with a plain message.

## The list, and what was checked

| Model | Status on 13 Dec 2026 |
| --- | --- |
| `gemini-3.1-flash-lite` | answers; this is the default |
| `gemini-3.5-flash-lite` | answers |
| `gemini-flash-lite-latest` | answers |
| `gemini-3.5-flash` | answers |
| `gemini-flash-latest` | answers |
| `gemini-2.5-flash`, `gemini-2.5-flash-lite` | `404`: no longer available to new callers |

The probe was one short `generateContent` call per model with the key already in the
vault. No new account, no new key.

## When the quota runs out

The evaluation prints the model it is using and says when it moves on. If every
model answers `429`, the run stops and says so instead of retrying: a second
account or a paid tier is not a thing this project does without being asked.
