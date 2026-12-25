import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
test('retired footer orbit is not rendered on any page or offered in admin',()=>{
 assert.doesNotMatch(read('web/src/components/organisms/Footer.astro'),/FooterOrbitSphere|footerOrbitEnable/);
 assert.doesNotMatch(read('admin/src/components/AppearanceSkinAndEffects.tsx'),/footerOrbitEnable/);
 assert.equal(existsSync(new URL('web/src/components/organisms/FooterOrbitSphere.astro',root)),false);
});
test('normalizing old configuration does not restore the retired feature',()=>{
 assert.doesNotMatch(read('web/src/utils/appearance.ts'),/footerOrbitEnable/);
 assert.doesNotMatch(read('admin/src/pages/Appearance.tsx'),/footerOrbitEnable/);
});
