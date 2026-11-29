import assert from 'node:assert/strict';

const base=(process.env.SMOKE_BASE_URL||'http://127.0.0.1:3000').replace(/\/$/,'');
const pages=[
  {path:'/',lang:'ar',dir:'rtl',text:'برنامج إدارة الجيم والنوادي الرياضية'},
  {path:'/en/about',lang:'en',dir:'ltr',text:'Gym management software for your entire club.'},
  {path:'/demo?lang=en',lang:'en',dir:'ltr',text:'Try GymEG free for 30 days'},
  {path:'/demo',lang:'ar',dir:'rtl',text:'جرّب GymEG لمدة ٣٠ يومًا مجانًا'},
  {path:'/terms',lang:'ar',dir:'rtl'},
  {path:'/privacy',lang:'ar',dir:'rtl'},
  {path:'/sign-in',lang:'ar',dir:'rtl'},
  {path:'/member-preview',lang:'ar',dir:'rtl'},
];

let failures=0;
for(const page of pages){
  try{
    const response=await fetch(base+page.path,{headers:{'User-Agent':'GymEG-smoke'}});
    const html=await response.text();
    assert.equal(response.status,200,`status ${response.status}`);
    assert.match(html,new RegExp(`<html[^>]*lang="${page.lang}"[^>]*dir="${page.dir}"`),'html lang/dir');
    if(page.text)assert.ok(html.includes(page.text),`missing text: ${page.text}`);
    console.log(`PASS ${page.path}`);
  }catch(error){
    failures++;
    console.error(`FAIL ${page.path}: ${error instanceof Error?error.message:String(error)}`);
  }
}
if(failures){
  console.error(`${failures} public smoke checks failed against ${base}`);
  process.exit(1);
}
console.log(`All ${pages.length} public smoke checks passed against ${base}`);
