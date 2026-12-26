import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {build} from "esbuild";
import {Buffer} from "node:buffer";
const origin="http://127.0.0.1:40191";
const output=await build({stdin:{contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import ChatRadioPanel from './src/components/chat/ChatRadioPanel';
const who=new URL(location.href).searchParams.get("who")||"a";
createRoot(document.getElementById("root")).render(<ChatRadioPanel roomId={1} token={who} identityId={who} canControl={who==="admin"}/>);
`,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,outdir:"fixture",platform:"browser"});
const js=output.outputFiles.find(x=>x.path.endsWith(".js")).text,
css=output.outputFiles.find(x=>x.path.endsWith(".css")).text;
function silentWav(){
 const rate=8000,seconds=30,n=rate*seconds*2,b=Buffer.alloc(n+44);
 b.write("RIFF",0);b.writeUInt32LE(n+36,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(n,40);return b;
}
const track=id=>({id,title:"Fixture "+id,artist:"Synthetic silence",duration_ms:30000,audio_url:"/music/radio/fixture-"+id+".wav",source_label:"Fixture",playable:true,has_lyrics:id===2});
let current=null,queue=[],revision=0,started=null,paused=false,offset=0,enabled=true,offline=false;
let rotation_mode="off",history=[],collections=new Map();
const snapshot=()=>({room_id:1,enabled,revision,rotation_mode,current,queue,paused,started_at_ms:started,position_ms:offset+(started&&!paused?Date.now()-started:0),server_time_ms:Date.now()});
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const context=await browser.newContext({viewport:{width:300,height:850}});
 await context.route("**/*",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:'<meta charset="UTF-8"><style>body{margin:8px;font:14px system-ui}'+css+'</style><div id="root"></div><script src="/fixture.js"></script>'});
  if(url.pathname==="/fixture.js")return route.fulfill({contentType:"text/javascript",body:js});
  if(url.pathname.startsWith("/music/radio/"))return route.fulfill({contentType:"audio/wav",body:silentWav()});
  const who=req.headers().authorization?.split(" ")[1];
  if(!url.pathname.startsWith("/api/chat/rooms/1/radio")||offline)return route.abort();
  assert.ok(url.pathname.endsWith("/"),"REST paths must have trailing slash: "+url.pathname);
  const routePath=url.pathname.replace(/\/+$/,"");
  const json=body=>route.fulfill({contentType:"application/json",body:JSON.stringify(body)});
  if(routePath.endsWith("/tracks")){
    const q=(url.searchParams.get("q")||"").toLowerCase(),id=url.searchParams.get("track_id");
    return json({enabled,tracks:[track(1),track(2),{...track(3),playable:false,audio_url:null,source_label:"仅来源"}].filter(t=>(!q||t.title.toLowerCase().includes(q))&&(!id||t.id===Number(id)))});
  }
  if(routePath.endsWith("/lyrics"))return json({lines:[{at_ms:0,text:"Synthetic fixture words"}]});
  if(routePath.endsWith("/history"))return json({items:history});
  if(routePath.endsWith("/library")){
    let data=collections.get(who)||{revision:0,favorites:[],playlists:[]};
    if(req.method()==="PUT"){data={...req.postDataJSON(),revision:data.revision+1};collections.set(who,data)}
    const ids=new Set([...data.favorites,...data.playlists.flatMap(p=>p.track_ids)]);
    return json({...data,tracks:[...ids].map(track)});
  }
  if(req.method()==="POST"&&routePath.endsWith("/requests")){
    const body=req.postDataJSON(),entry={request_id:body.request_id,requested_by:who,requested_by_name:who,track:track(body.track_id)};
    if(!current){current=entry;started=Date.now()}else queue.push(entry);revision++;
  }
  if(req.method()==="DELETE"){queue=queue.filter(e=>!routePath.endsWith(e.request_id));revision++}
  if(req.method()==="POST"&&routePath.endsWith("/control")){
    const {action}=req.postDataJSON();
    if(action==="pause"){offset+=Date.now()-started;started=null;paused=true}
    if(action==="resume"){started=Date.now();paused=false}
    if(action==="skip"){if(current)history.unshift({...current,ended_at_ms:Date.now(),reason:"skipped",track_id:current.track.id});current=queue.shift()||null;started=current?Date.now():null;offset=0;paused=false}
    revision++;
  }
  return json(snapshot());
 });
 const a=await context.newPage(),b=await context.newPage(),admin=await context.newPage();
 await Promise.all([a.goto(origin+"/?who=a"),b.goto(origin+"/?who=b"),admin.goto(origin+"/?who=admin")]);
 await a.getByRole("button",{name:"点歌 ＋"}).click();
 await a.getByText("Fixture 1",{exact:true}).waitFor();
 await a.getByRole("button",{name:"点歌 Fixture 1",exact:true}).click();
 await a.locator(".chat-radio-now-text").getByText("Fixture 1").waitFor();
 await b.locator(".chat-radio-now-text").getByText("Fixture 1").waitFor();
 assert.equal(await a.locator("audio").evaluate(x=>x.hasAttribute("src")),false,"no default autoplay");
 await Promise.all([a.getByRole("button",{name:"收听",exact:true}).click(),b.getByRole("button",{name:"收听",exact:true}).click()]);
 await a.waitForFunction(()=>document.querySelector("audio").currentTime>0&&!document.querySelector("audio").paused);
 await b.waitForFunction(()=>document.querySelector("audio").currentTime>0&&!document.querySelector("audio").paused);
 await new Promise(r=>setTimeout(r,1300));
 const times=await Promise.all([a,b].map(p=>p.locator("audio").evaluate(x=>x.currentTime)));
 assert.ok(Math.abs(times[0]-times[1])<1.2,"clients align "+times.join(","));
 await a.getByRole("button",{name:"点歌 Fixture 2",exact:true}).click();
 await a.getByRole("button",{name:"取消 Fixture 2"}).waitFor();
 await b.locator(".chat-radio-queue").getByText("Fixture 2").waitFor();
 assert.equal(await b.getByRole("button",{name:"取消 Fixture 2"}).count(),0);
 await a.getByRole("button",{name:"取消 Fixture 2"}).click();
 await a.getByText("还没有等待播放的曲目。").waitFor();
 await admin.getByRole("button",{name:"全房暂停"}).click();
 await b.waitForFunction(()=>document.querySelector("audio").paused);
 await admin.getByRole("button",{name:"全房恢复"}).click();
 await b.waitForFunction(()=>!document.querySelector("audio").paused);
 offline=true;
 await b.getByText("正在重连").waitFor();await b.waitForFunction(()=>document.querySelector("audio").paused);
 offline=false;
 await b.getByText("全房间同步").waitFor();await b.waitForFunction(()=>!document.querySelector("audio").paused);
 const c=await context.newPage();await c.goto(origin+"/?who=b");await c.locator(".chat-radio-now-text").getByText("Fixture 1").waitFor();
 assert.equal(await c.locator("audio").evaluate(x=>x.hasAttribute("src")),false,"new tab remains muted");
 assert.ok(await a.locator(".chat-radio").evaluate(el=>el.scrollWidth<=el.clientWidth),"mobile panel fits");
 await admin.getByRole("button",{name:"切歌"}).click();await b.getByText("等待下一首").waitFor();
 // Private selection and listening must not alter the shared room snapshot.
 await a.getByRole("button",{name:"私人聆听"}).click();
 await a.getByPlaceholder("歌曲、歌手或专辑").fill("Fixture 2");
 await a.getByRole("button",{name:"私人播放 Fixture 2",exact:true}).click();
 await a.getByRole("button",{name:"私人播放",exact:true}).click();
 await a.waitForFunction(()=>document.querySelector(".chat-radio-private audio")?.currentTime>0);
 await a.getByText("Synthetic fixture words").waitFor();
 assert.equal(current,null,"private listening cannot modify room");
 assert.equal(await b.locator("audio").evaluate(el=>el.paused),true,"other listener remains stopped");
 await a.getByRole("button",{name:"收藏 Fixture 2",exact:true}).click();
 await a.getByRole("button",{name:"取消收藏 Fixture 2",exact:true}).waitFor();
 await a.getByRole("button",{name:"收藏",exact:true}).click();
 await a.getByRole("button",{name:"私人播放 Fixture 2",exact:true}).waitFor();
 await a.getByRole("button",{name:"歌单",exact:true}).click();
 await a.getByRole("textbox",{name:"新歌单名称"}).fill("My playlist");
 await a.getByRole("button",{name:"新建",exact:true}).click();
 await a.getByRole("combobox",{name:"选择歌单"}).locator("option").filter({hasText:"My playlist"}).waitFor({state:"attached"});
 await a.getByRole("button",{name:"曲库",exact:true}).click();
 await a.getByRole("button",{name:"入歌单",exact:true}).click();
 await a.getByRole("button",{name:"歌单",exact:true}).click();
 await a.getByText("Fixture 2",{exact:true}).last().waitFor();
 assert.equal(collections.get("a").playlists[0].track_ids[0],2);
 assert.equal(collections.has("b"),false,"collections must use own token");
 await a.getByRole("button",{name:"历史",exact:true}).click();
 await a.locator(".chat-radio-track").getByText("Fixture 1",{exact:true}).waitFor();
 await a.getByRole("button",{name:"房间共听",exact:true}).click();
 assert.equal(await a.locator(".chat-radio-private audio").count(),0);
 console.log("PASS actual React panel: shared sync + private playback, synthetic authorized lyrics, private favorites/playlists, search, room history, reconnect and mobile fit");
}finally{await browser.close()}

