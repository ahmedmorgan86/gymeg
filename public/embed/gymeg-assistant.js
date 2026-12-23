/* GymEG assistant for a public page, installed with one script tag:
 *
 *   <script src="https://gymeg.com/embed/gymeg-assistant.js" async></script>
 *
 * Optional attributes on that tag: data-lang="ar" | "en", data-label="..." to
 * replace the caption, data-origin="https://gymeg.com" when the file is served
 * from a different host than the API.
 *
 * It answers from the club's own public assistant, so pricing, plans and sign-up
 * answers come from the same source the site does. No framework, no dependency,
 * no third-party service, and nothing is stored in the page.
 */
(function () {
  'use strict';
  // Idempotent by construction: the marker in the document outranks the flag on the window, so
  // a second execution (a second script tag, a re-mount, a cached copy running again) cannot
  // add a second pill, launcher or caption beside the one already on the page.
  var MARKER = 'data-gymeg-assistant';
  if (document.querySelector('[' + MARKER + ']')) return;
  if (window.__gymegAssistantEmbed) return;
  window.__gymegAssistantEmbed = true;

  var script = document.currentScript || document.querySelector('script[src*="gymeg-assistant.js"]');
  var origin = (script && script.getAttribute('data-origin')) || (script && script.src ? new URL(script.src).origin : location.origin);
  var lang = (script && script.getAttribute('data-lang')) || (document.documentElement.lang === 'en' ? 'en' : 'ar');
  var ar = lang !== 'en';
  var label = (script && script.getAttribute('data-label')) || (ar ? 'مساعد GymEG' : 'GymEG assistant');
  var copy = ar
    ? {
        title: 'مساعد GymEG', online: 'متصل', secure: 'اتصال آمن',
        placeholder: 'اكتب رسالتك', send: 'إرسال', close: 'إغلاق المساعد',
        open: 'افتح مساعد GymEG', hello: 'أهلًا. اسألني عن الباقات، الأسعار، أو طريقة التسجيل.',
        failed: 'تعذر الوصول للمساعد دلوقتي. جرّب تاني بعد لحظة.',
        typing: 'يكتب…', powered: 'مدعوم من GymEG',
        suggestions: ['إيه الباقات والأسعار؟', 'إزاي أبدأ؟', 'فيه تطبيق موبايل؟']
      }
    : {
        title: 'GymEG assistant', online: 'Online', secure: 'Secure connection',
        placeholder: 'Type your message…', send: 'Send', close: 'Close the assistant',
        open: 'Open the GymEG assistant', hello: 'Hello. Ask me about plans, pricing or how to sign up.',
        failed: 'The assistant is unreachable right now. Try again in a moment.',
        typing: 'Typing…', powered: 'Powered by GymEG',
        suggestions: ['What do the plans cost?', 'How do I start?', 'Is there a mobile app?']
      };

  var lock = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';

  var style = document.createElement('style');
  style.textContent = [
    /* The window sits in the bottom-right corner in both languages and never spans
       the content: 92vw on a phone, 360px on a wide screen, and the page keeps
       scrolling underneath it. */
    '.gymeg-embed{position:fixed;right:16px;bottom:16px;z-index:2147483000;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}',
    /* A phone has no room for a floating button: it lands on top of whatever text is at the
       bottom-right of the screen. The site puts the assistant in the header and under the hero
       buttons there instead, and opens this same panel from those two places. */
    '@media (max-width:850px){.gymeg-embed__button,.gymeg-embed__caption{display:none!important}}',
    '.gymeg-embed__caption{display:none;margin:0 0 6px;font-size:11px;font-weight:700;color:#3f3f46;background:#fff;border:1px solid #e4e4e7;border-radius:999px;padding:3px 9px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.08)}',
    /* A phone has no room for the caption: it is the wide part of the widget, so it sat over a
       pricing card's text. At this width both buttons are icon-only (the WhatsApp button drops
       its label at the same breakpoint), and the button keeps its aria-label, so it stays named
       and reachable. */
    
    '.gymeg-embed__button{width:56px;height:56px;margin-inline-start:auto;border-radius:999px;border:0;cursor:pointer;background:#a855f7;color:#fff;font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(168,85,247,.35);transition:transform .15s ease}',
    '.gymeg-embed__button:active{transform:scale(.94)}',
    '.gymeg-embed__panel{position:fixed;right:16px;bottom:16px;width:min(360px,92vw);height:min(520px,78vh);background:#fff;color:#18181b;border:1px solid #e4e4e7;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.24);display:none;flex-direction:column;overflow:hidden}',
    '.gymeg-embed__panel[data-open="1"]{display:flex}',
    '.gymeg-embed__head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#a855f7;color:#fff}',
    '.gymeg-embed__headtext{display:flex;flex-direction:column;line-height:1.25;flex:1;min-width:0}',
    '.gymeg-embed__title{font-size:14px;font-weight:700}',
    '.gymeg-embed__status{display:flex;align-items:center;gap:5px;font-size:11px;opacity:.92}',
    '.gymeg-embed__dot{width:6px;height:6px;border-radius:999px;background:#4ade80;box-shadow:0 0 0 2px rgba(74,222,128,.35)}',
    '.gymeg-embed__lock{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:999px;background:rgba(255,255,255,.16)}',
    '.gymeg-embed__head button{background:transparent;border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:0 2px}',
    '.gymeg-embed__log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.65;background:#fafafa}',
    '.gymeg-embed__msg{max-width:86%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-break:break-word}',
    '.gymeg-embed__msg[data-side="assistant"]{background:#fff;border:1px solid #e9e9ee;border-end-start-radius:4px;align-self:flex-start}',
    '.gymeg-embed__msg[data-side="visitor"]{background:#a855f7;color:#fff;border-end-end-radius:4px;align-self:flex-end}',
    '.gymeg-embed__typing{display:inline-flex;align-items:center;gap:4px}',
    '.gymeg-embed__typing i{width:6px;height:6px;border-radius:999px;background:#a1a1aa;display:block;animation:gymeg-blink 1.2s infinite ease-in-out}',
    '.gymeg-embed__typing i:nth-child(2){animation-delay:.18s}',
    '.gymeg-embed__typing i:nth-child(3){animation-delay:.36s}',
    '@keyframes gymeg-blink{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}',
    '.gymeg-embed__form{display:flex;gap:8px;padding:10px;border-block-start:1px solid #e9e9ee;background:#fff}',
    '.gymeg-embed__input{flex:1;border:1px solid #d4d4d8;border-radius:10px;padding:10px 12px;font-size:14px;font-family:inherit;min-width:0}',
    '.gymeg-embed__input:focus{outline:2px solid #d8b4fe;outline-offset:1px}',
    '.gymeg-embed__send{border:0;border-radius:10px;background:#a855f7;color:#fff;padding:0 16px;font-size:14px;font-weight:700;cursor:pointer}',
    '.gymeg-embed__send[disabled]{opacity:.55;cursor:default}',
    '.gymeg-embed__powered{padding:6px 10px 8px;text-align:center;font-size:10.5px;color:#8b8b93;background:#fff}',
    '@media (prefers-reduced-motion:reduce){.gymeg-embed__button{transition:none}.gymeg-embed__typing i{animation:none;opacity:.6}}'
  ].join('');

  // The suggestion chips and the answer links (23 December 2026).
  style.textContent += [
    '.gymeg-embed__chips{display:flex;flex-wrap:wrap;gap:6px;padding:6px 12px 0}',
    '.gymeg-embed__chips button{font:inherit;font-size:13px;line-height:1.2;padding:8px 10px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;text-align:start}',
    // A link a reader has to discover by hovering is not a link (23 December 2026): the accent
    // colour, a solid underline and a heavier weight carry it inside an Arabic sentence, where a
    // path in Latin letters sits mid-line and the eye has no reason to stop on it.
    '.gymeg-embed__link{color:#7c3aed;text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:2px;font-weight:600;word-break:break-word}',
    '.gymeg-embed__link:hover{color:#6d28d9;text-decoration-thickness:2px}',
    '.gymeg-embed__link:focus-visible{color:#6d28d9;outline:2px solid #c4b5fd;outline-offset:2px;border-radius:3px}'
  ].join('\n');
  document.head.appendChild(style);

  // Built node by node: nothing from the page (the caption, the placeholder) is ever
  // parsed as HTML, so a data-label attribute cannot inject markup.
  var el = function (tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  var root = el('div', 'gymeg-embed');
  root.setAttribute(MARKER, '1');
  var caption = el('span', 'gymeg-embed__caption', label);
  var button = el('button', 'gymeg-embed__button', '\u2726');
  button.type = 'button';
  button.setAttribute('aria-label', copy.open);
  button.setAttribute('aria-expanded', 'false');

  var panel = el('section', 'gymeg-embed__panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', copy.title);
  panel.setAttribute('data-open', '0');
  panel.setAttribute('dir', ar ? 'rtl' : 'ltr');

  var head = el('header', 'gymeg-embed__head');
  var lockBadge = el('span', 'gymeg-embed__lock');
  lockBadge.title = copy.secure;
  lockBadge.innerHTML = lock; // a constant in this file, never page text
  var headText = el('span', 'gymeg-embed__headtext');
  var title = el('span', 'gymeg-embed__title', copy.title);
  var status = el('span', 'gymeg-embed__status');
  status.appendChild(el('span', 'gymeg-embed__dot'));
  status.appendChild(document.createTextNode(copy.online));
  headText.appendChild(title);
  headText.appendChild(status);
  var close = el('button', 'gymeg-embed__close', '\u00d7');
  close.type = 'button';
  close.setAttribute('aria-label', copy.close);
  head.appendChild(lockBadge);
  head.appendChild(headText);
  head.appendChild(close);

  var log = el('div', 'gymeg-embed__log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');

  var form = el('form', 'gymeg-embed__form');
  var input = el('input', 'gymeg-embed__input');
  input.maxLength = 300;
  input.placeholder = copy.placeholder;
  input.setAttribute('aria-label', copy.placeholder);
  var send = el('button', 'gymeg-embed__send', copy.send);
  send.type = 'submit';
  form.appendChild(input);
  form.appendChild(send);

  var powered = el('div', 'gymeg-embed__powered', copy.powered);

  panel.appendChild(head);
  panel.appendChild(log);
  panel.appendChild(form);
  panel.appendChild(powered);
  root.appendChild(caption);
  root.appendChild(button);
  root.appendChild(panel);

  var said = false;

  function say(text, side) {
    var line = document.createElement('div');
    line.className = 'gymeg-embed__msg';
    line.setAttribute('data-side', side);
    line.textContent = text;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
    return line;
  }


  // 23 December 2026: an answer that ended with «/pricing» left the visitor an address to copy.
  // Every path in a reply becomes a real link to this site, so the last line is a thing to press.
  function renderReply(line, text) {
    line.textContent = '';
    var parts = String(text || '').split(/(\/(?:pricing|features|downloads|faq|sign-in|about|terms|privacy|demo|en\/[a-z-]+)(?![\w/-]))/gi);
    for (var index = 0; index < parts.length; index += 1) {
      var piece = parts[index];
      if (!piece) continue;
      if (index % 2 === 1) {
        var link = document.createElement('a');
        link.href = piece;
        link.textContent = piece;
        link.className = 'gymeg-embed__link';
        line.appendChild(link);
      } else {
        line.appendChild(document.createTextNode(piece));
      }
    }
  }

  function typing() {
    var line = document.createElement('div');
    line.className = 'gymeg-embed__msg';
    line.setAttribute('data-side', 'assistant');
    line.setAttribute('aria-label', copy.typing);
    var dots = document.createElement('span');
    dots.className = 'gymeg-embed__typing';
    for (var index = 0; index < 3; index += 1) dots.appendChild(document.createElement('i'));
    line.appendChild(dots);
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
    return line;
  }

  function toggle(open) {
    panel.setAttribute('data-open', open ? '1' : '0');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    button.style.display = open ? 'none' : 'flex';
    if (open) {
      if (!said) { say(copy.hello, 'assistant'); said = true; chips(); }
      input.focus();
    }
  }

  button.addEventListener('click', function () { toggle(true); });
  // The site's own controls (header icon, hero button) open the panel on a phone, where the
  // floating button is hidden. Nothing else about the widget changes.
  window.gymegAssistantOpen = function () { toggle(true); };
  close.addEventListener('click', function () { toggle(false); });
  var onKeydown = function (event) {
    if (event.key === 'Escape' && panel.getAttribute('data-open') === '1') toggle(false);
  };
  document.addEventListener('keydown', onKeydown);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    ask(input.value.trim());
  });

  // 23 December 2026: a visitor met one answer and no next step. The same suggestions the in-app
  // panel offers sit here as buttons that send themselves, before the first question and again
  // under an answer, so there is one behaviour in both places.
  var chipsNode = null;
  function chips() {
    if (chipsNode && chipsNode.parentNode) chipsNode.parentNode.removeChild(chipsNode);
    chipsNode = document.createElement('div');
    chipsNode.className = 'gymeg-embed__chips';
    copy.suggestions.forEach(function (suggestion) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = suggestion;
      chip.addEventListener('click', function () { ask(suggestion); });
      chipsNode.appendChild(chip);
    });
    log.appendChild(chipsNode);
    log.scrollTop = log.scrollHeight;
  }

  function ask(text) {
    if (!text || send.disabled) return;
    if (chipsNode && chipsNode.parentNode) chipsNode.parentNode.removeChild(chipsNode);
    input.value = '';
    say(text, 'visitor');
    send.disabled = true;
    var pending = typing();
    fetch(origin + '/api/public-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, lang: lang })
    })
      .then(function (response) { return response.json().then(function (data) { return { ok: response.ok, data: data }; }); })
      .then(function (result) {
        if (result.ok && result.data && result.data.reply) renderReply(pending, result.data.reply); else pending.textContent = copy.failed;
        log.scrollTop = log.scrollHeight;
      })
      .catch(function () { pending.textContent = copy.failed; })
      .then(function () { send.disabled = false; input.focus(); chips(); });
  }

  (document.body || document.documentElement).appendChild(root);

  /* The host page removes the button when the page that installed it goes away: React calls
     this from PublicAssistantEmbed's unmount, so moving from a public page into the console
     leaves no second assistant behind in the same document. */
  var teardown = function () {
    document.removeEventListener('keydown', onKeydown);
    if (root.parentNode) root.parentNode.removeChild(root);
    if (window.__gymegAssistantTeardown === teardown) {
      delete window.__gymegAssistantTeardown;
      window.__gymegAssistantEmbed = false;
    }
  };
  window.__gymegAssistantTeardown = teardown;
})();
