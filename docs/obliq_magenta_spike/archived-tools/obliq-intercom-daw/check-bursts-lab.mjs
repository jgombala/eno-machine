import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
const profile=await mkdtemp(resolve(".cache/obliq-intercom-daw/lab-check-"));
const chrome=spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",[
  "--headless=new","--no-first-run","--no-default-browser-check","--mute-audio","--disable-background-networking",
  "--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"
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
  const url="http://127.0.0.1:4176/listening-lab/?compare=fault-pressure-bursts&view=mel&t=7.8";
  await send("Page.navigate",{url});
  const probe=await until(async ()=>{
    const {result}=await send("Runtime.evaluate",{returnByValue:true,expression:`JSON.stringify(
      [...document.querySelectorAll(".deck")].map(deck=>({
        selected:deck.querySelector("select").value,
        caption:deck.querySelector("figcaption").textContent,
        download:deck.querySelector(".deck-download").getAttribute("href"),
        duration:deck.querySelector("audio").duration,
        position:deck.querySelector("audio").currentTime
      })))`});
    const state=JSON.parse(result.value??"[]");
    return state.length===2 && state.every(x=>x.caption.includes("Log-mel")&&x.duration>14&&x.position>7.7) && state;
  });
  assert.deepEqual(probe.map(x=>x.selected),["telemetryResetRef","faultPressureBursts"]);
  assert.deepEqual(probe.map(x=>x.download),["/listening-media/telemetry-reset-reference.wav","/listening-media/fault-pressure-bursts.wav"]);
  console.log(JSON.stringify(probe));
} finally {
  socket?.close();
  if(chrome.exitCode===null) {
    const closed=once(chrome,"exit");
    chrome.kill();
    await Promise.race([closed,delay(1500)]);
  }
  await rm(profile,{recursive:true,force:true,maxRetries:2});
}
