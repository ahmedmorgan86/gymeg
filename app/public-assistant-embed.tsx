import Script from 'next/script';

// The public assistant: one floating button on the public pages, served by
// /embed/gymeg-assistant.js, which talks to /api/public-assistant. The route keeps the guards
// (free model, no club or member data, a daily limit per visitor), so the page only has to
// install the button in the language the page is showing.
export default function PublicAssistantEmbed({en}: {en: boolean}) {
  return <Script src="/embed/gymeg-assistant.js" strategy="afterInteractive" data-lang={en ? 'en' : 'ar'} />;
}
