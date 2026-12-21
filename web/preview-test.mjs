import {chromium} from "@playwright/test";
import {readFileSync} from "node:fs";
const browser=await chromium.launch({channel:"chrome",headless:true});
const page=await browser.newPage();
page.setDefaultTimeout(9000);
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log(r.status(),new URL(r.url()).pathname)});
try{
 const admin='http://127.0.0.1:15173';
 await page.goto(admin+'/login');
 await page.getByPlaceholder('请输入用户名').fill('preview');
 await page.getByPlaceholder('请输入密码').fill(readFileSync('../.local/admin.txt','utf8').trim());
 await page.locator('button[type="submit"]').click();
 await page.waitForURL(/dashboard/);
 await page.goto(admin+'/md-files/new');
 const name='融合测试 '+Date.now();
 await page.getByPlaceholder('请输入文章标题').fill(name);
 await page.getByPlaceholder('例如: my-article.md').fill('example.md');
 await page.locator('#content').fill('## 刷新即可阅读\n\n**粗体** 和 `行内代码`\n\n|语言|示例|\n|---|---|\n|SQL|查询|\n\n```mysql\nSELECT 1;\n```\n\n$E=mc^2$\n\n```mermaid\ngraph TD\nA-->B\n```');
 await page.getByText('公开发布',{exact:true}).click();
 await page.screenshot({path:'../.local/editor.png'});
 await page.getByText('保存文章',{exact:true}).click();
 await page.waitForURL('**/md-files');
 await page.goto('http://127.0.0.1:13471/');
 await page.getByText(name,{exact:true}).first().click();
 await page.locator('article h2').first().waitFor();
 console.log(page.url(), await page.locator('article[data-revision]').innerText());
 await page.screenshot({path:'../.local/post.png'});
} catch(e){console.log(page.url(),e.message.slice(0,350));process.exitCode=1}
finally{await browser.close()}
