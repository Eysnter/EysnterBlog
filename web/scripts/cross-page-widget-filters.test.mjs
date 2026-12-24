import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from '../../admin/node_modules/jsdom/lib/api.js';

const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const script=(name)=>read('../src/pages/'+name+'.astro').match(/<script is:inline define:vars=\{\{.*?\}\}>([\s\S]*?)<\/script>/)[1];
const tag='前端 & UI';
const friends='<main data-friends-root><input id="fr-search-input"><div id="fr-filter-chips"><button class="fr-chip active" data-filter-type="all" data-filter-val="">全部</button><button class="fr-chip" data-filter-type="tag" data-filter-val="前端 &amp; UI">标签</button></div><span id="fr-match-info"></span><p id="fr-no-match"></p><a id="a" data-friend-card data-tags="前端 &amp; ui"></a><a id="b" data-friend-card data-tags="后端"></a></main>';
const items=[{link_id:7,title:'alpha',friend_name:'Alpha',article_url:'/a',friend_url:'/a'},{link_id:9,title:'beta',friend_name:'Beta',article_url:'/b',friend_url:'/b'},{link_id:null,is_own_site:true,title:'own',friend_name:'Own',article_url:'/own',friend_url:'/'}];
function fixture(markup,url,source,vars){
 const dom=new JSDOM(markup,{url,runScripts:'outside-only'});
 Object.assign(dom.window,vars);dom.window.fetch=()=>{throw new Error('Unexpected network')};
 dom.window.eval(source);return dom;
}
test('friend tag encoded correctly and real owner applies tag while native all still resets',()=>{
 assert.match(read('../src/components/widgets/FriendWidgets.astro'),/\/friends\/\?tag=\$\{encodeURIComponent\(tag\)\}#fr-card-grid/);
 const dom=fixture(friends,'https://example.invalid/friends/?tag='+encodeURIComponent(tag)+'#fr-card-grid',script('friends'),{siteCardPayload:{}});
 try{
  const d=dom.window.document;
  assert.equal(d.querySelector('#a').style.display,'');
  assert.equal(d.querySelector('#b').style.display,'none');
  assert.equal(d.querySelector('.fr-chip.active').dataset.filterVal,tag);
  d.querySelector('[data-filter-type="all"]').click();assert.equal(d.querySelector('#b').style.display,'');
 }finally{dom.window.close()}
});
test('unrecognized friend tag is ignored',()=>{
 const dom=fixture(friends,'https://example.invalid/friends/?tag=%3Cscript%3E',script('friends'),{siteCardPayload:{}});
 try{assert.equal(dom.window.document.querySelector('.fr-chip.active').dataset.filterType,'all')}
 finally{dom.window.close()}
});
const circle=(buttons)=>'<main data-circle-root><div id="fc-article-grid"><article>initial fallback</article></div><span id="fc-filter-indicator"></span>'+(buttons?'<button data-source-filter="all">All</button><button data-source-filter="7"><span class="fc-source-name">Alpha</span></button>':'')+'</main>';
const vars={initialArticles:items,initialSources:[{id:7,name:'Alpha'},{id:9,name:'Beta'}]};
test('source and rank href carry selected ID; actual owner filters by ID even when source widget removed',()=>{
 const sourceMarkup=read('../src/components/widgets/CircleWidgets.astro');
 assert.equal((sourceMarkup.match(/\/circle\/\?source=\$\{encodeURIComponent\(String\(src.id\)\)\}#fc-article-grid/g)||[]).length,2);
 assert.match(sourceMarkup,/\/circle\/\?source=own#fc-article-grid/);
 const dom=fixture(circle(false),'https://example.invalid/circle/?source=7#fc-article-grid',script('circle'),vars);
 try{
  const d=dom.window.document;
  assert.deepEqual([...d.querySelectorAll('.fc-art-title')].map(x=>x.textContent),['alpha']);
  assert.match(d.querySelector('#fc-filter-indicator').textContent,/Alpha/);
  assert.equal(d.querySelector('.fc-filter-clear-link').getAttribute('href'),'/circle/#fc-article-grid');
 }finally{dom.window.close()}
});
test('own source and unknown IDs; native all remains functional',()=>{
 let dom=fixture(circle(true),'https://example.invalid/circle/?source=own',script('circle'),vars);
 try{
  const d=dom.window.document;assert.deepEqual([...d.querySelectorAll('.fc-art-title')].map(x=>x.textContent),['own']);
  d.querySelector('[data-source-filter="all"]').click();assert.equal(d.querySelectorAll('.fc-art-title').length,3)
 }finally{dom.window.close()}
 dom=fixture(circle(false),'https://example.invalid/circle/?source=999999',script('circle'),vars);
 try{assert.equal(dom.window.document.querySelector('#fc-article-grid').textContent,'initial fallback')}
 finally{dom.window.close()}
});
