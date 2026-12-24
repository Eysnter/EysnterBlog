import { basename, dirname, join, sep } from "node:path";
import { realpathSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Design-only banner proof: never fetch URLs or look outside this build's client tree.
export function verifiedDesignBannerAsset(src:string|undefined): boolean {
 if(!src||!/^\/(?:assets|images|_astro)\/[a-zA-Z0-9_./%~-]+\.(?:png|jpe?g|webp|avif|gif|svg)$/i.test(src)||src.includes("..")||/%(?:2e|2f|5c|0[0-9a-f])/i.test(src))return false;
 try {
  let current=dirname(fileURLToPath(import.meta.url));
  for(let i=0;i<4&&basename(current)!=="server";i++)current=dirname(current);
  if(basename(current)!=="server")return false;
  const root=realpathSync(join(current,"..","client"));
  const local=realpathSync(join(root,decodeURIComponent(src).slice(1)));
  if(!local.startsWith(root+sep))return false;
  const stat=statSync(local); return stat.isFile()&&stat.size>0;
 }catch{return false}
}
