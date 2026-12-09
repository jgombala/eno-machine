import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,readFile,rm} from "node:fs/promises";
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
  const url="http://127.0.0.1:4176/";
  await send("Page.navigate",{url});
  await until(async ()=>{
    const {result}=await send("Runtime.evaluate",{returnByValue:true,expression:'document.readyState==="complete"&&crossOriginIsolated'});
    return result.value;
  });
  const result=await send("Runtime.evaluate",{
    returnByValue:true,awaitPromise:true,expression:`(async () => {
      const {createGlassChamberAudio}=await import("/room/generated/glass-chamber/rack.js");
      const processorSrc = ${JSON.stringify(processorText)};
      const moduleUrl=URL.createObjectURL(new Blob([processorSrc],{type:"text/javascript"}));
      const captures=[];
      try {
        for (const name of ["base","no-impact","extra-impact","morph"]) {
          const context=new AudioContext({sampleRate:48000});
          await context.resume();
          await context.audioWorklet.addModule(moduleUrl);
          const tap=new AudioWorkletNode(context,"capture-relay",{numberOfInputs:1,numberOfOutputs:0,processorOptions:{seconds:2.5}});
          const recorder=new Promise((resolve,reject)=>{
            tap.port.onmessage=({data})=>resolve(data.samples);
            setTimeout(()=>reject(new Error(name+" audio capture timed out")),7000);
          });
          const audio=await createGlassChamberAudio({context,destination:tap,onTelemetry:()=>{},onCue:()=>{}});
          if(name==="no-impact") audio.setPatternStep("impact",0,0,false);
          if(name==="extra-impact") audio.setPatternStep("impact",0,2,true);
          if(name==="morph") {
            audio.setParameter(14,1); audio.setParameter(15,1); audio.setParameter(16,1);
          }
          try {
            await audio.start();
            const wave=await recorder;
            let peak=0, difference=0;
            const base=captures[0]?.wave;
            for(let i=0;i<wave.length;i++) {
              peak=Math.max(peak,Math.abs(wave[i]));
              difference+=base?(wave[i]-base[i])**2:0;
            }
            captures.push({name,peak,difference:Math.sqrt(difference/wave.length),wave});
          } finally {
            audio.dispose();
            await context.close();
          }
        }
        return captures.map(({name,peak,difference})=>({name,peak,difference}));
      } finally {URL.revokeObjectURL(moduleUrl);}
    })()`
  });
  if(result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  for(const take of result.result.value) {
    assert.ok(take.peak < .99 && take.peak > .015, take.name+" peak "+take.peak);
    if(take.name!=="base") assert.ok(take.difference>.0003, take.name+" changed the rendered audio");
  }
  console.log(JSON.stringify(result.result.value));
} finally {
  socket?.close();
  if(chrome.exitCode===null) {
    const closed=once(chrome,"exit");
    chrome.kill();
    await Promise.race([closed,delay(1500)]);
  }
  await rm(profile,{recursive:true,force:true,maxRetries:2});
}
