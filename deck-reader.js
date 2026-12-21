/* Read only slide text and presenter notes. No drawing, embedded object or link execution. */
(() => {
    'use strict';
    const MB = 1024 * 1024;
    const invalid = () => { throw Error('Cannot read this deck. Save an unencrypted copy as PowerPoint (.pptx) and try again.'); };
    const limit = () => { throw Error('This deck is too complex. Split it into smaller presentations and try again.'); };
    const localNodes = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
    const relId = element => Array.from(element.attributes).find(a => a.localName === 'id' && a.namespaceURI)?.value;
    const decoder = new TextDecoder('utf-8', {fatal:true});

    // Index the ZIP without inflating media. Cap both declared and actual output.
    function archive(buffer) {
        const view = new DataView(buffer), length = buffer.byteLength;
        const u16 = n => view.getUint16(n,true), u32 = n => view.getUint32(n,true);
        if (length < 22 || u32(0) !== 0x04034b50) invalid();
        let end = length - 22;
        while (end >= 0 && end >= length - 65557 && u32(end) !== 0x06054b50) end--;
        if (end < 0 || end < length - 65557 || u16(end+4) || u16(end+6) || end+22+u16(end+20)!==length) invalid();
        const entries = new Map(), count = u16(end+10);
        if (count > 5000) limit();
        let cursor = u32(end+16), total = 0;
        for (let i=0; i<count; i++) {
            if (cursor+46>end || u32(cursor)!==0x02014b50 || u16(cursor+8)&1) invalid();
            const size = u16(cursor+28), path = decoder.decode(new Uint8Array(buffer,cursor+46,size));
            if (entries.has(path)) invalid();
            entries.set(path,{method:u16(cursor+10),packed:u32(cursor+20),bytes:u32(cursor+24),offset:u32(cursor+42)});
            cursor += 46+size+u16(cursor+30)+u16(cursor+32);
        }
        return async function xml(path, optional=false) {
            const entry=entries.get(path);
            if (!entry && optional) return null;
            if (!entry) invalid();
            const {method,packed,bytes,offset}=entry;
            total += bytes;
            if (bytes>2*MB || total>16*MB || packed>3*MB) limit();
            if (offset+30>end || u32(offset)!==0x04034b50 || u16(offset+8)!==method) invalid();
            const start=offset+30+u16(offset+26)+u16(offset+28);
            if (start+packed>end) invalid();
            let data=new Uint8Array(buffer,start,packed);
            if (method===8) {
                if (!window.DecompressionStream) throw Error('Please open this PowerPoint in a current browser.');
                const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
                data=new Uint8Array(bytes);
                let pos=0;
                while (true) {
                    const {done,value}=await reader.read();
                    if(done) break;
                    if(pos+value.length>bytes){await reader.cancel();invalid();}
                    data.set(value,pos);pos+=value.length;
                }
                if(pos!==bytes) invalid();
            } else if(method!==0 || bytes!==packed) invalid();
            const source=decoder.decode(data);
            if (/<!DOCTYPE|<!ENTITY/i.test(source)) invalid();
            const doc=new DOMParser().parseFromString(source,'application/xml');
            if(localNodes(doc,'parsererror').length) invalid();
            return doc;
        };
    }

    // Resolve internal package references only, using presentation order rather than filenames.
    async function relations(xml,part) {
        const folder=part.slice(0,part.lastIndexOf('/')+1);
        const doc=await xml(folder+'_rels/'+part.slice(folder.length)+'.rels',true);
        const map=new Map();
        if(doc) for(const rel of localNodes(doc,'Relationship')){
            if(rel.getAttribute('TargetMode')==='External') continue;
            const type=(rel.getAttribute('Type')||'').split('/').pop();
            if(!['slide','notesSlide'].includes(type)) continue;
            const target=rel.getAttribute('Target');
            if(!target || /[:?#\\]/.test(target)) invalid();
            const path=new URL(target,'https://package.invalid/'+folder);
            if(path.hostname!=='package.invalid' || !/^\/ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(path.pathname)) invalid();
            map.set(rel.getAttribute('Id'), {type,path:path.pathname.slice(1)});
        }
        return map;
    }
    function readText(doc,notes=false) {
        const titles=[],lines=[];
        let chars=0;
        for (const para of localNodes(doc,'p')) {
            const text=localNodes(para,'t').map(t=>t.textContent).join('').replace(/\s+/g,' ').trim();
            if(!text) continue;
            let shape=para.parentNode;
            while (shape && shape.localName!=='sp') shape=shape.parentNode;
            const type=shape && localNodes(shape,'ph')[0]?.getAttribute('type');
            if(['dt','ftr','hdr','sldNum','sldImg'].includes(type)) continue;
            if(notes && type && type!=='body') continue;
            chars+=text.length;
            if(chars>16000 || lines.length+titles.length>=300) limit();
            (['title','ctrTitle'].includes(type)?titles:lines).push(text);
        }
        return [...titles,...lines];
    }
    async function readModern(file) {
        const xml=archive(await file.arrayBuffer());
        const part='ppt/presentation.xml', root=await xml(part);
        const list=localNodes(root,'sldIdLst')[0];
        if(!list) invalid();
        const ids=localNodes(list,'sldId'), links=await relations(xml,part);
        if(ids.length>60) throw Error('Choose a presentation with at most 60 slides.');
        const slides=[];
        for(const id of ids) {
            const link=links.get(relId(id));
            if(link?.type!=='slide') invalid();
            const slide=await xml(link.path);
            if(slide.documentElement.localName!=='sld') invalid();
            const notes=[...(await relations(xml,link.path)).values()].find(n=>n.type==='notesSlide');
            slides.push({lines:readText(slide),notes:notes?readText(await xml(notes.path),true).join('\n'):''});
        }
        return slides;
    }
    window.readPracticeDeck=async (file,signal)=>{
        if(!file?.size) invalid();
        let slides;
        if(/\.pptx$/i.test(file.name)){
            if(file.size>30*MB) throw Error('Choose a PPTX file up to 30 MB.');
            try {slides=await readModern(file);}
            catch(e){if(e instanceof RangeError || e instanceof TypeError || e instanceof DOMException) invalid();throw e;}
        } else if (/\.ppt$/i.test(file.name)) {
            if(file.size>4*MB) throw Error('For a PPT larger than 4 MB, save a copy as PPTX first.');
            const response=await fetch('/api/ppt/import-legacy',{method:'POST',body:file,headers:{'Content-Type':'application/octet-stream'},signal});
            const result=await response.json();
            if(!response.ok) throw Error(result.error||'Please save this file as PPTX.');
            slides=result.slides;
        } else throw Error('Choose a PowerPoint file ending in .pptx or .ppt.');
        if(!slides?.length) invalid();
        return slides;
    };
})();
