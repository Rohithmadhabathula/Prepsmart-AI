/* A separate practice copy leaves both the source file and the generator draft alone. */
(() => {
    'use strict';
    const $=id=>document.getElementById(id);
    const view=$('view-ppt'), chooser=$('deck-file'), index=$('deck-index');
    const guide=$('deck-guide'), ai=$('deck-ai'), status=$('deck-status');
    let uploadMode=false, imported=null, draft=null, reading=null, coaching=null;
    const excerpt=(s,n=130)=>s.length>n?s.slice(0,n-1).trim()+'…':s;
    const words=s=>s.trim().split(/\s+/).filter(Boolean).length;

    function analyse(row,i,total){
        const [heading='', ...bullets]=row.lines;
        const original=row.notes.trim(), title=excerpt(heading,160)||'Slide '+(i+1);
        if(heading.length>160)bullets.unshift(heading);
        const cue=excerpt(bullets[0]||original||heading);
        const count=words(row.lines.join(' '));
        const number=bullets.find(line=>/\d/.test(line));
        let tip='Use one familiar example to make the main point concrete.';
        if(count>55 || bullets.length>5) tip='This slide is dense. Choose two points, explain the first and pause before the second.';
        else if(number) tip='Explain what the number measures and why it matters in “'+excerpt(number,92)+'”.';
        else if(!bullets.length) tip='Give a one-sentence overview, then explain why your audience should care.';
        const action=i===0?'Open by telling the audience why this matters':i===total-1?'Close by restating the main idea':'Explain the main idea in your own words';
        const prompt=cue?action+' — “'+cue+'”.'+(bullets[1]?' Then connect it to “'+excerpt(bullets[1])+'”.':''):'Describe the visual before you practise.';
        return {
            title, bullets, original, stage:'Slide '+(i+1), count, missing:!cue,
            takeaway:cue||'No readable text. Add a description below.',
            notes:original||prompt, tip, image:'',
            question:number?'What does “'+excerpt(number,95)+'” tell us?':'Why is “'+excerpt(title,90)+'” important?',
            answer:cue?'Start with “'+cue+'” and explain one consequence.':'Describe the main point of the visual.'
        };
    }
    function cancelRequests(){
        reading?.abort(); coaching?.abort(); reading=null; coaching=null;
    }
    function resetTraining(){
        stopAllSpeech(); pptCoaching=false;
        $('ppt-results').textContent=$('ppt-coach-status').textContent=$('ppt-transcript').value='';
    }
    function useMode(upload) {
        if (pptMock || upload===uploadMode) return;
        if (upload && $('btn-generate-ppt').disabled) {
            showToast('Wait for your new deck to finish first.','info');return;
        }
        cancelRequests();resetTraining();
        if(upload) draft={deck:AppState.currentDeck,idx:AppState.currentSlideIdx};
        uploadMode=upload;
        view.classList.toggle('deck-uploading',upload);
        $('deck-import').hidden=!upload;
        $('deck-builder').hidden=upload;
        $('deck-create').setAttribute('aria-pressed',String(!upload));
        $('deck-upload').setAttribute('aria-pressed',String(upload));
        AppState.currentDeck=upload?imported:draft?.deck;
        AppState.currentSlideIdx=upload?Number(index.value||0):draft?.idx||0;
        if(!upload) {draft=null;status.textContent='';}
        if(AppState.currentDeck) renderCurrentSlide();
        else guide.hidden=true;
    }
    function display(deck,i,mock) {
        if(!deck.imported || mock){
            guide.hidden=true;
            return;
        }
        const s=deck.slides[i], next=deck.slides[i+1];
        index.value=String(i);
        guide.hidden=false;
        $('deck-focus').textContent='Slide '+(i+1)+' · '+(s.coach?'AI coaching':'Practice guide');
        $('deck-manual').hidden=!s.missing;
        $('deck-description').value='';
        $('deck-advice').textContent=s.missing?'This slide has no readable text. Add your own explanation to prepare it.':s.coach?.tip||s.tip;
        $('deck-bridge').textContent=s.missing?'':s.coach?.transition||
            (next?'Next, explain how this connects to “'+excerpt(next.title,95)+'”.':'Finish with one thing you want the audience to remember.');
        $('deck-question').textContent=s.coach?.question||s.question;
        $('deck-answer').open=false;
        $('deck-answer').querySelector('p').textContent=s.coach?.answer||s.answer;
        ai.disabled=s.missing || s.busy;
        ai.textContent=s.busy?'Preparing…':s.error?'Retry AI coaching':s.coach?'Refresh AI coaching':'Get AI coaching for this slide';
        ai.setAttribute('aria-busy',String(!!s.busy));
        $('deck-ai-status').setAttribute('role','status');
        $('deck-ai-status').textContent=s.busy?'Analyzing slide content and preparing your speaking guide…':s.error||(s.coach?'AI coaching ready. Review your speaker notes and practice question.':'');
    }
    function outline() {
        index.replaceChildren(...imported.slides.map((s,i)=>new Option((i+1)+'. '+excerpt(s.title,55),i)));
        const blank=imported.slides.filter(s=>s.missing).length;
        const dense=imported.slides.filter(s=>s.count>55||s.bullets.length>5).length;
        $('deck-summary').textContent=['Slides '+imported.slides.length,'Text-heavy '+dense,'Missing text '+blank].join(' · ');
        $('deck-outline').hidden=false;
        view.classList.add('deck-loaded');
    }
    chooser.onclick=()=>{chooser.value='';};
    chooser.onchange=async()=>{
        const file=chooser.files[0];
        if(!file || !uploadMode || pptMock) return;
        cancelRequests();
        const controller=reading=new AbortController();
        status.textContent='Reading your slides…';
        try{
            const rows=await window.readPracticeDeck(file,controller.signal);
            if(controller!==reading || pptMock) return;
            const slides=rows.map((r,i)=>analyse(r,i,rows.length));
            resetTraining();
            imported={imported:true,title:file.name.replace(/\.pptx?$/i,''),badge:slides.length+' slides · Practice copy',slides};
            AppState.currentDeck=imported;AppState.currentSlideIdx=0;
            outline();renderCurrentSlide();
            status.textContent='Ready · '+file.name;
            if(matchMedia('(max-width:1200px)').matches)$('deck-summary').scrollIntoView({block:'center'});
        }catch(e){
            if(controller===reading)status.textContent=(e.message||'Could not load that PowerPoint.')+(imported?' Your previous deck is still open.':'');
        }finally{if(controller===reading)reading=null;}
    };
    $('deck-add').onclick=()=>{
        const text=$('deck-description').value.trim();
        if(!text || !imported)return;
        const i=AppState.currentSlideIdx;
        imported.slides[i]=analyse({lines:['Slide '+(i+1),text],notes:''},i,imported.slides.length);
        outline();renderCurrentSlide();
    };
    index.onchange=()=>{
        if(!imported || pptMock)return;
        stopAllSpeech();AppState.currentSlideIdx=Number(index.value);renderCurrentSlide();
        if(pptCoaching)speakCurrentSlideNotes();
    };
    ai.onclick=async()=>{
        if(!imported || pptMock)return;
        const deck=imported,i=AppState.currentSlideIdx,s=deck.slides[i];
        if(s.missing || s.busy)return;
        coaching?.abort();
        const controller=coaching=new AbortController();
        let timedOut=false;
        const timer=setTimeout(()=>{timedOut=true;controller.abort();},45000);
        s.busy=true;s.error='';display(imported,i,false);
        try{
            const response=await fetch('/api/ppt/prepare',{
                method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
                body:JSON.stringify({title:s.title,text:(s.bullets.join('\n')||s.original||s.title).slice(0,4500),notes:s.original.slice(0,2000),
                    next_title:deck.slides[i+1]?.title||'',ai_config:pptGetAIConfig()})
            });
            let data;
            try{data=await response.json();}catch(_){throw Error('Coaching service returned an invalid response (HTTP '+response.status+').');}
            if(!response.ok)throw Error(typeof data?.error==='string'?data.error:'Coaching request failed (HTTP '+response.status+').');
            if(!data || !['script','question','answer','tip','transition'].every(k=>typeof data[k]==='string'&&data[k].trim()))throw Error('AI returned an incomplete coaching guide.');
            if(coaching===controller && imported===deck){s.coach=data;s.notes=data.script;}
        }catch(e){if(coaching===controller && imported===deck)s.error=(timedOut?'AI coaching timed out.':e.message||'AI coaching unavailable.')+' Retry or use the local slide guide.';}
        finally{
            clearTimeout(timer);s.busy=false;
            if(coaching===controller)coaching=null;
            if(imported && AppState.currentDeck===imported && imported.slides[AppState.currentSlideIdx]===s && !pptMock)renderCurrentSlide();
        }
    };
    function remove(){
        cancelRequests();
        imported=null;index.replaceChildren();chooser.value='';status.textContent='';
        $('deck-outline').hidden=guide.hidden=true;
        view.classList.remove('deck-loaded');
        for(const id of ['deck-summary','deck-question','deck-advice','deck-bridge','deck-ai-status'])$(id).textContent='';
        $('deck-answer').querySelector('p').textContent=$('deck-description').value='';
    }
    function clear(){
        if(pptMock)pptMockCancel();
        if(uploadMode)useMode(false);
        remove();draft=null;resetTraining();
        AppState.currentDeck=null;AppState.currentSlideIdx=0;
        $('ppt-topic-input').value=$('ppt-notes-input').value='';
        pptSetGenStatus('','');
        for(const id of ['deck-title-display','slide-title','slide-content','slide-speaker-notes','slide-takeaway','slide-dots'])$(id).replaceChildren();
    }
    $('deck-create').onclick=()=>useMode(false);
    $('deck-upload').onclick=()=>useMode(true);
    $('deck-remove').onclick=()=>{if(!pptMock){useMode(false);remove();}};
    window.PrepDeck={display,clear,uploading:()=>uploadMode};
})();
