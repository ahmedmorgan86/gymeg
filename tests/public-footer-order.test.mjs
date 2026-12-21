import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');

test('the public home page renders one footer, after the detailed-answers section', () => {
  const footers = site.match(/<PublicFooter en=\{en\}\/>/g) ?? [];
  assert.equal(footers.length, 1, 'exactly one footer');
  const answersAt = site.indexOf('<section className={styles.answers}');
  const footerAt = site.indexOf('<PublicFooter en={en}/>');
  assert.ok(answersAt > 0, 'the detailed-answers section is rendered');
  assert.ok(answersAt < footerAt, 'the detailed-answers section comes before the footer');
  const chrome = readFileSync(new URL('../app/public-chrome.tsx', import.meta.url), 'utf8');
  assert.ok(chrome.includes('<SiteBadge />'), 'the unified footer carries the site badge');
});

test('the detailed-answers list keeps page width and readable link colours in both themes', () => {
  assert.match(css, /\.answers\{[^}]*max-width:900px/, 'the answers section shares the page column');
  assert.match(css, /\.answerList a\{[^}]*color:var\(--landing-ink\)/, 'answer links use the theme ink colour');
  assert.doesNotMatch(css, /\.answerList a\{[^}]*color:var\(--purple\)/, 'answer links no longer use the fixed purple');
  assert.match(css, /\.answerList a:hover\{[^}]*var\(--landing-accent\)/, 'answer links accent on hover');
});

test('every public page installs the assistant button', () => {
  const pages = ['../app/public-site.tsx', '../app/features/features-site.tsx', '../app/pricing/pricing-site.tsx'];
  for (const path of pages) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /<PublicAssistantEmbed en=\{en\}/, `${path} renders the assistant button`);
  }
  const embed = readFileSync(new URL('../app/public-assistant-embed.tsx', import.meta.url), 'utf8');
  // The script URL carries the build id (?v=) so a new build is a new URL: a static file under
  // /embed/ would otherwise sit in a phone's cache for hours and a fix would look deployed while
  // nobody received it. The path itself is unchanged.
  assert.match(embed, /\/embed\/gymeg-assistant\.js\?v=\$\{version\}/, 'the embed loads the public script at a URL that carries the build');
  assert.match(embed, /data-lang=\{en \? 'en' : 'ar'\}/, 'the button follows the page language');
});
