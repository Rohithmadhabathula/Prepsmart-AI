/* Auth mode integration with the existing form controller, simulated transport. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../auth-ui.js'),'utf8');
async function run(mode){
 const nodes=new Map();const element=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,style:{},value:'',addEventListener(){},replaceChildren(){},append(){},prepend(){},before(){},setAttribute(){},dataset:{},querySelector:()=>element('query'),querySelectorAll:()=>[],classList:{contains:()=>false},close(){}});return nodes.get(id);};
 const events=[],calls=[];const user={id:'abc',email:'user@example.test',name:'Real User',domain:'CSE',role:'user',profile:{}};
 const AppState={currentUser:null};let legacy=0;
 const c={console,AbortController,setTimeout,clearTimeout,AppState,document:{head:element('head'),getElementById:element,querySelector:()=>element('submit'),createElement:()=>element('new')},window:{},
   checkSavedSession(){legacy++},submitLogin(){legacy++},submitRegister(){legacy++},handleLogout(){legacy++},quickLoginAs(){legacy++},saveProfileSettings(){legacy++},updateAccountPassword(){legacy++},getOrCreateUserData(){legacy++},
   updateNavUserPill(){},applyUserDataToUI:p=>events.push(p),navigateTo:v=>events.push(v),showAuthAlert:t=>events.push(t),showToast(){},closeProfileSettingsModal(){},
   fetch:async(url,opts)=>{calls.push({url,opts});if(url.endsWith('status'))return {ok:true,json:async()=>({mode})};if(url.endsWith('session'))return {ok:false,status:401,json:async()=>({error:'sign in'})};if(url.endsWith('login'))return {ok:true,json:async()=>({user})};return {ok:true,json:async()=>({ok:true})};}};
 vm.createContext(c);vm.runInContext(src,c);
 await c.checkSavedSession();
 if(mode==='demo'){assert.equal(legacy,1);await c.submitLogin();assert.equal(legacy,2);return;}
 assert.equal(legacy,0);assert.equal(AppState.currentUser,null);
 element('login-email').value=user.email;element('login-password').value='Password test 123';
 await c.submitLogin();assert.equal(AppState.currentUser.id,'abc');assert.equal(element('login-password').value,'');
 assert.equal(element('ps-admin-button').hidden,true);assert.equal(c.getOrCreateUserData().executiveResume.phone,'');
 assert.equal(calls.find(x=>x.url.endsWith('login')).opts.credentials,'same-origin');
 await c.handleLogout();assert.equal(AppState.currentUser,null);assert.equal(legacy,0);
}
(async()=>{await run('demo');await run('server');console.log('PASS: auth UI mode, server login, empty profile, logout, demo compatibility');})().catch(e=>{console.error(e);process.exit(1);});
