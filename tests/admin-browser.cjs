const { chromium }=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox']});
 const base=process.env.PS_TEST_URL||'http://127.0.0.1:8767';
 try{
 for(const width of [1440,768,390,320]){
  const page=await browser.newPage({viewport:{width,height:800}});
  let requests=0,active=true;
  const admin={id:'admin-test',name:'Test Admin',email:'admin@example.test',domain:'Administrator',role:'admin',profile:{}};
  await page.route('**/*',async r=>{
   const url=r.request().url();
   if(!url.startsWith(base))return r.abort();
   if(url===base+'/api/auth/status')return r.fulfill({json:{mode:'server'}});
   if(url===base+'/api/auth/session')return r.fulfill({json:{user:admin}});
   if(url===base+'/api/admin/users'){requests++;return r.fulfill({json:{users:[{...admin,active:true},{id:'regular',name:'Test Student',email:'very-long-user-address-for-testing@example.test',role:'user',active}]}});}
   if(url===base+'/api/admin/users/status'){active=r.request().postDataJSON().active;return r.fulfill({json:{ok:true}});}
   if(url.startsWith(base+'/api/'))return r.fulfill({status:503,json:{error:'offline test'}});
   return r.continue();
  });
  await page.goto(base);
  await page.locator('#view-dashboard').waitFor({state:'visible'});
  await page.locator('#user-pill').click();
  await page.locator('#ps-admin-button').click();
  const dialog=page.locator('#ps-admin-dialog');
  await dialog.waitFor({state:'visible'});
  await page.getByText('2 accounts',{exact:true}).waitFor();
  const sizes=await dialog.evaluate(d=>{const b=d.getBoundingClientRect(),s=getComputedStyle(document.getElementById('ps-admin-refresh'));return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,x:innerWidth,y:innerHeight,fg:s.color,bg:s.backgroundColor};});
  assert(Math.abs(sizes.left-(sizes.x-sizes.right))<2,JSON.stringify(sizes));
  assert(Math.abs(sizes.top-(sizes.y-sizes.bottom))<2,JSON.stringify(sizes));
  assert(sizes.left>=0&&sizes.top>=0&&sizes.right<=sizes.x&&sizes.bottom<=sizes.y);
  assert.equal(sizes.fg,'rgb(30, 41, 59)');assert.equal(sizes.bg,'rgb(255, 255, 255)');
  await page.locator('#ps-admin-refresh').click();await page.waitForFunction(()=>document.getElementById('ps-admin-status').textContent==='2 accounts');assert(requests>=2);
  await page.getByRole('button',{name:'Disable',exact:true}).scrollIntoViewIfNeeded();
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Disable',exact:true}).click();
  await page.getByRole('button',{name:'Enable',exact:true}).waitFor();
  await page.getByRole('button',{name:'Enable',exact:true}).click();
  await page.getByRole('button',{name:'Disable',exact:true}).waitFor();
  await page.locator('#ps-admin-close').click();assert(!(await dialog.isVisible()));
  await page.close();console.log('PASS: admin dashboard at '+width+'px (centre, buttons, refresh, enable/disable, close)');
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
