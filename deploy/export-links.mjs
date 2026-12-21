import fs from "node:fs";
const root=new URL("../.local/phase3/",import.meta.url);
const items=JSON.parse(fs.readFileSync(new URL("comparison.json",root),"utf8"));
const links=items.filter(x=>x.public && x.verified && ["exact","conflict"].includes(x.state))
 .map(({old,name,state})=>({old,name,state}));
if(links.length!==14 || new Set(links.map(x=>x.old)).size!==14 || new Set(links.map(x=>x.name)).size!==14)
 throw Error("Unexpected migration inventory");
fs.writeFileSync(new URL("links.json",root),JSON.stringify(links,null,2));
