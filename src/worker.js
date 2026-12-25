
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/" && request.method === "GET")
      return new Response(HTML, {
        headers: {"Content-Type":"text/html; charset=utf-8"}
      });

    if (url.pathname === "/api/debug" && request.method === "GET")
      return Response.json({ai:!!env.AI, version:"3.0"});

    if (request.method !== "POST")
      return new Response("Not found",{status:404});

    try {
      const d = await request.json();

      if (url.pathname === "/api/chat") {
        const c = d.character || {};
        const bible = `${c.name || "Character"}, ${c.description || ""}, ${c.style || ""}`;
        let story = String(d.newMessage || "");
        let imagePrompt = `${bible}, ${story}, cinematic scene, consistent character`;
        if (env.AI) {
          try {
            const r = await env.AI.run(
              "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
              {messages:[
                {role:"system",content:
                  `You are a film director. Character bible: ${bible}. ` +
                  `Return JSON only: {"story":"1-2 cinematic sentences","imagePrompt":"detailed visual prompt including character, action, camera and lighting"}. ` +
                  `Recent history: ${JSON.stringify((d.history || []).slice(-6))}`},
                {role:"user",content:story}
              ],max_tokens:500}
            );
            const match = String(r.response || "").match(/\{[\s\S]*\}/);
            if (match) {
              const j = JSON.parse(match[0]);
              story = String(j.story || story);
              imagePrompt = `${bible}, ${String(j.imagePrompt || imagePrompt)}`;
            }
          } catch (_) {}
        }
        return Response.json({story,imagePrompt});
      }

      if (url.pathname === "/api/image") {
        if (!env.AI) return Response.json({error:"AI binding missing"},{status:503});
        const model = d.model === "9b" ? "9b" : "4b";
        const ratios = {
          "1:1":[1024,1024],"3:4":[768,1024],
          "9:16":[768,1344],"16:9":[1344,768]
        };
        const [w,h] = ratios[d.aspect] || ratios["3:4"];
        const form = new FormData();
        let prompt = String(d.prompt || "").slice(0,6000);
        const refs = Array.isArray(d.references) ? d.references.slice(0,4)
          : d.referenceImage ? [d.referenceImage] : [];
        if (refs.length)
          prompt = "Preserve the identity and facial features of the character in reference image 0. " + prompt;
        form.append("prompt",prompt);
        form.append("width",String(w));
        form.append("height",String(h));
        form.append("seed",String(Math.abs(Number(d.seed) || 1) % 2147483647));
        for (let i=0;i<refs.length;i++) {
          const match = String(refs[i]).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
          if (!match) throw Error("Invalid reference image");
          const bytes = Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
          form.append("input_image_"+i,new Blob([bytes],{type:match[1]}),"ref"+i+".jpg");
        }
        const encoded = new Response(form);
        const result = await env.AI.run(
          "@cf/black-forest-labs/flux-2-klein-"+model,
          {multipart:{body:encoded.body,contentType:encoded.headers.get("content-type")}}
        );
        let bytes, type;
        if (result instanceof ReadableStream) {
          const r = new Response(result);
          bytes = await r.arrayBuffer();
        } else if (result instanceof ArrayBuffer || result instanceof Uint8Array) {
          bytes = result;
        } else if (result && typeof result.image === "string") {
          bytes = Uint8Array.from(atob(result.image),c=>c.charCodeAt(0));
        } else {
          throw Error("Unexpected image response");
        }
        const b = new Uint8Array(bytes);
        if (b.length < 1000) throw Error("Image response too small");
        type = b[0]===137 && b[1]===80 ? "image/png" :
          b[0]===255 && b[1]===216 ? "image/jpeg" :
          b[0]===82 && b[1]===73 ? "image/webp" : null;
        if (!type) throw Error("Unrecognized image format");
        return new Response(b,{headers:{
          "Content-Type":type,"X-Source":"KLEIN-"+model.toUpperCase(),
          "X-Size":String(b.length),"Cache-Control":"no-store"
        }});
      }
      return new Response("Not found",{status:404});
    } catch(e) {
      return Response.json({error:String(e.message || e).slice(0,300)},{status:500});
    }
  }
};

