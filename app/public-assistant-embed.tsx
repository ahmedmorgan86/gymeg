import Script from 'next/script';

// The public assistant: one floating button on the public pages, served by
// /embed/gymeg-assistant.js, which talks to /api/public-assistant. The route keeps the guards
// (free model, no club or member data, a daily limit per visitor), so the page only has to
// install the button in the language the page is showing.
export default function PublicAssistantEmbed({en}: {en: boolean}) {
  // The ?v= is a hash of the embed file's own bytes, inlined at build time: the URL changes
  // exactly when the file changes, so a phone asks for the new file on its next load instead of
  // keeping the old one for the browser cache window. A build id would not do: the standby VM
  // builds without one and inlined "local" every time. The file is also served with a short
  // max-age and revalidation (see next.config.ts).
  const version = process.env.NEXT_PUBLIC_EMBED_VERSION || process.env.NEXT_PUBLIC_BUILD_ID || 'local';
  return <Script src={`/embed/gymeg-assistant.js?v=${version}`} strategy="afterInteractive" data-lang={en ? 'en' : 'ar'} />;
}
