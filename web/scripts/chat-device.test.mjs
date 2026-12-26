import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readDeviceMode,shouldNotifyChat,chatNoticeBody,chatNoticeUrl} from '../src/components/chat/chat-device.ts';
const base={roomId:1,messageId:2,author:'Alice',text:'secret',mention:false,own:false};
test('notifications opt in, hidden only, never own, mentions mode selective',()=>{
 assert.equal(readDeviceMode(null),'off');assert.equal(readDeviceMode('other'),'off');
 assert.equal(shouldNotifyChat('off',true,base),false);assert.equal(shouldNotifyChat('all',false,base),false);
 assert.equal(shouldNotifyChat('all',true,{...base,own:true}),false);assert.equal(shouldNotifyChat('mentions',true,base),false);
 assert.equal(shouldNotifyChat('mentions',true,{...base,mention:true}),true);assert.equal(shouldNotifyChat('all',true,base),true);
});
test('notifications are privacy friendly with strict local destinations',()=>{
 assert.equal(chatNoticeBody(base),'聊天室有一条新消息');assert.ok(!chatNoticeBody({...base,mention:true}).includes('secret'));
 assert.equal(chatNoticeUrl(base),'/chat/?room=1&msg=2');assert.equal(chatNoticeUrl({...base,roomId:0}),'/chat/');
 assert.equal(chatNoticeUrl({...base,messageId:1.5}),'/chat/');
});
