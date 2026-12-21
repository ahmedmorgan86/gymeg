// The sign-in card carried the dark theme's muted text on a light card: #B2A9C5 on #FCFCFE, which
// is 2.19:1 for the forgot-password link and 1.92:1 for the terms line at 11px. The two tokens were
// resolving from different rules. This pins the pair to one source per theme and pins the three
// ratios that failed, so a later palette edit cannot quietly put them back under 4.5.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/sign-in/login.module.css',import.meta.url),'utf8');
const lin=(c)=>{c/=255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4};
const L=(hex)=>{const h=hex.replace('#','');const [r,g,b]=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));return 0.2126*lin(r)+0.7152*lin(g)+0.0722*lin(b)};
const ratio=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
const over=(fg,bg,a)=>{const f=fg.replace('#',''),b=bg.replace('#','');return '#'+[0,2,4].map(i=>Math.round(parseInt(f.slice(i,i+2),16)*a+parseInt(b.slice(i,i+2),16)*(1-a)).toString(16).padStart(2,'0')).join('')};
const tokens=(mode)=>{const m=css.match(new RegExp(`\\.shell\\[data-color-mode=${mode}\\]\\{([^}]*)\\}`));assert.ok(m,`the ${mode} token pair is defined on the shell`);const out={};for(const d of m[1].split(';')){const [k,v]=d.split(':');if(k&&v)out[k.trim()]=v.trim()}return out};

const THEMES={
  light:{panel:'#FCFCFE',text:'#21172F',muted:'#675B77',ink:'#242338'},
  dark:{panel:'#1B1729',text:'#F5F3FF',muted:'#B2A9C5',ink:'#F5F3FF'},
};

test('the card and its text come from one theme, not two',()=>{
  for(const mode of ['light','dark']){
    const t=tokens(mode);
    const expectedPanel=mode==='light'?'var(--paper)':'#1B1729';
    assert.equal(t['--pt-panel'],expectedPanel,`${mode}: panel is pinned with the text`);
    assert.equal(t['--pt-muted'],THEMES[mode].muted,`${mode}: muted is pinned with the panel`);
    assert.equal(t['--pt-text'],THEMES[mode].text,`${mode}: text is pinned with them`);
  }
});

test('every link and the terms line clear 4.5 in both themes',()=>{
  for(const mode of ['light','dark']){
    const t=tokens(mode),panel=THEMES[mode].panel,muted=THEMES[mode].muted;
    assert.ok(ratio(muted,panel)>=4.5,`${mode}: links ${ratio(muted,panel).toFixed(2)}:1`);
  }
});

test('the terms line carries no opacity of its own',()=>{
  const rule=css.match(/\.legal\{([^}]*)\}/)?.[1]??'';
  assert.doesNotMatch(rule,/opacity/,'.legal does not fade the muted colour it inherits');
});

test('the unchecked entry tab clears 4.5 on its own strip',()=>{
  for(const mode of ['light','dark']){
    const t=tokens(mode),strip=over(THEMES[mode].ink,THEMES[mode].panel,0.2);
    assert.ok(ratio(t['--pt-text'],strip)>=4.5,`${mode}: tab label ${ratio(t['--pt-text'],strip).toFixed(2)}:1 on ${strip}`);
  }
});

test('the failed pair is recorded as failing, so the numbers are not folklore',()=>{
  assert.ok(ratio('#B2A9C5','#FCFCFE')<2.5,'the old light-card/dark-text pair was under 2.5');
  assert.ok(ratio(over('#B2A9C5','#FCFCFE',0.85),'#FCFCFE')<2,'and with opacity .85 it was under 2');
});
