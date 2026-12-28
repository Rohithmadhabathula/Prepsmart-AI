/* Deterministic module-controller integration tests. No external calls or paid services. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function dom() {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {id,hidden:false,value:'',textContent:'',innerText:'',style:{},children:[],files:[],
      classList:{toggle(){},add(){},remove(){},contains(){return false}},
      add(){},addEventListener(){},setAttribute(){},replaceChildren(){this.children=[]},append(...args){this.children.push(...args)},
      querySelector(){return node('query')},querySelectorAll(){return []},scrollIntoView(){},focus(){}});
    return nodes.get(id);
  };
  return {node,document:{getElementById:node,querySelector:()=>node('query'),querySelectorAll:()=>[],createElement:tag=>node(Symbol(tag)),addEventListener(){}}};
}
const base = extra => ({console,AbortController,Date,Math,JSON,performance:{now:()=>10000},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},localStorage:{getItem:()=>null,setItem(){}},...extra});
const response = (body,ok=true) => ({ok,json:async()=>body});
function extract(src,start,end){const a=src.indexOf(start);const b=src.indexOf(end,a+start.length);assert(a>=0&&b>a);return src.slice(a,b);}
function visibleTree(markup) {
  const stack=[], ids=new Map(), voidTags=new Set(['input','br','img','hr','meta','link','source','wbr','area','base','col','embed','param','track']);
  for(const m of markup.matchAll(/<\/?([a-z][\w-]*)\b[^>]*>/gi)){
    const tag=m[1].toLowerCase(),token=m[0];
    if(token.startsWith('</')) {const n=stack.map(x=>x.tag).lastIndexOf(tag);if(n>=0)stack.splice(n);continue;}
    const id=token.match(/\bid="([^"]+)"/)?.[1];
    if(id)ids.set(id,stack.map(x=>x.id).filter(Boolean));
    if(!voidTags.has(tag)&&!token.endsWith('/>'))stack.push({tag,id});
  }
  return ids;
}
async function interview(){
 const src=read('interview-upgrade.js'), markup=extract(src,'root.innerHTML = `','`;').slice('root.innerHTML = `'.length), tree=visibleTree(markup);
 assert(tree.has('iv-results'));assert(!tree.get('iv-results').includes('iv-arena'),'results must not be hidden by the finished arena');
 const {node,document}=dom();let stopped=0,reportCalls=0,fail=false;
 const ctx=base({document,Option:function(){},AppState:{currentUser:{email:'test@example.test'},isInterviewActive:true},navigateTo(){},endVoiceInterview(){},startVoiceInterview(){},speechSynthesis:{cancel(){}},pptSummarize:()=>({}),pptDeliveryFeedback:()=>'Delivery unavailable',pptPercentile:()=>0,
  fetch:async()=>{reportCalls++;return fail?response({error:'Offline'},false):response({score:82,feedback:'Practice examples.'})}});
 ctx.window={addEventListener(){},PrepAvatar:{cancel(){}},PrepProgress:{add(){throw Error('storage failure')}}};
 const instrumented=src.replace(/\}\)\(\);\s*$/, 'globalThis.test={finish,submit,next,setSession:s=>{session=s}};})();');
 vm.createContext(ctx);vm.runInContext(instrumented,ctx);
 const make=(turns=[])=>({phase:'listening',question:'Explain a stack',turns,answerStart:5000,answerSeconds:5,interim:'',final:'',branch:'CSE',type:'technical',pressure:'medium',size:2,maxQuestions:3,deadline:Date.now()+10000,startedAt:Date.now()-5000,gaze:[],posture:[],metrics:{},controller:new AbortController(),stream:{getTracks:()=>[{stop(){stopped++}}]}});
 const answer={question:'Earlier question',answer:'An earlier response',seconds:4,outcome:'answered'};
 let s=make([answer,answer]);ctx.test.setSession(s);node('iv-typed').value='A stack is last in first out.';
 ctx.test.submit(s,'answered');await flush();await flush();
 assert.equal(s.turns.length,3);assert.equal(node('iv-arena').hidden,true);assert.equal(node('iv-setup').hidden,true);assert.equal(node('iv-results').hidden,false);
 assert.match(node('iv-local').textContent,/last in first out/);assert.match(node('iv-ai').textContent,/82\/100/);assert.equal(stopped,1);
 node('iv-restart').onclick();assert.equal(node('iv-setup').hidden,false);assert.equal(node('iv-results').hidden,true);
 // Provider and progress failures must never hide the captured answers.
 fail=true;s=make();ctx.test.setSession(s);node('iv-typed').value='My answer';await ctx.test.finish(s,'Interview ended by user');assert.match(node('iv-local').textContent,/My answer/);assert.match(node('iv-ai').textContent,/unavailable/i);assert.equal(node('iv-results').hidden,false);
 s=make();ctx.test.setSession(s);node('iv-typed').value='';await ctx.test.finish(s,'Interview ended by user');assert.match(node('iv-ai').textContent,/no answers captured/i);assert.equal(reportCalls,2);
 console.log('PASS interview: result ancestry, last answer, early finish, provider failure, no answer, restart, progress failure, media cleanup');
}
async function jobs(){
 const src=read('jobs-upgrade.js'),{node}=dom(),pending=[],banners=[];
 const c=base({$:node,AppState:{},window:{},collectCandidateSkills:()=>[],renderBanner:s=>banners.push(s),applyLocalFilters(){},fetch:()=>new Promise(resolve=>pending.push(resolve))});
 vm.createContext(c);vm.runInContext('let liveFetchController=null,hasFetchedOnce=false,lastSources=[],lastPortalLinks={},lastSyncedAt="";'+extract(src,'    async function fetchLiveJobs','    let accountGeneration'),c);
 const first=c.fetchLiveJobs(true),second=c.fetchLiveJobs(true);
 pending[1](response({jobs:[{title:'Newest result'}]}));await second;
 pending[0](response({jobs:[{title:'Stale result'}]}));await first;
 assert.equal(c.AppState.jobsList[0].title,'Newest result');
 const third=c.fetchLiveJobs(true);pending[2](response({error:'Provider offline'},false));await third;
 assert.match(banners.at(-1),/Provider offline/);
 console.log('PASS jobs: out-of-order refresh, provider failure');
}
async function resume(){
 const src=read('resume-upgrade.js'),{node,document}=dom();let status='';
 node('rm-diff').querySelectorAll=()=>[{dataset:{edit:'0'}}];node('rm-applied-changes').hidden=true;
 const c=base({$:node,document,valid:()=>true,status:s=>status=s,cancelProposals(){},resetTailor(){},draw(){},window:{}});
 vm.createContext(c);vm.runInContext('let rows=[{kind:"text",text:"Original summary"}],pending=[{index:0,text:"Updated summary"}],aiAccepted=0;'+extract(src,'    function accept()','    function exportReady()')+';globalThis.getRows=()=>rows;',c);
 c.accept();assert.equal(c.getRows()[0].text,'Updated summary');assert.match(node('rm-applied-changes').children.at(-1).textContent,/Before: Original summary\nAfter: Updated summary/);assert.match(status,/applied/);
 console.log('PASS resume: accepted change reaches draft and audit');
}
async function jam(){
 const src=read('app.js'),{node,document}=dom();let stopped=0;
 const c=base({document,window:{},AppState:{isJAMActive:true},resetJAMCloud(){},stopJAMSpeechRecognition(){},jamSelectedTopic:'Test',jamFinalTranscript:'',jamWebcamStream:{getTracks:()=>[{stop(){stopped++}}]}});
 vm.createContext(c);vm.runInContext(extract(src,'function finishJAMChallenge()','function cancelJAMChallenge()'),c);
 node('jam-filler-count').innerText='0';node('jam-word-count').innerText='0';c.finishJAMChallenge();
 assert.equal(node('jam-evaluation-box').style.display,'block');assert.equal(node('jam-res-score').innerText,'No speech');assert.equal(stopped,1);assert.match(node('jam-res-comment').innerText,/No speech was captured/);
 c.AppState.isJAMActive=true;c.jamSelectedTopic='Test 2';node('jam-filler-count').innerText='3';node('jam-word-count').innerText='50';c.finishJAMChallenge();assert.match(node('jam-res-pauses').innerText,/3 Fillers/);
 console.log('PASS JAM: zero speech, filler result, media release');
}
async function ppt(){
 const src=read('ppt-upgrade.js'),{node}=dom();let cancelled=false;
 const deck={title:'Demo',slides:[{title:'Slide',bullets:['One']}]};
 const m={ready:true,deck,idx:0,records:[],user:'test@example.test',start:Date.now()-5000,metrics:{}};
 const c=base({pptMock:m,pptEl:node,AppState:{currentDeck:deck,currentUser:{email:m.user}},pptSummarize:()=>({}),pptDeliveryFeedback:()=>'No camera measurements',pptDeliveryComparison:()=>({current:{},text:''}),pptGetAIConfig:()=>({}),window:{PrepProgress:{add(){throw Error('storage')}}},renderCurrentSlide(){},showToast(){},pptRequest:async()=>{throw Error('Offline')}});
 c.pptMockCancel=()=>{cancelled=true;c.pptMock=null};
 vm.createContext(c);vm.runInContext(extract(src,'async function pptMockNext()','const pptOldSample'),c);
 node('ppt-transcript').value='My slide explanation';await c.pptMockNext();
 assert(cancelled);assert.equal(m.records[0].transcript,'My slide explanation');assert.match(node('ppt-results').textContent,/AI content evaluation unavailable/);assert.match(node('ppt-results').textContent,/DELIVERY ANALYSIS/);assert.match(node('ppt-results').textContent,/My slide explanation/);
 console.log('PASS PPT: final slide, preserved delivery with provider and progress failure');
}
async function gd(){
 const src=read('gd-upgrade.js'),{node}=dom();const c=base({$:node,window:{PrepProgress:{add(){throw Error('Storage')}}},status(){},formatTime:()=> '00:30',alive:()=>true,capture(){},cleanup(){},request:async()=>{throw Error('Offline')}});
 vm.createContext(c);vm.runInContext('let gen=0,reportController;'+extract(src,'function localReport(','\nfunction cleanup(')+extract(src,'async function finish(','\nconst cloudButton'),c);
 const x={phase:'peer',topic:'AI',start:Date.now()-30000,history:[{speaker:'user',text:'My argument',mode:'typed'}],spokenSeconds:0};
 await c.finish(x,'Discussion complete');assert.equal(node('gd-report').hidden,false);assert.match(node('gd-local-report').textContent,/My argument/);assert.match(node('gd-ai-report').textContent,/Offline/);
 console.log('PASS GD: visible report, actual contribution, provider failure');
}
async function doom(){
 const src=read('doom.js'),{node}=dom(),messages=[];
 const c=base({persist(){},currentOwner:()=> 'a',reset(){},add:(role,msg)=>messages.push({role,msg}),input:node('input'),send:node('send'),status:node('status'),window:{},fetch:async()=>response({error:'Offline'},false)});
 vm.createContext(c);vm.runInContext('let owner="a",generation=0,history=[],busy=false,controller=null;'+extract(src,'    const guide = [','    launch.addEventListener'),c);
 await c.ask('GATE 2027 syllabus');assert.match(messages.at(-1).msg,/cannot verify/i);assert.equal(c.send.disabled,false);
 console.log('PASS Doom: unavailable current academic facts reported honestly');
}
(async()=>{for(const test of [interview,gd,jam,ppt,resume,jobs,doom])await test();console.log('PASS: 7 simulated module workflow suites');})().catch(e=>{console.error(e);process.exitCode=1});
