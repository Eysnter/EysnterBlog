import assert from "node:assert/strict";
import {test} from "node:test";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {build} from "esbuild";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
const bundle=await build({
 entryPoints:[fileURLToPath(new URL("../src/components/island-journal/IslandClockStats.tsx",import.meta.url))],
 bundle:true,write:false,format:"cjs",platform:"node",external:["react","react/jsx-runtime","react-dom","react-dom/server"],loader:{".css":"empty"},jsx:"automatic"
});
const m={exports:{}};
new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports);
const {IslandClockWidget}=m.exports;
const render=(style)=>renderToStaticMarkup(React.createElement(IslandClockWidget,{style,title:"测试时钟",t:s=>s,language:"zh-CN",isPreview:true}));
test("four Island clock styles have independent card shells, not only a changed display",()=>{
 for(const [style,scene] of [["digital","ij-clock-sun-scene"],["analog","ij-clock-harbor-hanger"],["flip","ij-clock-mail-postmark"],["lcd","ij-clock-binder-rings"]]){
   const html=render(style);assert.match(html,new RegExp("ij-clock-widget--"+style));assert.match(html,new RegExp(scene));assert.match(html,new RegExp("data-island-clock-style=\""+style+"\""));
 }
});
test("all four variants retain custom title, time and date",()=>{
 for(const style of ["digital","analog","flip","lcd"]){
   const html=render(style);assert.match(html,/测试时钟/);assert.match(html,/dateTime="2026-12-26"/i);
   assert.match(html,/aria-label="14:30:15"/);
 }
});
