import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const shots=[
 ['/sign-in?register=1','srv-signup-ar',1280,700],
 ['/sign-in?register=1','srv-signup-ar',1440,900],
 ['/sign-in?register=1&lang=en','srv-signup-en',1280,700],
 ['/sign-in?register=1&lang=en','srv-signup-en',1440,900],
 ['/','srv-home-ar',1280,700],
 ['/','srv-home-ar',1440,900],
 ['/en','srv-home-en',1280,700],
 ['/en','srv-home-en',1440,900],
];
for (const [u,n,w,h] of shots) {
  const p=await b.newPage({viewport:{width:w,height:h}});
  try {
    await p.goto('https://gymeg.com'+u,{waitUntil:'domcontentloaded',timeout:60000});
    await p.waitForTimeout(2500);
    const m=await p.evaluate(()=>{
      const panel=document.querySelector('[class*=panelShots] img:not([class*=panelPhone])');
      const screen=document.querySelector('[class*=laptopScreen] img');
      const r=e=>e?{nw:e.naturalWidth,nh:e.naturalHeight,w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)}:null;
      return {panel:r(panel),screen:r(screen)};
    });
    await p.screenshot({path:`/downloads/${n}-${w}x${h}.png`});
    console.log(n,w+'x'+h,JSON.stringify(m));
  } catch(e) { console.log(n,'ERR',e.message.slice(0,80)); }
  await p.close();
}
await b.close();
