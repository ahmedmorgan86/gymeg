# Library documentation, current

Context7 serves a library's documentation over plain HTTP. No key, no account and
no MCP client are needed, so any shell in this project can read it.

## Find the library id

    curl -sS "https://context7.com/api/v1/search?query=next.js" | jq -r '.results[] | "\(.id)  \(.title)"'

    /vercel/next.js  Next.js
    /supabase/supabase  Supabase

## Read the documentation

    curl -sS "https://context7.com/api/v1/vercel/next.js?type=txt&tokens=700&topic=middleware"

- `type=txt` returns Markdown. `tokens` caps how much comes back.
- `topic` narrows the snippets to what is being worked on; without it the answer
  is a general selection.
- Every snippet names its upstream `Source:` URL. Check the claim there before it
  goes into code or a report.

## The same thing as a script

    node scripts/library-docs.mjs --search "next.js"
    node scripts/library-docs.mjs --library vercel/next.js --topic middleware --tokens 700

Exit code 0 means the service answered; 1 means it answered with an error or
nothing usable; 2 means the arguments were wrong.

## What it is and is not

It is a fast way to see the current documentation for a library instead of
recalling it. It is not proof of the version this project has installed: check
`package.json` for the version, and treat the snippet's source URL as the place a
fact is confirmed.
