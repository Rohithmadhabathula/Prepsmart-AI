/* Doom — independent, responsive education and app-support chat. */
(() => {
    'use strict';
    const launch = document.createElement('button');
    launch.id = 'doom-launch'; launch.type = 'button'; launch.setAttribute('aria-label','Open Doom chat');
    launch.setAttribute('aria-expanded','false'); launch.setAttribute('aria-controls','doom-panel');
    launch.title = 'Doom';
    launch.innerHTML = '<span class="ps-chat-mark" aria-hidden="true"></span>';
    const panel = document.createElement('section');
    panel.id = 'doom-panel'; panel.hidden = true; panel.setAttribute('role','dialog');
    panel.setAttribute('aria-labelledby','doom-title');
    panel.innerHTML = `<header class="doom-header"><div class="doom-mark" aria-hidden="true"><span class="ps-chat-mark"></span></div><div><h2 id="doom-title">Doom</h2><p>Education &amp; PrepSmart assistant</p></div><button type="button" class="doom-close" aria-label="Close Doom"><i class="fa-solid fa-xmark"></i></button></header>
      <div id="doom-messages" class="doom-messages" role="log" aria-live="polite" aria-relevant="additions"></div>
      <div class="doom-chips" aria-label="Suggested questions"><button type="button">How do I practice an interview?</button><button type="button">Help me plan my studies</button><button type="button">How do I improve my resume?</button></div>
      <p id="doom-status" class="doom-status" role="status">Chat can use your configured AI provider.</p>
      <form class="doom-form"><label class="doom-sr" for="doom-input">Ask Doom</label><textarea id="doom-input" maxlength="2000" rows="2" placeholder="Ask about studies, careers or PrepSmart…"></textarea><button type="submit" aria-label="Send message"><i class="fa-solid fa-paper-plane"></i></button></form>`;
    document.body.append(launch,panel);
    const log=panel.querySelector('#doom-messages'), status=panel.querySelector('#doom-status'), input=panel.querySelector('#doom-input'), form=panel.querySelector('form'), send=form.querySelector('button');
    let history=[], owner=null, busy=false, controller=null, generation=0;
    const currentOwner=()=>(window.AppState?.currentUser?.id?'server:'+window.AppState.currentUser.id:window.AppState?.currentUser?.email?.toLowerCase())||'guest';
    function add(role,message) {
        const el=document.createElement('div');el.className='doom-message '+role;
        const who=document.createElement('strong');who.textContent=role==='assistant'?'Doom':'You';
        const text=document.createElement('p');text.textContent=message;el.append(who,text);log.append(el);log.scrollTop=log.scrollHeight;
    }
    function reset() {
        owner=currentOwner();generation++; controller?.abort();controller=null;busy=false;send.disabled=false;
        history=[];log.replaceChildren();input.value='';
        status.textContent='Chat can use your configured AI provider.';
        const study = window.PrepStudy?.limited();
        const chips = panel.querySelectorAll('.doom-chips button');
        chips[0].textContent = study ? 'Help me prepare my PPT' : 'How do I practice an interview?';
        chips[2].textContent = study ? 'How can I revise for exams?' : 'How do I improve my resume?';
        if (study) add('assistant',"Hi, I'm Doom! Ask about school, revision or your presentation. Keep personal details private.");
        else add('assistant',"Hi, I'm Doom! Ask me about your studies, career preparation, or how to use PrepSmart AI.");
    }
    function toggle(open) {
        if(open && window.PrepStudy?.paused('doom'))return showToast('Doom is temporarily paused.','info');
        if(owner!==currentOwner())reset();
        panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));
        if(open)input.focus();else launch.focus();
    }
    const guide = [
        [/\b(camera|microphone|webcam|mic|permission|face|gaze)\b/i,'Use Chrome or Edge on the HTTPS site. Click the site controls next to the address bar, allow Camera and Microphone, then reload. Close other apps using the camera, select the correct devices, and start a new practice session. Camera estimates need good lighting and a clearly visible face.'],
        [/\b(ppt|slides?|presentation|powerpoint)\b/i,'Open AI PPT. Choose Prepare my PPT to upload a PowerPoint and practise each slide, or Create a deck to start from a topic.'],
        [/\b(interview|mock)\b/i,'Open Voice Interview, choose your engineering branch and interview type, supply a resume or project description if required, and allow your camera and microphone. Answer each question aloud, and review the end-of-session report. Use a configured AI provider for adaptive questions.'],
        [/\b(gd|group discussion)\b/i,'Open GD Simulator, select a random topic or enter your own, and start the five-minute session with your camera and microphone. Listen to the other speakers, respond to their ideas, and support your points with examples.'],
        [/\b(jam|just a minute)\b/i,'Open JAM 60s, choose a fresh topic, allow microphone and camera, and speak for one minute: introduce the idea, give two points with an example, and close clearly. Review the transcript-based results and practise again.'],
        [/\b(ats|resume|cv)\b/i,'Open ATS Optimizer. Either enter your details or upload a readable resume, then check the draft. Use simple headings and a one-column format. Include only genuine skills and achievements, tailor keywords to the role and export as PDF. AI revisions require a configured AI provider.'],
        [/\b(api|ollama|cloud|fetch|key|not working)\b/i,'On the hosted website, local Ollama on your laptop cannot be reached by the cloud server. Open API Keys and select a supported cloud provider (Gemini, Groq, OpenAI or OpenRouter). Use your own authorized key, or ask the administrator to configure a server key. Never paste keys into this chat.'],
        [/\b(voice|accent|speech|sound)\b/i,'Voice and avatar providers are managed by the application administrator. Allow microphone access in your browser and check your operating system audio settings.'],
        [/\b(study|studies|exam|syllabus|learn|revision)\b/i,'Start with your syllabus and divide it into small topics. Study one concept for 30 minutes, solve a few questions without notes, and write a short summary. Revisit difficult topics the next day and do a timed practice test each week.'],
        [/\b(job|internship|career|placement)\b/i,'Choose a target role, compare its required skills against your own, build one relevant project, and tailor your resume. Practise a concise self-introduction and mock interviews, and apply through verified company career pages.']
    ];
    function localGuide(q){
        if (/\b(syllabus|deadline|exam date|latest|202[0-9])\b/i.test(q)) return 'I cannot verify the specific syllabus, dates or current facts while the AI service is unavailable. Please check the official exam or university website and try again later.';
        if(window.PrepStudy?.limited() && /interview|resume|\bgd\b|\bjam\b|job|camera|microp|group discussion/i.test(q))
            return 'Your study tools are Doom and AI PPT Maker. I can help you plan your studies or practise explaining a topic.';
        const hit=guide.find(([pattern])=>pattern.test(q));
        if(hit)return hit[1];
        if(/^(hi|hello|hey|namaste)[!. ]*$/i.test(q))return window.PrepStudy?.limited()?'Hello! I can help with school subjects, revision and presentations. What would you like to study?':'Hello! I can help with PrepSmart AI, study plans, interview practice, presentations, resumes and communication. What would you like to work on?';
        return 'I help with studies, career preparation and PrepSmart modules only. If your question is within this scope, please retry when the AI service is available.';
    }
    async function ask(question){
        if(owner!==currentOwner())reset();
        question=String(question||'').trim().slice(0,2000);
        if(!question||busy)return;
        if(window.PrepStudy?.paused('doom')){status.textContent='Doom is temporarily paused.';return;}
        const token=++generation, before=history.slice(-10);
        add('user',question);history.push({role:'user',text:question});input.value='';busy=true;send.disabled=true;status.textContent='Doom is thinking…';
        const requestController=new AbortController();controller=requestController;const timeout=setTimeout(()=>requestController.abort(),35000);
        let reply;
        try{
            const r=await fetch('/api/doom/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:question,history:before,ai_config:window.PrepAIConfig?.get?.()}),signal:requestController.signal});
            const d=await r.json();
            if(d.code==='module_paused'){if(token===generation){status.textContent='Doom is temporarily paused.';busy=false;send.disabled=false;}return;}
            if(!r.ok||typeof d.reply!=='string'||!d.reply.trim())throw Error(d.error||'AI unavailable');
            reply=d.reply;if(token===generation)status.textContent='AI response — verify important information.';
        }catch(e){
            if(token!==generation || owner!==currentOwner())return;
            if(window.PrepStudy?.paused('doom')){status.textContent='Doom is temporarily paused.';busy=false;send.disabled=false;controller=null;return;}
            reply=localGuide(question);status.textContent=requestController.signal.aborted?'Built-in guidance • AI request timed out. You can retry.':'Built-in guidance • AI unavailable. You can retry.';
        }finally{clearTimeout(timeout);}
        if(token!==generation || owner!==currentOwner())return;
        add('assistant',reply);history.push({role:'assistant',text:reply});history=history.slice(-12);busy=false;send.disabled=false;controller=null;input.focus();
    }
    launch.addEventListener('click',()=>toggle(panel.hidden));
    panel.querySelector('.doom-close').addEventListener('click',()=>toggle(false));
    panel.querySelectorAll('.doom-chips button').forEach(b=>b.addEventListener('click',()=>ask(b.textContent)));
    form.addEventListener('submit',e=>{e.preventDefault();ask(input.value);});
    input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask(input.value);}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)toggle(false);});
    setInterval(()=>{if(owner!==currentOwner()){reset();panel.hidden=true;launch.setAttribute('aria-expanded','false');}},500);
    reset();
})();
