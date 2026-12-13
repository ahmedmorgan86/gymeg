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
  if (window.__gymegAssistantEmbed) return;
  window.__gymegAssistantEmbed = true;

  var script = document.currentScript || document.querySelector('script[src*="gymeg-assistant.js"]');
  var origin = (script && script.getAttribute('data-origin')) || (script && script.src ? new URL(script.src).origin : location.origin);
  var lang = (script && script.getAttribute('data-lang')) || (document.documentElement.lang === 'en' ? 'en' : 'ar');
  var ar = lang !== 'en';
  var label = (script && script.getAttribute('data-label')) || (ar ? 'مساعد GymEG' : 'GymEG assistant');
  var copy = ar
    ? {title: 'مساعد GymEG', placeholder: 'اسأل عن الباقات أو التسجيل', send: 'إرسال', close: 'إغلاق المساعد', open: 'افتح مساعد GymEG', hello: 'أهلًا. اسألني عن الباقات، الأسعار، أو طريقة التسجيل.', failed: 'تعذر الوصول للمساعد دلوقتي. جرّب تاني بعد لحظة.', busy: 'بيفكر…'}
    : {title: 'GymEG assistant', placeholder: 'Ask about plans or signing up', send: 'Send', close: 'Close the assistant', open: 'Open the GymEG assistant', hello: 'Hello. Ask me about plans, pricing or how to sign up.', failed: 'The assistant is unreachable right now. Try again in a moment.', busy: 'Thinking…'};

  var style = document.createElement('style');
  style.textContent = [
    '.gymeg-embed{position:fixed;inset-block-end:18px;inset-inline-end:18px;z-index:2147483000;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}',
    '.gymeg-embed__caption{display:block;margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.2px;color:#3f3f46;background:#fff;border:1px solid #e4e4e7;border-radius:999px;padding:3px 9px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.08)}',
    '.gymeg-embed__button{width:52px;height:52px;border-radius:999px;border:0;cursor:pointer;background:#a855f7;color:#fff;font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(168,85,247,.35);transition:transform .15s ease}',
    '.gymeg-embed__button:active{transform:scale(.94)}',
    '.gymeg-embed__panel{position:fixed;inset-block-end:84px;inset-inline-end:18px;width:min(360px,92vw);height:min(480px,72vh);background:#fff;color:#18181b;border:1px solid #e4e4e7;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.22);display:none;flex-direction:column;overflow:hidden}',
    '.gymeg-embed__panel[data-open="1"]{display:flex}',
    '.gymeg-embed__head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#a855f7;color:#fff;font-weight:700;font-size:14px}',
    '.gymeg-embed__head button{background:transparent;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1}',
    '.gymeg-embed__log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.6}',
    '.gymeg-embed__msg{max-width:88%;padding:8px 11px;border-radius:12px;white-space:pre-wrap;word-break:break-word}',
    '.gymeg-embed__msg[data-side="assistant"]{background:#f4f4f5;align-self:flex-start}',
    '.gymeg-embed__msg[data-side="visitor"]{background:#a855f7;color:#fff;align-self:flex-end}',
    '.gymeg-embed__form{display:flex;gap:8px;padding:10px;border-block-start:1px solid #e4e4e7}',
    '.gymeg-embed__input{flex:1;border:1px solid #d4d4d8;border-radius:10px;padding:9px 11px;font-size:14px;font-family:inherit}',
    '.gymeg-embed__send{border:0;border-radius:10px;background:#a855f7;color:#fff;padding:0 14px;font-size:14px;font-weight:700;cursor:pointer}',
    '.gymeg-embed__send[disabled]{opacity:.55;cursor:default}',
    '@media (prefers-reduced-motion:reduce){.gymeg-embed__button{transition:none}}'
  ].join('');
  document.head.appendChild(style);

  var root = document.createElement('div');
  root.className = 'gymeg-embed';
  root.setAttribute('dir', ar ? 'rtl' : 'ltr');
  root.innerHTML =
    '<span class="gymeg-embed__caption">' + label + '</span>' +
    '<button type="button" class="gymeg-embed__button" aria-label="' + copy.open + '" aria-expanded="false">&#10022;</button>' +
    '<section class="gymeg-embed__panel" role="dialog" aria-modal="false" aria-label="' + copy.title + '" data-open="0">' +
      '<header class="gymeg-embed__head"><span>' + copy.title + '</span><button type="button" class="gymeg-embed__close" aria-label="' + copy.close + '">&#215;</button></header>' +
      '<div class="gymeg-embed__log" role="log" aria-live="polite"></div>' +
      '<form class="gymeg-embed__form"><input class="gymeg-embed__input" maxlength="300" placeholder="' + copy.placeholder + '" aria-label="' + copy.placeholder + '"><button type="submit" class="gymeg-embed__send">' + copy.send + '</button></form>' +
    '</section>';

  var button = root.querySelector('.gymeg-embed__button');
  var panel = root.querySelector('.gymeg-embed__panel');
  var log = root.querySelector('.gymeg-embed__log');
  var form = root.querySelector('.gymeg-embed__form');
  var input = root.querySelector('.gymeg-embed__input');
  var send = root.querySelector('.gymeg-embed__send');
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

  function toggle(open) {
    panel.setAttribute('data-open', open ? '1' : '0');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (!said) { say(copy.hello, 'assistant'); said = true; }
      input.focus();
    } else {
      button.focus();
    }
  }

  button.addEventListener('click', function () { toggle(panel.getAttribute('data-open') !== '1'); });
  root.querySelector('.gymeg-embed__close').addEventListener('click', function () { toggle(false); });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && panel.getAttribute('data-open') === '1') toggle(false); });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    input.value = '';
    say(text, 'visitor');
    send.disabled = true;
    var pending = say(copy.busy, 'assistant');
    fetch(origin + '/api/public-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, lang: lang })
    })
      .then(function (response) { return response.json().then(function (data) { return { ok: response.ok, data: data }; }); })
      .then(function (result) {
        pending.textContent = result.ok && result.data && result.data.reply ? result.data.reply : copy.failed;
        log.scrollTop = log.scrollHeight;
      })
      .catch(function () { pending.textContent = copy.failed; })
      .then(function () { send.disabled = false; input.focus(); });
  });

  (document.body || document.documentElement).appendChild(root);
})();
