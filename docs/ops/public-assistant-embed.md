# The assistant on a public page, one line

    <script src="https://gymeg.com/embed/gymeg-assistant.js" async></script>

That is the whole install. The file draws the circle, the caption above it and the
panel, and answers through `/api/public-assistant`, so plans, prices and sign-up
answers come from the same source the site does.

Optional attributes on the same tag:

| Attribute | Meaning | Default |
| --- | --- | --- |
| `data-lang` | `ar` or `en` | the page's `<html lang>` |
| `data-label` | the caption above the circle | `مساعد GymEG` / `GymEG assistant` |
| `data-origin` | the API host when the file is served elsewhere | the script's own origin |

## What it does not do

- No framework, no dependency, no build step: one 8 KB file.
- No third-party service and no paid tier. The only network call is the site's own
  `/api/public-assistant`.
- Nothing is stored in the page and nothing is sent anywhere else.

## Where it runs today

The file is served from `public/embed/gymeg-assistant.js`, so it is reachable at
`https://gymeg.com/embed/gymeg-assistant.js` as soon as the build that contains it
is live. Adding the tag to a page is the only step left for that page.

## Checking it

    curl -sSI https://gymeg.com/embed/gymeg-assistant.js

    curl -sS -X POST -H 'Content-Type: application/json' \
      -d '{"message":"ما هي الباقات المتاحة؟","lang":"ar"}' \
      https://gymeg.com/api/public-assistant

The second call is the same request the widget makes; `{"reply": "..."}` means the
assistant behind it is on. The route is rate limited per visitor per day and is
gated by `GYMOS_PUBLIC_ASSISTANT=1`, which is already on in production (verified
13 Dec 2026).
