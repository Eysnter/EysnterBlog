import {expect,test} from "@playwright/test";
test("external legacy analytics does not mount in either theme",async ({page})=>{
 const legacy:string[]=[];
 await page.route("**/*",async route=>{
  const url=route.request().url();
  if(/oddmisc|\/umami\/|\/api\/v1\/site-stats\/(?:visitors|detailed)/i.test(url)){legacy.push(url);return route.abort();}
  if(route.request().method()!=="GET")return route.abort();
  return route.continue();
 });
 for(const theme of ["shirone","island-journal"]){
  await page.goto("/?siteTheme="+theme);
  await expect(page.locator("[data-shirone-umami]")).toHaveCount(0);
  await expect(page.locator('script[src*="umami"],script[src*="oddmisc"]')).toHaveCount(0);
  if(theme==="island-journal")await expect(page.locator("html")).toHaveAttribute("data-site-theme",theme); else await expect(page.locator("html[data-site-theme=island-journal]")).toHaveCount(0);
 }
 expect(legacy).toEqual([]);
});
