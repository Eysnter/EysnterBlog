import {unified} from 'unified';
import remarkParse from 'remark-parse';
import {approvedArticleImageOrigin,resolveArticlePreviewImage} from './articleMarkdownPreviewProtocol.ts';

interface MarkdownImageNode {type:string;url?:string;identifier?:string;children?:MarkdownImageNode[]}
/** Deliberately only invoked on explicit approval click. Parse the current body
 * and cover locally, excluding code/examples, normal hyperlinks and raw HTML.
 * Returned exact public-looking origins are a snapshot, not an ongoing grant. */
export function collectExternalImageOrigins(markdown:string,cover?:string):string[]{
 const refs=new Map<string,string>(),urls:string[]=[];
 const ast=unified().use(remarkParse).parse((typeof markdown==='string'?markdown:'').slice(0,300_000)) as MarkdownImageNode;
 const walk=(node:MarkdownImageNode,visit:(n:MarkdownImageNode)=>void)=>{visit(node);for(const child of node.children??[])walk(child,visit)};
 walk(ast,n=>{if(n.type==='definition'&&n.identifier&&n.url&&!refs.has(n.identifier))refs.set(n.identifier,n.url)});
 walk(ast,n=>{if(n.type==='image'&&n.url)urls.push(n.url);if(n.type==='imageReference'&&n.identifier){const url=refs.get(n.identifier);if(url)urls.push(url)}});
 if(cover)urls.push(cover);
 const origins=new Set<string>();
 for(const raw of urls){if(!/^https?:\/\//i.test(raw))continue;try{const u=new URL(raw),origin=approvedArticleImageOrigin(u.origin);if(!origin)continue;
  const resolved=resolveArticlePreviewImage(raw,{publicOrigin:'https://blog.eysnter.cn',allowOwnedImages:true,allowPublicImages:true,approvedImageOrigins:[origin]});
  if(resolved?.kind==='third-party')origins.add(origin);if(origins.size>=24)break;
 }catch{/* literal invalid URL remains a placeholder */}}
 return [...origins];
}