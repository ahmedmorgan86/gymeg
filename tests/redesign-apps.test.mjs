import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('member home shows the membership ring on the control room panel',()=>{
  const dash=read('app/member/member-dashboard.tsx');
  assert.match(dash,/GoalRing/);
  assert.match(dash,/gx-member-term/);
  const css=read('app/member/member-design.css');
  assert.match(css,/\.gx-member-term\{[^}]*--gx-grad-soft/);
  assert.match(css,/prefers-reduced-motion:reduce\)\{\.member-mobile-app \.gx-member-term/);
});

test('android shells wear the purple night theme',()=>{
  for(const app of ['android','android-management']){
    const styles=read(`${app}/res/values/styles.xml`);
    assert.match(styles,/#0D0918/);
    assert.match(styles,/#7C3AED/);
    assert.doesNotMatch(styles,/windowLightStatusBar">true/);
    const main=read(app==='android'
      ?'android/src/com/gymos/members/MainActivity.java'
      :'android-management/src/com/gymos/management/MainActivity.java');
    assert.match(main,/Color\.rgb\(13,9,24\)/);
    assert.doesNotMatch(main,/Color\.rgb\(245,246,252\)/);
  }
});

test('windows splash uses the gx night background',()=>{
  const xaml=read('windows/MainWindow.xaml');
  assert.match(xaml,/Background="#0D0918"/);
  assert.doesNotMatch(xaml,/#12101C/);
});
