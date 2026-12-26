import assert from "node:assert/strict";
import {renderChatMarkdown,parseChatShare} from "../src/components/chat/chat-rich.ts";
const output=renderChatMarkdown("**bold**\n\n> quote\n\n```js\nconst a = 1;\n```\n<script>alert(1)</script>\n![x](https://example.com/track.png)\n[x](javascript:alert(1))\n[ok](https://example.com)");
assert.match(output,/<strong>bold<\/strong>/);assert.match(output,/<blockquote>/);assert.match(output,/<pre>/);assert.doesNotMatch(output,/<script|<img|href="javascript:/i);assert.match(output,/rel="nofollow noopener noreferrer"/);
assert.equal(parseChatShare("[EYS:share] "+JSON.stringify({kind:"article",title:"My Article",url:"/posts/my-article/"}))?.url,"/posts/my-article/");
assert.equal(parseChatShare("[EYS:share] "+JSON.stringify({kind:"article",title:"X",url:"//example.com/x"})),null);
assert.equal(parseChatShare("[EYS:share] "+JSON.stringify({kind:"music",title:"X",url:"https://example.com/x"})),null);
console.log("PASS Markdown escaping, safe links and same-site shares");
