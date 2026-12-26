import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeChatShareHref,decodeChatShareFragment,formatChatShareDraft,normalizeChatShareDraft} from '../src/components/chat/chat-share.ts';
const origin='https://blog.eysnter.cn';
test('expressed share intent stays local, unicode round trips and no query secrets',()=>{
 const href=makeChatShareHref({kind:'article',title:'海岛 ☕',url:origin+'/posts/diary/?preview_token=secret#read',description:'日记'},origin);
 assert.ok(href.startsWith('/chat/#share='));assert.ok(!href.includes('secret'));
 const draft=decodeChatShareFragment(href.slice(href.indexOf('#')),origin);
 assert.deepEqual(draft,{kind:'article',title:'海岛 ☕',url:'/posts/diary/#read',description:'日记'});
 assert.match(formatChatShareDraft(draft),/^\[EYS:share\] /);
});
test('reject foreign, traversal, admin/private routes, forged hashes',()=>{
 for(const url of ['https://evil.example/posts/x','//evil.example/posts/x','/posts/../api/chat/session','/posts/%2e%2e/admin','javascript:alert(1)','/api/chat/rooms','/posts/%2F..%2fadmin','/posts/\\evil'])assert.equal(normalizeChatShareDraft({kind:'article',title:'x',url},origin),null,url);
 assert.equal(decodeChatShareFragment('#chat-owner=abc',origin),null);
 assert.equal(decodeChatShareFragment('#share='+('A'.repeat(5000)),origin),null);
});
test('stable content targets use safe anchors, not secret queries or positional indexes',async()=>{
 const {chatItemAnchor,chatItemUrl,chatItemTarget,chatTrackItemId}=await import('../src/components/chat/chat-share.ts');
 assert.equal(chatItemUrl('friend',12),'/friends/#friend-12');assert.equal(chatItemUrl('circle',23),'/circle/#circle-23');
 assert.equal(chatItemUrl('moment','2026-12-30'),'/moments/#moment-2026-12-30');
 const track=chatTrackItemId('local-default','local:miku-1');const anchor=chatItemAnchor('music',track);assert.match(anchor,/^track-[A-Za-z0-9_-]+$/);
 assert.equal(chatItemTarget('music','#'+anchor),anchor);assert.notEqual(chatItemAnchor('music',track),chatItemAnchor('music',chatTrackItemId('another','local:miku-1')));
 assert.equal(chatItemTarget('friend','#circle-12'),'');assert.equal(chatItemUrl('music','x'.repeat(800)),'/music/');
});
