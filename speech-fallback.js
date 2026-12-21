/* Explicit cloud transcription fallback; never records automatically. */
(() => {
    'use strict';
    let active = null;
    async function record(stream, { duration = 20, signal } = {}) {
        if (active) throw Error('A recording is already in progress.');
        if (!window.MediaRecorder || !stream?.getAudioTracks().some(t => t.readyState === 'live'))
            throw Error('Audio recording is unavailable.');
        if (signal?.aborted) throw Error('Recording cancelled.');
        if (!window.confirm('Record up to ' + Math.min(20, Math.max(1, duration)) + ' seconds of microphone audio and send it to Groq for transcription?')) return '';
        const controller = new AbortController();
        active = controller;
        const abort = () => controller.abort();
        signal?.addEventListener('abort', abort, {once:true});
        const chunks = [];
        let timer, requestTimer, recorder;
        try {
            const audio = new MediaStream(stream.getAudioTracks());
            const mime = ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
            recorder = new MediaRecorder(audio, { ...(mime ? {mimeType:mime} : {}), audioBitsPerSecond:64000 });
            const blob = await new Promise((resolve,reject) => {
                recorder.ondataavailable = e => { if(e.data.size) chunks.push(e.data); };
                recorder.onerror = () => reject(Error('Microphone recording failed.'));
                recorder.onstop = () => resolve(new Blob(chunks,{type:recorder.mimeType.split(';')[0]}));
                controller.signal.addEventListener('abort', () => {
                    if(recorder.state !== 'inactive') recorder.stop();
                    reject(Error('Recording cancelled.'));
                },{once:true});
                recorder.start();
                timer = setTimeout(() => { if(recorder.state !== 'inactive') recorder.stop(); }, Math.min(20,Math.max(1,duration))*1000);
            });
            if(controller.signal.aborted) throw Error('Recording cancelled.');
            if(!blob.size || blob.size > 3*1024*1024) throw Error('Recording is empty or exceeds the upload limit.');
            const ext = ({'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a'})[blob.type] || 'webm';
            const data = new FormData();
            data.append('audio',blob,'speech.'+ext);
            requestTimer = setTimeout(abort,25000);
            const response = await fetch('/api/speech/transcribe',{method:'POST',body:data,credentials:'same-origin',signal:controller.signal});
            const result = await response.json();
            if(!response.ok || typeof result.text !== 'string') throw Error(result.error || 'Transcription unavailable.');
            return result.text.trim();
        } finally {
            clearTimeout(timer);clearTimeout(requestTimer);
            if(recorder && recorder.state !== 'inactive') recorder.stop();
            signal?.removeEventListener('abort',abort);
            if(active === controller) active = null;
        }
    }
    window.PrepSpeech = {record,cancel:()=>active?.abort()};
    window.addEventListener('pagehide',()=>active?.abort());
})();
