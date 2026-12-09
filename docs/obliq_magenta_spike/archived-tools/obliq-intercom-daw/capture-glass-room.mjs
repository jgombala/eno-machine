import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
const processorText = await readFile("packages/oblique-web/scripts/capture-relay-worklet.js","utf8");
const profile=await mkdtemp(resolve(".cache/obliq-intercom-daw/lab-check-"));
const chrome=spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",[
  "--headless=new","--no-first-run","--no-default-browser-check","--mute-audio","--disable-background-networking",
  "--autoplay-policy=no-user-gesture-required","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"
],{stdio:"ignore"});
let socket;
try {
  async function until(test,timeout=12000) {
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline) {
      const result=await test();
      if(result) return result;
      await delay(80);
    }
    throw new Error("Waiting for A/B plots timed out");
  }
  const portfile=await until(()=>readFile(join(profile,"DevToolsActivePort"),"utf8").catch(()=>null));
  const port=Number(portfile.split("\n")[0]);
  const pages=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
  socket=new WebSocket(pages.find(p=>p.type==="page").webSocketDebuggerUrl);
  await once(socket,"open");
  const active=new Map();
  let count=0;
  socket.addEventListener("message",({data})=>{
    const message=JSON.parse(data);
    const handlers=active.get(message.id);
    if (!handlers) return;
    active.delete(message.id);
    if (message.error) handlers.reject(new Error(message.error.message));
    else handlers.resolve(message.result);
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++count; active.set(id,{resolve,reject}); socket.send(JSON.stringify({id,method,params}));
  });
  const output=process.argv[2] ?? ".cache/obliq-intercom-daw/glass-room-repro.f32";
  const disableFeedback=process.argv.includes("--no-visual");
  const rooted="http://127.0.0.1:4176/";
  await send("Page.navigate",{url:rooted});
  const evaluate=async (expression)=>{
    const result=await send("Runtime.evaluate",{returnByValue:true,awaitPromise:true,expression});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  await until(()=>evaluate('document.readyState==="complete"&&crossOriginIsolated'));
  const state=await evaluate(`(async () => {
    const original=AudioNode.prototype.connect;
    const originalResume=AudioContext.prototype.resume;
    const src = ${JSON.stringify(processorText)};
    const moduleUrl=URL.createObjectURL(new Blob([src],{type:"text/javascript"}));
    const modules=new WeakSet();
    AudioContext.prototype.resume=async function(){
      await originalResume.call(this);
      if(!modules.has(this)){
        await this.audioWorklet.addModule(moduleUrl);
        modules.add(this);
      }
    };
    AudioNode.prototype.connect=function(dest,...args){
      if(this instanceof AudioWorkletNode && modules.has(this.context) && dest===this.context.destination &&
         this.port && !window.captureTap){
        const tap=new AudioWorkletNode(this.context,"capture-relay",{
          numberOfInputs:1,numberOfOutputs:0,processorOptions:{seconds:15.157894736842104}
        });
        tap.port.onmessage=({data})=>{window.roomCapture=data.samples;};
        window.captureTap=tap;
        original.call(this,tap);
      }
      return original.call(this,dest,...args);
    };
    location.hash="#/rooms/red-desert-relay";
    return true;
  })()`);
  assert.equal(state,true);
  await until(()=>evaluate('Boolean(document.querySelector("[data-transport]"))'));
  if(disableFeedback) await evaluate('document.querySelector("[data-feedback]").click()');
  await evaluate('document.querySelector("[data-transport]").click()');
  const payload=await until(()=>evaluate(`(() => {
    if(!window.roomCapture) return null;
    const bytes=new Uint8Array(window.roomCapture.buffer);
    let binary="";
    for(let offset=0;offset<bytes.length;offset+=8192) binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
    return {bytes:btoa(binary),renderer:document.querySelector("[data-renderer]").textContent};
  })()`),23000);
  assert.match(payload.renderer,/openDAW/);
  await writeFile(output,Buffer.from(payload.bytes,"base64"));
  console.log(output);
} finally {
  socket?.close();
  if(chrome.exitCode===null) {
    const closed=once(chrome,"exit");
    chrome.kill();
    await Promise.race([closed,delay(1500)]);
  }
  await rm(profile,{recursive:true,force:true,maxRetries:2});
}
