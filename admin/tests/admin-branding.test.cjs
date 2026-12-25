const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const exportsObj = {};
new Function('require','exports',ts.transpileModule(fs.readFileSync('src/utils/branding.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,exportsObj);
const { extractAdminBranding, DEFAULT_ADMIN_BRANDING, DEFAULT_PROFILE_IMAGE } = exportsObj;
test('clean installation uses coherent branding and local profile fallback without changing favicon', () => {
  const result = extractAdminBranding(null);
  assert.equal(result.brandName, 'Eysnter Blog');
  assert.ok(result.pageTitle.startsWith('Eysnter Blog '));
  assert.equal(result.loginSubtitle.split(' Blog').length,2);
  assert.equal(result.siteIcon,null);
  assert.equal(DEFAULT_PROFILE_IMAGE,'/images/default-profile.png');
  assert.deepEqual(result, DEFAULT_ADMIN_BRANDING);
});
test('site name is the fallback while explicit saved admin branding and icon win', () => {
  assert.equal(extractAdminBranding({site_name:'My Studio'}).brandName,'My Studio');
  const fields = {brandName:'Saved',pageTitle:'Saved Title',loginSubtitle:'Saved Subtitle'};
  assert.deepEqual(extractAdminBranding({site_name:'Other',site_icon:'/logo.png',appearance_settings:{admin:fields}}),{...fields,siteIcon:'/logo.png',profileImage:null});
});
