import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const host=readFileSync(new URL('../windows/MainWindow.xaml.cs',import.meta.url),'utf8');
const alerts=readFileSync(new URL('../app/lib/platform-alerts.ts',import.meta.url),'utf8');
test('page alerts reach the tray as a real Windows toast with bounded text, and clicking restores the window',()=>{
 assert.match(alerts,/action:\s*'notification',\s*title,\s*body/);
 assert.match(host,/case "notification":\{var toastTitle/);
 assert.match(host,/ShowBalloonTip\(10000/);
 assert.match(host,/title\.Length>60\?title\[\.\.60\]/);assert.match(host,/body\.Length>200\?body\[\.\.200\]/);
 assert.match(host,/BalloonTipClicked\+=ToastClicked/);
 assert.match(host,/ForceExit&&TrayIcon!=null\)\{ev\.Cancel=true/);
});