const HTML=`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>UNTAPPED STORY STUDIO V3 - FACE LOCK</title>
<link href="https://fonts.googleapis.com/css2?family=Fragment+Mono&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;600;800;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}::-webkit-scrollbar{display:none}
body{margin:0;background:#000;color:#fff;font-family:'Inter',sans-serif;height:100vh;display:flex;flex-direction:column;overflow:hidden}
.mono{font-family:'Fragment Mono',monospace}
.header{height:54px;border-bottom:1px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:#000}
.logo{width:30px;height:30px;border-radius:50%;background:#fff;color:#000;display:grid;place-items:center;font-weight:900;font-size:13px}
.main{flex:1;display:grid;grid-template-columns:380px 1fr 360px;overflow:hidden}
@media(max-width:1200px){.main{grid-template-columns:360px 1fr}.right{display:none !important}}
@media(max-width:800px){.main{grid-template-columns:1fr;overflow:auto}body{height:auto;overflow:auto}.center{order:-1;min-height:70vh}}
.left,.right{background:#080808;border-color:rgba(255,255,255,.06);display:flex;flex-direction:column;overflow:hidden}
.left{border-right:1px solid rgba(255,255,255,.06)} .right{border-left:1px solid rgba(255,255,255,.06)}
.center{background:#050505;display:flex;flex-direction:column;overflow:hidden}
.panelTitle{padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.06);font-size:10px;letter-spacing:.18em;color:rgba(255,255,255,.4);display:flex;justify-content:space-between;align-items:center}
.card{background:#0e0e0e;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:12px;margin:10px}
.input,textarea,select{width:100%;background:#111;border:1px solid #222;border-radius:10px;color:#fff;padding:12px;font-size:13px;outline:none;font-family:Inter,sans-serif}
.btn{width:100%;padding:14px;background:#fff;color:#000;font-weight:900;border:0;border-radius:12px;font-size:11px;letter-spacing:.08em;cursor:pointer}
.btn-ghost{background:#151515;color:#fff;border:1px solid rgba(255,255,255,.1)}
.refBox{width:100%;aspect-ratio:1/1;background:#111;border-radius:14px;overflow:hidden;position:relative;border:1px dashed rgba(255,255,255,.15);display:grid;place-items:center;cursor:pointer}
.refBox img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.refBox.on{border-style:solid;border-color:#00FF94}
.chat{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px}
.msg{max-width:100%;padding:12px 14px;border-radius:16px;font-size:13px;line-height:1.5}
.msg.user{background:#fff;color:#000;align-self:flex-end;border-bottom-right-radius:4px;margin-left:20px}
.msg.ai{background:#151515;color:#fff;align-self:flex-start;border-bottom-left-radius:4px;margin-right:12px;border:1px solid rgba(255,255,255,.06)}
.msg.ai .story{font-family:'Instrument Serif',serif;font-size:16px;line-height:1.4;margin-bottom:8px}
.viewer{flex:1;display:grid;place-items:center;padding:16px;background:radial-gradient(120% 120% at 50% 0%,rgba(255,255,255,.06),transparent 60%);overflow:auto}
.frame{width:100%;max-width:520px;border-radius:20px;overflow:hidden;background:#0a0a0a;border:1px solid rgba(255,255,255,.08);box-shadow:0 20px 60px rgba(0,0,0,.8);position:relative;min-height:400px;display:grid;place-items:center}
.frame img{width:100%;display:block;object-fit:cover}
.badge{position:absolute;top:10px;left:10px;padding:6px 10px;border-radius:999px;background:rgba(0,0,0,.6);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.1);font-size:9px;letter-spacing:.1em}
.timeline{border-top:1px solid rgba(255,255,255,.08);padding:10px 12px;background:#000;display:flex;gap:8px;overflow-x:auto;min-height:110px;align-items:center}
.tl-item{width:72px;aspect-ratio:3/4;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.12);flex-shrink:0;cursor:pointer;position:relative;background:#111}
.tl-item.active{border-color:#fff;box-shadow:0 0 0 1px #fff}
.tl-item img{width:100%;height:100%;object-fit:cover}
.tl-item .num{position:absolute;bottom:3px;left:3px;background:#fff;color:#000;font-size:8px;font-weight:900;padding:2px 5px;border-radius:99px}
.log{font-size:10px;color:rgba(255,255,255,.4);font-family:'Fragment Mono',monospace;background:#0a0a0a;border:1px solid #151515;padding:8px;border-radius:8px;white-space:pre-wrap;max-height:120px;overflow:auto}
.chip{padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:#121212;color:rgba(255,255,255,.6);font-size:10px;cursor:pointer;display:inline-block;margin:3px}
.dot{width:8px;height:8px;border-radius:50%;background:#00FF94;display:inline-block;animation:pulse 2s infinite}
@keyframes pulse{0%{opacity:1}50%{opacity:.3}100%{opacity:1}}
input[type=range]{width:100%;-webkit-appearance:none;background:transparent}input[type=range]::-webkit-slider-runnable-track{height:2px;background:rgba(255,255,255,.15)}input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;background:#00FF94;border-radius:50%;margin-top:-6px}

@media(max-width:800px){
 body{height:auto;min-height:100vh;overflow:auto}
 .main{display:flex;flex-direction:column;overflow:visible}
 .left{overflow:visible}
 .center{order:0;min-height:0;overflow:visible}
 .chat{max-height:280px;min-height:100px}
 .right{display:none !important}
 .right.show{display:flex !important;min-height:250px}
 .header{min-height:54px}
 .frame{min-height:240px}
}
</style></head><body>
<div class="header">
  <div style="display:flex;align-items:center;gap:12px">
    <div class="logo">U</div>
    <div><div class="mono" style="font-size:11px;letter-spacing:.18em;font-weight:800">STORY STUDIO V3 • FACE LOCK</div><div class="mono" style="font-size:8px;color:rgba(255,255,255,.4)">KLEIN REFERENCE MODE • 15 FRAME TIMELINE</div></div>
  </div>
  <div style="display:flex;gap:8px;align-items:center">
    <div class="mono" style="font-size:9px;color:rgba(255,255,255,.5)" id="status"><span class="dot"></span> READY</div>
    <button class="btn-ghost btn" style="width:auto;padding:8px 12px;font-size:10px" onclick="newStory()">+ NEW</button>
  </div>
</div>


<div id="tools" style="padding:8px;background:#101010;display:flex;gap:6px;flex-wrap:wrap">
<select id="modelPick" style="width:auto;padding:8px">
<option value="4b">Klein 4B · Economy</option>
<option value="9b">Klein 9B · Quality</option>
</select>
<button class="btn btn-ghost" style="width:auto;padding:8px" onclick="saveProject()">SAVE</button>
<button class="btn btn-ghost" style="width:auto;padding:8px" onclick="regen()">REGENERATE</button>
<button class="btn btn-ghost" style="width:auto;padding:8px" onclick="toggleBoard()">STORYBOARD</button>
<span id="saveStatus" style="font-size:10px;align-self:center"></span>
</div>
<div class="main">
  <div class="left">
    <div class="panelTitle mono">01 / FACE LOCK • KLING ELEMENTS <span id="faceStatus" style="color:#666">NO REF</span></div>
    <div class="card">
      <div class="refBox" id="refBox" onclick="document.getElementById('refFile').click()"><span class="mono" style="font-size:9px;color:rgba(255,255,255,.3);text-align:center;padding:20px">CLICK TO UPLOAD FACE<br><br>Upload 1 photo of character<br>Reference guides all frames<br><br>FLUX.2 Klein reference</span><img id="refPreview" style="display:none"></div>
      <input id="refFile" type="file" accept="image/*" hidden><canvas id="c" hidden></canvas>
      <div style="display:flex;gap:8px;margin-top:10px">
        <div style="flex:1"><div class="mono" style="font-size:9px;color:#666;margin-bottom:4px">REFERENCE MODE</div><input id="strength" type="range" min="0.2" max="0.6" step="0.05" value="0.4"><div id="strengthV" class="mono" style="font-size:9px;text-align:center;color:#00FF94">0.40 STRONG LOCK</div></div>
        <button class="btn-ghost btn" style="width:80px" onclick="clearRef()">❌ CLEAR</button>
      </div>
      <div class="mono" style="font-size:8px;color:rgba(255,255,255,.35);margin-top:8px">Reference-guided generation. Identity may vary between frames.</div>
    </div>

    <div class="panelTitle mono">02 / CHARACTER BIBLE</div>
    <div class="card">
      <input id="charName" class="input" value="Maya" placeholder="Name" />
      <textarea id="charDesc" rows="2" class="input" style="margin-top:8px">21 year old woman, short dark brown bob, white t-shirt and black baggy jeans, natural look</textarea>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
        <select id="charStyle"><option>photorealistic cinematic</option><option>film grain 35mm</option><option>brutalist fashion</option><option>anime soft</option></select>
        <select id="aspect"><option value="3:4">3:4 Portrait</option><option value="16:9">16:9 Movie</option><option value="9:16">9:16 Story</option><option value="1:1">1:1 Square</option></select>
      </div>
    </div>

    <div class="panelTitle mono">03 / DIRECTOR CHAT <span id="sceneCount">SCENE 0</span></div>
    <div class="chat" id="chat"><div class="msg ai"><div class="story">Director mode: Upload 1 face photo above to lock same face for entire movie (Kling Elements style). Then type scenes.</div><div class="mono" style="font-size:9px;color:#666;margin-top:6px">Example: she's walking into her surprise birthday party</div></div></div>
    <div style="padding:10px;border-top:1px solid rgba(255,255,255,.06);background:#0a0a0a">
      <div style="display:flex;gap:8px"><input id="directorInput" class="input" placeholder="What happens next? e.g. she just walked in the front door..." onkeydown="if(event.key==='Enter') sendScene()" /><button class="btn" style="width:80px" onclick="sendScene()" id="sendBtn">▶ GO</button></div>
      <div style="margin-top:8px;display:flex;flex-wrap:wrap">
        <div class="chip" onclick="quick('she just walked in the front door, lights off')">🚪 walks in</div>
        <div class="chip" onclick="quick('she is surprised, drops her phone, mouth open 😱🎂')">😱 drops phone</div>
        <div class="chip" onclick="quick('close up of her face crying happy tears, friends blurred behind')">🥹 tears</div>
        <div class="chip" onclick="quick('wide shot everyone yells SURPRISE, balloons, cake')">🎉 SURPRISE</div>
        <div class="chip" onclick="quick('she hugs her best friend, laughing')">🤗 hug</div>
        <div class="chip" onclick="quick('she blows out candles on birthday cake, making a wish')">🎂 wish</div>
      </div>
    </div>
  </div>

  <div class="center">
    <div class="panelTitle mono">VIEWER • <span id="srcBadge">READY</span> • <span id="sizeBadge"></span> • <span id="faceLockBadge" style="color:#00FF94"></span></div>
    <div class="viewer"><div class="frame" id="frame"><div id="ph" class="mono" style="text-align:center;padding:30px;color:rgba(255,255,255,.25);font-size:10px;line-height:1.6">FACE LOCK STUDIO<br><br>1. Upload face photo left (locks same face)<br>2. Create character bible<br>3. Type story beats<br><br>Reference-guided frames<br>Like Kling 3.0 Omni O3 kling_elements</div><img id="view" style="display:none" /><div class="badge mono" id="sceneBadge">SCENE 0</div></div><div class="mono" style="font-size:10px;color:rgba(255,255,255,.4);margin-top:12px;text-align:center;max-width:520px" id="currentStory">Upload face to lock character, then direct your movie.</div></div>
    <div class="timeline" id="timeline"><div class="mono" style="font-size:9px;color:rgba(255,255,255,.25)">Your 15-frame movie timeline →</div></div>
  </div>

  <div class="right">
    <div class="panelTitle mono">SCRIPT • EXPORT</div>
    <div class="card" style="flex:1;overflow:auto">
      <div id="storyboard" class="mono" style="font-size:11px;line-height:1.6;color:rgba(255,255,255,.7)">No story yet. Upload face to lock.</div>
      <div class="log" id="log" style="margin-top:12px">[READY] V2 FACE LOCK
- Upload 1 face photo = kling_elements lock
- Strength Reference-guided generation
- Strength 0.4 = balanced (recommended)
- Strength 0.6 = creative but may drift
- Gemini: sends reference as inlineData + text
- SDXL: img2img with low strength keeps face
- Seed locked: lockedSeed + sceneNumber for consistency

Kling O3 uses kling_elements array, we use refBase64
</div>
      <button class="btn btn-ghost" style="margin-top:10px" onclick="exportStory()">⬇ EXPORT SCRIPT</button>
    </div>
  </div>
</div>

<script>
let history=[], scenes=[], lockedSeed=Math.floor(Math.random()*999999), refBase64=null;
const refBox=document.getElementById('refBox'), refPreview=document.getElementById('refPreview'), canvas=document.getElementById('c');

document.getElementById('strength').addEventListener('input', e=>{
  const v=parseFloat(e.target.value);
  let label=v<=0.3?'LOW':v<=0.45?'BALANCED (recommended)':'CREATIVE (may drift)';
  document.getElementById('strengthV').innerText=v.toFixed(2)+' '+label;
});

document.getElementById('refFile').addEventListener('change', e=>{
  const file=e.target.files[0]; if(!file) return;
  const img=new Image();
  img.onload=()=>{
    let w=img.width,h=img.height; const max=480;
    if(w>h){if(w>max){h*=max/w;w=max}}else{if(h>max){w*=max/h;h=max}}
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0,w,h);
    refBase64=canvas.toDataURL('image/jpeg',0.8);
    refPreview.src=refBase64; refPreview.style.display='block';
    refBox.classList.add('on');
    document.getElementById('faceStatus').innerText='LOCKED '+Math.round(refBase64.length/1024)+'KB';
    document.getElementById('faceStatus').style.color='#00FF94';
    document.getElementById('faceLockBadge').innerText='REFERENCE LOADED';
    document.getElementById('log').innerText='✓ REFERENCE LOADED: '+Math.round(file.size/1024)+'KB -> '+Math.round(refBase64.length/1024)+'KB\\nSame face will lock for all 15 frames (Kling elements style)\\n\\n'+document.getElementById('log').innerText;
    updateStatus('REFERENCE LOADED');
  };
  img.src=URL.createObjectURL(file);
});

function clearRef(){ refBase64=null; refPreview.style.display='none'; refBox.classList.remove('on'); document.getElementById('faceStatus').innerText='NO REF'; document.getElementById('faceStatus').style.color='#666'; document.getElementById('faceLockBadge').innerText=''; updateStatus('FACE CLEARED'); }
function quick(t){ document.getElementById('directorInput').value=t; sendScene(); }
function newStory(){ if(!confirm('New story? Keeps face lock but clears timeline.')) return; history=[]; scenes=[]; document.getElementById('chat').innerHTML='<div class="msg ai"><div class="story">New story, same face locked. What happens?</div></div>'; document.getElementById('timeline').innerHTML='<div class="mono" style="font-size:9px;color:rgba(255,255,255,.25)">Timeline cleared →</div>'; document.getElementById('storyboard').innerHTML='No story yet.'; document.getElementById('sceneCount').innerText='SCENE 0'; document.getElementById('sceneBadge').innerText='SCENE 0'; lockedSeed=Math.floor(Math.random()*999999); saveProject(); }
function updateStatus(t){ document.getElementById('status').innerHTML='<span class="dot"></span> '+t; }

async function sendScene(){
  const input=document.getElementById('directorInput'); const text=input.value.trim(); if(!text) return; if(scenes.length>=15){alert('15 frames reached');return;}
  const charName=document.getElementById('charName').value||'Maya'; const charDesc=document.getElementById('charDesc').value||'21 year old woman'; const charStyle=document.getElementById('charStyle').value; const aspect=document.getElementById('aspect').value; const strength=parseFloat(document.getElementById('strength').value);
  const character={name:charName, description:charDesc, style:charStyle};
  const chat=document.getElementById('chat'); const userDiv=document.createElement('div'); userDiv.className='msg user mono'; userDiv.innerText=text; chat.appendChild(userDiv); input.value=''; chat.scrollTop=chat.scrollHeight;
  const sendBtn=document.getElementById('sendBtn'); sendBtn.disabled=true; sendBtn.innerText='...'; updateStatus('WRITING SCENE '+(scenes.length+1));
  try{
    const chatRes=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({character, history, newMessage:text, aspect})});
    if(!chatRes.ok) throw Error('Director request failed'); const {story, imagePrompt}=await chatRes.json();
    const aiDiv=document.createElement('div'); aiDiv.className='msg ai'; aiDiv.innerHTML='<div class="story">'+story+'</div><div class="mono" style="font-size:9px;color:rgba(255,255,255,.35);margin-top:6px">🎬 '+imagePrompt.slice(0,180)+'...</div>'; chat.appendChild(aiDiv); chat.scrollTop=chat.scrollHeight;
    history.push({role:'director', content:text, story, imagePrompt});
    updateStatus('GENERATING FRAME '+(scenes.length+1)+(refBase64?' REFERENCE LOADED':''));
    document.getElementById('sceneBadge').innerText='SCENE '+(scenes.length+1)+' GENERATING...';
    const imgRes=await fetch('/api/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:imagePrompt+', consistent character, same face, identical facial features, '+charStyle+', cinematic, '+aspect, aspect, seed:lockedSeed+scenes.length, character, referenceImage:refBase64, model:document.getElementById('modelPick').value, faceLockStrength:strength})});
    
    if(!imgRes.ok) throw Error((await imgRes.text()).slice(0,300));
    const blob=await imgRes.blob(); const src=imgRes.headers.get('X-Source')||'UNKNOWN'; const size=imgRes.headers.get('X-Size')||blob.size;
    if(blob.type.includes('json')||blob.size<4000){const txt=await blob.text(); throw new Error(txt.slice(0,300));}
    const url=await blobData(blob); scenes.push({story, imagePrompt, url, director:text, sceneNum:scenes.length+1, source:src});
    const view=document.getElementById('view'); const ph=document.getElementById('ph'); view.src=url; view.style.display='block'; ph.style.display='none';
    document.getElementById('currentStory').innerText=story; document.getElementById('srcBadge').innerText=src; document.getElementById('sizeBadge').innerText=(size/1024).toFixed(0)+'KB'; document.getElementById('sceneBadge').innerText='SCENE '+scenes.length; document.getElementById('sceneCount').innerText='SCENE '+scenes.length;
    renderTimeline(); renderStoryboard(); await saveProject();
    document.getElementById('log').innerText='✓ SCENE '+scenes.length+': '+src+' '+(refBase64?'[REFERENCE LOADED '+Math.round(strength*100)+'%]':'[NO REF]')+'\\n'+story.slice(0,80)+'\\n\\n'+document.getElementById('log').innerText;
    updateStatus('SCENE '+scenes.length+' DONE');
  }catch(e){
    const errDiv=document.createElement('div'); errDiv.className='msg ai'; errDiv.innerHTML='<div class="story" style="color:#ff6666">Error: '+e.message.slice(0,200)+'</div>'; chat.appendChild(errDiv); updateStatus('ERROR');
  }finally{ sendBtn.disabled=false; sendBtn.innerText='▶ GO'; chat.scrollTop=chat.scrollHeight; }
}

function renderTimeline(){
  const tl=document.getElementById('timeline'); tl.innerHTML='';
  scenes.forEach((s,i)=>{
    const div=document.createElement('div'); div.className='tl-item'+(i===scenes.length-1?' active':'');
    div.innerHTML='<img src="'+s.url+'"><div class="num">'+s.sceneNum+'</div>';
    div.onclick=()=>{ document.getElementById('view').src=s.url; document.getElementById('currentStory').innerText=s.story; document.getElementById('sceneBadge').innerText='SCENE '+s.sceneNum; document.querySelectorAll('.tl-item').forEach(el=>el.classList.remove('active')); div.classList.add('active'); };
    tl.appendChild(div);
  });
}

function renderStoryboard(){
  const board=document.getElementById('storyboard'); let html='';
  scenes.forEach(s=>{ html+='<div style="margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.06)"><div style="font-size:9px;color:#00FF94">SCENE '+s.sceneNum+' • '+s.source+'</div><div style="font-size:10px;color:rgba(255,255,255,.4);margin:4px 0">DIR: '+s.director+'</div><div style="font-family:Instrument Serif,serif;font-size:13px;color:#fff">'+s.story+'</div></div>'; });
  board.innerHTML=html||'No story yet.';
}

function exportStory(){
  let txt='UNTAPPED STORY STUDIO V3 - FACE LOCK EXPORT\\nCharacter: '+document.getElementById('charName').value+' - '+document.getElementById('charDesc').value+'\\nFace Locked: '+(refBase64?'YES '+Math.round(refBase64.length/1024)+'KB':'NO')+'\\nSeed: '+lockedSeed+'\\n\\n';
  scenes.forEach(s=>{ txt+='--- SCENE '+s.sceneNum+' ---\\nDirector: '+s.director+'\\nStory: '+s.story+'\\nPrompt: '+s.imagePrompt+'\\nSource: '+s.source+'\\n\\n'; });
  const blob=new Blob([txt],{type:'text/plain'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='untapped-face-lock-'+Date.now()+'.txt'; a.click();
}

function blobData(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);
  });
}
function dbOpen(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open("StoryStudioV3",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("projects");
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
async function dbOp(mode, value){
  const db=await dbOpen();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("projects",mode);
    const store=tx.objectStore("projects");
    const req=mode==="readonly"?store.get("current"):store.put(value,"current");
    tx.oncomplete=()=>{db.close();resolve(req.result)};
    tx.onerror=()=>{db.close();reject(tx.error)};
    tx.onabort=()=>reject(tx.error);
  });
}
const fieldIds=["charName","charDesc","charStyle","aspect","modelPick","strength"];
let selected=-1;
async function saveProject(){
  try{
    const fields={};fieldIds.forEach(id=>fields[id]=document.getElementById(id).value);
    await dbOp("readwrite",{fields,scenes,history,lockedSeed,refBase64});
    document.getElementById("saveStatus").textContent="Saved locally";
  }catch(e){document.getElementById("saveStatus").textContent="Save failed: "+e.message}
}
function showScene(i){
  if(!scenes[i])return;
  selected=i;const s=scenes[i];
  document.getElementById("view").src=s.url;
  document.getElementById("view").style.display="block";
  document.getElementById("ph").style.display="none";
  document.getElementById("currentStory").textContent=s.story;
  document.getElementById("sceneBadge").textContent="SCENE "+s.sceneNum;
  document.getElementById("srcBadge").textContent=s.source;
  document.querySelectorAll(".tl-item").forEach((el,n)=>el.classList.toggle("active",n===i));
}
const oldTimeline=renderTimeline;
renderTimeline=function(){
  oldTimeline();
  document.querySelectorAll(".tl-item").forEach((el,i)=>el.onclick=()=>showScene(i));
  if(scenes.length)showScene(scenes.length-1);
};
function toggleBoard(){document.querySelector(".right").classList.toggle("show")}
let regenBusy=false;
async function regen(){
  const i=selected;
  if(i<0||!scenes[i]||regenBusy)return;
  regenBusy=true;
  try{
    updateStatus("REGENERATING");
    const s=scenes[i];
    const r=await fetch("/api/image",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({prompt:s.imagePrompt,aspect:document.getElementById("aspect").value,
      seed:lockedSeed+i+1+Math.floor(Math.random()*100000),
      referenceImage:refBase64,model:document.getElementById("modelPick").value})});
    if(!r.ok)throw Error((await r.text()).slice(0,200));
    const blob=await r.blob();
    if(!blob.type.startsWith("image/"))throw Error("Not an image");
    s.url=await blobData(blob);s.source=r.headers.get("X-Source")||"KLEIN";
    renderTimeline();showScene(i);renderStoryboard();await saveProject();updateStatus("DONE");
  }catch(e){updateStatus("ERROR");alert(e.message)}
  finally{regenBusy=false}
}
(async()=>{
  try{
    const p=await dbOp("readonly");if(!p)return;
    fieldIds.forEach(id=>{if(p.fields && p.fields[id]!=null)document.getElementById(id).value=p.fields[id]});
    scenes=p.scenes||[];history=p.history||[];lockedSeed=p.lockedSeed||lockedSeed;refBase64=p.refBase64||null;
    if(refBase64){refPreview.src=refBase64;refPreview.style.display="block";refBox.classList.add("on");
      document.getElementById("faceStatus").textContent="REFERENCE LOADED";}
    renderTimeline();renderStoryboard();
    document.getElementById("sceneCount").textContent="SCENE "+scenes.length;
    document.getElementById("saveStatus").textContent="Project restored";
  }catch(e){document.getElementById("saveStatus").textContent="Restore failed"}
})();

</script>
</body></html>`;
