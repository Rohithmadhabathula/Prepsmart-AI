const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../avatar-stream.js'),'utf8');
(async()=>{
 let pending=[],serverMode='server';
 const window={addEventListener(){},PrepServerAuth:{mode:()=>serverMode},PrepAIConfig:{getAvatarKeys:()=>({did_api_key:'local-demo-only'})}};
 const c={window,console,fetch:()=>new Promise(resolve=>pending.push(resolve))};
 vm.createContext(c);vm.runInContext(src,c);
 const a=window.PrepAvatar;
 assert.equal(a.hasVideoProvider(),false,'Hosted account must not use browser key');
 const refreshed=a.refreshConfig();
 pending[1]({ok:true,json:async()=>({hasDidApiKey:true})});await refreshed;
 pending[0]({ok:false});await new Promise(r=>setImmediate(r));
 assert.equal(a.hasVideoProvider(),true,'Unauthenticated stale request must not overwrite signed-in config');
 assert.equal(a.getEngineLabel(),'D-ID Talks HD Video');
 const r=a.refreshConfig();a.clearConfig();pending[2]({ok:true,json:async()=>({hasDidApiKey:true})});await r;
 assert.equal(a.hasVideoProvider(),false,'Sign-out must clear stale config');
 console.log('PASS: secure avatar settings refresh, stale request, browser key isolation, logout');
})().catch(e=>{console.error(e);process.exit(1)});
