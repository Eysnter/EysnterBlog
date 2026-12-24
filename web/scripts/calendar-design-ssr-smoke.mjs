import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(new URL('../../admin/package.json',import.meta.url))('jsdom');
const front=process.env.STUDIO_FIXTURE_FRONT||'http://127.0.0.1:13471';
for(const mode of ['light','dark'])for(const page of ['home','music']){
 const res=await fetch(front+'/_appearance-preview/',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://127.0.0.1:15173'},body:JSON.stringify({page,mode,purpose:'design',appearance:{sidebar:{enable:true,arrangement:'dual'},pageWidgets:{[page]:{left:[],right:[{id:'calendar',slot:'top'}]}}}})});
 assert.equal(res.status,200);
 const data=await res.json();const dom=new JSDOM(data.html);try{
  const card=dom.window.document.querySelector('[data-design-widget="calendar"] .m3-calendar');
  assert.ok(card,mode+' native calendar absent');
  const arrows=[...card.querySelectorAll('.m3-calendar__bar .m3-icon-button')];
  assert.equal(arrows.length,2);
  assert.equal(arrows.filter(b=>b.querySelector('svg path')).length,2,mode+' SSR month arrows should be native svg without hydration');
  assert.equal(card.querySelectorAll('.m3-calendar__weekday').length,7);
  assert.equal(card.querySelectorAll('.m3-calendar__day--today').length,1);
  assert.equal(arrows[0].disabled,false,mode+' previous published sample month should be enabled');
  assert.equal(arrows[1].disabled,true,mode+' future month must not imply published samples');
  const today=Number(card.querySelector('.m3-calendar__day--today').textContent);
  const marks=[...card.querySelectorAll('.m3-calendar__day--has-posts')].map(b=>Number(b.textContent));
  assert.ok(marks.every(day=>day<today),mode+' invented article dated today or later');
  if(today>1)assert.ok(marks.length>0,mode+' prior sample publication missing');
  console.log(mode,page,JSON.stringify({icons:arrows.length,days:card.querySelectorAll('.m3-calendar__day').length,today:card.querySelector('.m3-calendar__day--today').textContent,previousDisabled:arrows[0].disabled,nextDisabled:arrows[1].disabled}));
 }finally{dom.window.close()}
}
