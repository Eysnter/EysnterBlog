import assert from 'node:assert/strict';
import test from 'node:test';
import {trustedPreviewOrigin} from '../src/utils/previewOriginPolicy.ts';
test('only exact loopback and production admin origins resolve to distinct public renderer',()=>{
 assert.equal(trustedPreviewOrigin('http://127.0.0.1:15173'),'http://127.0.0.1:13471');
 assert.equal(trustedPreviewOrigin('http://localhost:15173'),'http://localhost:13471');
 assert.equal(trustedPreviewOrigin('https://admin.eysnter.cn'),'https://blog.eysnter.cn');
 for(const origin of ['http://admin.eysnter.cn','https://admin.eysnter.cn:443','https://admin.eysnter.cn:8443','https://admin.eysnter.cn/','https://admin.eysnter.cn.evil.example','https://blog.eysnter.cn','https://foo.admin.eysnter.cn','https://u:p@admin.eysnter.cn','http://localhost:13471','http://127.0.0.1:15174','https://127.0.0.1:15173','null',''])assert.equal(trustedPreviewOrigin(origin),null,origin);
});