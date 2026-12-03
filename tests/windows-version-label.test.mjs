import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const host=readFileSync(new URL('../windows/MainWindow.xaml.cs',import.meta.url),'utf8');
const project=readFileSync(new URL('../windows/GymOS.Windows.csproj',import.meta.url),'utf8');
const release=readFileSync(new URL('../app/lib/windows-release.ts',import.meta.url),'utf8');
test('the version the Windows app reports to the workspace comes from the built assembly, not a hand-edited string',()=>{
 assert.doesNotMatch(host,/version="\d+\.\d+\.\d+"/);
 assert.match(host,/static readonly string AppVersion=ResolveAppVersion\(\);/);
 assert.match(host,/AssemblyInformationalVersionAttribute/);
 assert.match(host,/version=AppVersion/);
});
test('the version the app reports and the download candidate follow the same source project version',()=>{
 const source=/<Version>([^<]+)<\/Version>/.exec(project)?.[1];
 const candidate=/windowsSourceVersion='([^']+)'/.exec(release)?.[1];
 assert.ok(source,'Windows project version is missing');
 assert.equal(candidate,source);
});
