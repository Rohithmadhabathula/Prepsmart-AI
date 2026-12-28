/* Final content evaluations. Display actual captured words and validated verdicts. */
(() => {
    const labels={correct:'Correct',partially_correct:'Partially correct',incorrect:'Incorrect',
        off_topic:'Off-topic',opinion_based:'Opinion-based (reasoning reviewed)',insufficient_evidence:'Insufficient evidence',not_answered:'Not answered'};
    const $=id=>document.getElementById(id);
    function format(reviews){
        if(!Array.isArray(reviews)||!reviews.length)return 'Individual answer review unavailable. Captured answers remain above.';
        return 'Answer-by-answer content review (AI estimate — verify factual feedback)\n\n'+reviews.map(r=>
            'Answer '+r.index+' — '+(labels[r.verdict]||'Not assessed')+'\nQuestion/topic: '+r.question+
            '\nYour answer: '+(r.answer||'[No answer captured]')+'\nWhy: '+r.explanation+
            '\nImproved answer: '+r.improved_answer+'\nNext step: '+r.next_step).join('\n\n');
    }
    let epoch=0,controller=null,last=null;
    const owner=()=>AppState.currentUser?.id||AppState.currentUser?.email||'';
    function resetJam(){
        epoch++;controller?.abort();controller=null;last=null;
        if($('jam-content-review'))$('jam-content-review').textContent='';
        if($('jam-review-retry'))$('jam-review-retry').hidden=true;
    }
    async function jam(topic,answer,progress=null){
        resetJam();
        if(!topic||!String(answer||'').trim()){$('jam-content-review').textContent='Content review unavailable: no speech was captured.';return;}
        const who=owner(),token=epoch;
        last={topic,answer:String(answer).slice(0,8000),who,progress};
        const c=new AbortController();controller=c;const timeout=setTimeout(()=>c.abort(),45000);
        $('jam-content-review').textContent='Preparing your AI content review…';
        try{
            const res=await fetch('/api/jam/report',{method:'POST',headers:{'Content-Type':'application/json'},signal:c.signal,body:JSON.stringify({topic,answer:last.answer,ai_config:window.PrepAIConfig?.get?.()})});
            const d=await res.json();if(!res.ok)throw Error(d.error||'AI unavailable');
            if(!Number.isFinite(d.score)||!Array.isArray(d.reviews)||d.reviews.length!==1)throw Error('Incomplete AI response');
            if(token===epoch&&who===owner()){
                $('jam-content-review').textContent=(d.assessment_available===false?'Content assessment: not assessed':'Content assessment: '+d.score+'/100 (coaching estimate)')+'\n\n'+format(d.reviews);
                if(d.assessment_available!==false&&last?.progress&&!['insufficient_evidence','not_answered'].includes(d.reviews[0].verdict))window.PrepProgress?.score(last.progress.who,last.progress.id,d.score);
            }
        }catch(e){
            if(token===epoch&&who===owner()){$('jam-content-review').textContent='AI content review unavailable: '+(e.message||'Request failed')+'. Your transcript is preserved.';$('jam-review-retry').hidden=false;}
        }finally{clearTimeout(timeout);if(controller===c)controller=null;}
    }
    $('jam-review-retry')?.addEventListener('click',()=>{if(last&&last.who===owner())jam(last.topic,last.answer,last.progress);});
    const previous=navigateTo;
    navigateTo=function(id){if(id!=='jam')resetJam();return previous.apply(this,arguments);};
    window.PrepAnswerReview={format,jam,resetJam,setJamProgress(id,who){if(last)last.progress={id,who};}};
})();
