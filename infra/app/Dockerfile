# Self-hosted GymEG web app (fallback for Vercel). Build context = repo root.
# NEXT_PUBLIC_* values are inlined at build time, so pass them as build args (see compose).
FROM node:24-bookworm-slim AS build
WORKDIR /src
COPY . .
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_AUTH_FLOW_ORIGIN
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_GYMOS_QUOTA_ISSUES
ARG NEXT_PUBLIC_GYMOS_MEMBER_HISTORY
ARG NEXT_PUBLIC_GYMOS_MEMBER_SUMMARIES
ARG NEXT_PUBLIC_GYMOS_DUES
ARG NEXT_PUBLIC_GYMOS_VISIT_TREND
ARG NEXT_PUBLIC_GYMOS_ATTENDANCE
ARG NEXT_PUBLIC_GYMOS_LAST_VISITS
ARG NEXT_PUBLIC_GYMOS_TODAY_VISITS
ARG NEXT_PUBLIC_GYMOS_OPEN_VISITS
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=2048
RUN node scripts/vercel-npm.mjs ci && npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /src/.next/standalone ./
COPY --from=build /src/.next/static ./.next/static
COPY --from=build /src/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/api/version').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.js"]
