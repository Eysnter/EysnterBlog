const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const read = (path) => fs.readFileSync(path, 'utf8');
function load(path) {
  const result = {};
  new Function('require', 'exports', ts.transpileModule(read(path), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText)((name)=>name==='axios'?require(name):{},result);
  return result;
}
test('legacy classic preference always migrates to cozy without losing palette, density or navigation', () => {
  const {normalizeAdminUiStyle}=load('src/utils/adminUiStyle.ts');
  const style=normalizeAdminUiStyle({layoutMode:'classic',cozyPalette:'mint',density:'compact',cozyNavStyle:'dock'});
  assert.equal(style.layoutMode,'cozy');
  assert.equal(style.cozyPalette,'mint');
  assert.equal(style.density,'compact');
  assert.equal(style.cozyNavStyle,'dock');
});
test('Paper Island is separately selectable; retired classic layout stays removed',()=>{
  const {normalizeAdminUiStyle}=load('src/utils/adminUiStyle.ts');
  assert.equal(normalizeAdminUiStyle({layoutMode:'paper-island'}).layoutMode,'paper-island');
  assert.match(read('src/components/Layout.tsx'), /PaperIslandShell/);
  assert.doesNotMatch(read('src/components/Layout.tsx'), /<Sidebar\b|<TopIsland\b/);
  assert.doesNotMatch(read('src/pages/Dashboard.tsx'), /ClassicDashboard|layoutMode ===/);
  assert.doesNotMatch(read('src/components/CozyShell.tsx'), /handleSwitchClassic|切回经典|切换经典/);
  assert.doesNotMatch(read('src/pages/AdminStyle.tsx'), /经典纯色版|sidebarDefaultExpanded|islandPosition/);
});
test('branding keeps avatar separate from favicon',()=>{
  const {extractAdminBranding}=load('src/utils/branding.ts');
  const b=extractAdminBranding({site_icon:'/icon.png',profile_image:'/avatar.png'});
  assert.equal(b.siteIcon,'/icon.png');
  assert.equal(b.profileImage,'/avatar.png');
  assert.match(read('src/components/CozyShell.tsx'), /src=\{branding\.profileImage \|\| DEFAULT_PROFILE_IMAGE\}/);
});