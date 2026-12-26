/** Isolated UI verification. Never forward an authentication or mutation request. */
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const origin=process.env.ACCOUNT_ADMIN_FRONT||"http://127.0.0.1:15173";
const browser=await chromium.launch({channel:"chrome",headless:true});
const user={id:90001,username:"synthetic-fixture",email:"fixture@example.test",full_name:"Synthetic fixture",is_active:true,is_superuser:true,created_at:"2026-01-01T00:00:00Z",updated_at:"2026-01-01T00:00:00Z"};
const own="synthetic-current-password",replacement="synthetic-replacement-password";
let refreshCalls=0,submissions=[],changed=false,unrecognizedMutations=[];
try{
 const page=await browser.newPage({viewport:{width:1360,height:850},reducedMotion:"reduce"});
 await page.route("**/*",route=>{
  const r=route.request(),u=new URL(r.url()),method=r.method();
  if(u.origin!==origin)return route.abort();
  const answer=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(data)});
  if(u.pathname.startsWith("/api/")){
   if(u.pathname==="/api/v1/auth/refresh"){refreshCalls++;return changed?answer({detail:"revoked"},401):answer({access_token:"synthetic-test-session",token_type:"bearer"});}
   if(u.pathname==="/api/v1/users/me"&&method==="GET")return answer(user);
   if(u.pathname==="/api/v1/auth/account"&&method==="PATCH"){
    const body=r.postDataJSON();submissions.push(body);
    assert.equal(r.headers().authorization,"Bearer synthetic-test-session");
    if(body.current_password!==own)return answer({detail:"当前密码错误"},403);
    changed=true;return answer({reauthenticate:true});
   }
   if(method!=="GET"){unrecognizedMutations.push(method+" "+u.pathname);return answer({detail:"blocked test"},403);}
   return answer({});
  }
  if(method!=="GET")return route.abort();
  return route.continue();
 });
 await page.goto(origin+"/account-security",{waitUntil:"domcontentloaded",timeout:30000});
 await page.getByRole("heading",{name:"账号安全",exact:true}).waitFor();
 const username=page.locator("#account-username"),newPass=page.locator("#account-new-password"),confirm=page.locator("#account-confirm-password"),current=page.locator("#account-current-password"),submit=page.getByRole("button",{name:"保存并重新登录"});
 await username.waitFor();assert.equal(await username.inputValue(),user.username);assert.equal(await submit.isDisabled(),true);
 await username.fill("new-fixture");await newPass.fill(replacement);await confirm.fill("mismatch");await current.fill(own);await submit.click();await page.getByRole("alert").filter({hasText:"两次输入"}).waitFor();assert.equal(submissions.length,0);
 await confirm.fill(replacement);await current.fill("wrong");await submit.click();await page.getByRole("alert").filter({hasText:"当前密码错误"}).waitFor();assert.equal(refreshCalls,1,"wrong password must not trigger refresh");assert.ok(page.url().endsWith("/account-security"));assert.equal(await current.inputValue(),"");
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await current.fill(own);await submit.click();await page.waitForURL("**/login",{timeout:10000});
 assert.deepEqual(submissions.at(-1),{current_password:own,username:"new-fixture",new_password:replacement});assert.equal(submissions.length,2);assert.deepEqual(unrecognizedMutations,[]);
 console.log("PASS real account route/form, local confirmation, wrong password stays on page without refresh, 390px layout, verified success signs out; all API writes intercepted");
}finally{await browser.close()}
