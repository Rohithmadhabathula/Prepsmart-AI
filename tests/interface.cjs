const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
 const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {}),headless:true,args:['--no-sandbox']});
 const errors=[]; const results=[];
 const base=process.env.PS_TEST_URL || 'http://127.0.0.1:8765';
 const previewDir=process.env.PS_SCREENSHOT_DIR;
 if(previewDir)fs.mkdirSync(previewDir,{recursive:true});
 const checkFit=async page=>{const sizes=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert(sizes.scroll<=sizes.viewport+1,JSON.stringify(sizes));return sizes};
 for (const width of [1440,1024,768,390,320]) {
   const page=await browser.newPage({viewport:{width,height:width<600?844:900}});
   page.on('pageerror',err=>errors.push(err.message));
   // UI smoke tests are deterministic and offline: no demo API keys or external paid calls.
   await page.route('**/*',route=>{const url=route.request().url(); if(url===base+'/api/auth/status')return route.fulfill({json:{mode:'demo'}}); if(url.startsWith(base+'/api/')) return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Offline UI test"}'}); if(!url.startsWith(base))return route.abort();return route.continue()});
   await page.goto(base,{waitUntil:'domcontentloaded'});
   await page.locator('#ps-landing').waitFor({state:'visible'});
   await page.locator('#ps-hero-title').waitFor();
   assert.equal(await page.locator('.ps-preview-grid>div').count(),6);
   results.push({width,landing:await checkFit(page)});
   if(previewDir && [1440,390].includes(width)){
     await page.screenshot({path:path.join(previewDir,'landing-'+width+'.png'),fullPage:true,animations:'disabled'});
     await page.screenshot({path:path.join(previewDir,'hero-'+width+'.png'),animations:'disabled'});
   }
   if(width<=768){
     await page.locator('.ps-menu-toggle').click();assert.equal(await page.locator('.ps-menu-toggle').getAttribute('aria-expanded'),'true');
     await page.locator('#ps-site-nav a').first().click();assert.equal(await page.locator('.ps-menu-toggle').getAttribute('aria-expanded'),'false');
   }
   await page.locator('#ps-faq details summary').nth(0).click();
   await page.locator('#ps-faq details summary').nth(1).click();
   assert.equal(await page.locator('#ps-faq details[open]').count(),2);
   await page.locator('#doom-launch').click();
   assert(await page.locator('#doom-panel').isVisible());
   await page.locator('#doom-input').fill('How do I practice a mock interview?');
   await page.locator('#doom-panel button[type=submit]').click();
   await page.waitForFunction(()=>document.querySelector('#doom-status').textContent.includes('Built-in guidance'));
   assert((await page.locator('#doom-messages').innerText()).includes('Voice Interview'));
   await page.locator('.doom-close').click();assert(!(await page.locator('#doom-panel').isVisible()));
   await page.locator('.ps-header-actions [data-ps-auth=register]').click();
   await page.locator('#reg-name').fill('Test Student');
   await page.locator('#reg-email').fill('interface-test@example.com');
   await page.locator('#reg-age').fill('20');await page.locator('#reg-education').selectOption('undergraduate');
   await page.locator('#reg-password').fill('TestOnlyPassword123');
   await page.locator('#form-register button[type=submit]').click();
   await page.locator('#view-dashboard').waitFor({state:'visible'});
   assert(!(await page.locator('#ps-landing').isVisible()));
   assert.equal(await page.locator('#dash-greeting-name').textContent(),'Test');
   results[results.length-1].dashboard=await checkFit(page);
   if(previewDir&&[1440,390].includes(width))await page.screenshot({path:path.join(previewDir,'dashboard-'+width+'.png'),animations:'disabled'});
   for(const view of ['ppt','interview','gd','jam','resume','jobs']){
      await page.evaluate(v=>navigateTo(v),view);
      assert(await page.locator('#view-'+view).isVisible(),view);
      results[results.length-1][view]=await checkFit(page);
   }
   await page.evaluate(()=>handleLogout());
   await page.locator('#ps-landing').waitFor({state:'visible'});
   await page.locator('.ps-header-actions [data-ps-auth=login]').click();
   assert.equal(await page.locator('#login-email').inputValue(),'');
   assert.equal(await page.locator('#login-password').inputValue(),'');
   await page.locator('#login-email').fill('interface-test@example.com');await page.locator('#login-password').fill('TestOnlyPassword123');
   await page.locator('#form-login button[type=submit]').click();await page.locator('#view-dashboard').waitFor({state:'visible'});
   await page.close();
 }
 assert.deepEqual(errors,[],'Unexpected JS errors');
 console.log(JSON.stringify(results,null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
