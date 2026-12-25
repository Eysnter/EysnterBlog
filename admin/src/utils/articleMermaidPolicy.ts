/** Only bounded local graph source is admitted. No author configuration, links,
 * HTML, URLs, or image/icon directives in a private unpublished preview. */
export function isSafeArticleMermaidSource(source: unknown): source is string {
 if(typeof source!=='string'||!source.trim()||source.length>10000||source.split(/\r?\n/).length>220)return false;
 const normalized=source.trim().replace(/^(?:%%(?!\{)[^\r\n]*\r?\n\s*)+/,'');
 if(!/^(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|xychart(?:-beta)?|pie|gantt|mindmap|timeline|journey|gitGraph|kanban|sankey(?:-beta)?)(?=\s|$)/i.test(normalized))return false;
 if(/%%\s*\{|(?:^|\n)\s*---\s*(?:\n|$)|<\/?[a-z!]|(?:https?|ftp|data|javascript|file|blob):|\/\/|@import|@\{\s*(?:img|image|icon)|\b(?:url|href|image|img|icon)\s*[:=(]|(?:^|[\n;])\s*(?:click|links?|callback)\b|\\(?:x|u)[a-f0-9]|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i.test(source))return false;
 return (source.match(/-->|==>|-\.-|->>|-->>|<--|\bclass\b|\bparticipant\b/g)||[]).length<=150;
}

/** Sanitize the graph strictly as an inert SVG image, not a live DOM fragment. */
export function sanitizeArticleMermaidSvg(raw:unknown):string|null {
 if(typeof raw!=='string'||raw.length>1500000||!/^\s*<svg\b/i.test(raw)||/<!DOCTYPE|<!ENTITY/i.test(raw))return null;
 const parsed=new DOMParser().parseFromString(raw,'image/svg+xml');
 const root=parsed.documentElement;
 if(root.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg'||parsed.querySelector('parsererror'))return null;
 const all=[root,...root.querySelectorAll('*')];if(all.length>12000)return null;
 const allowed=new Set('svg g path rect circle ellipse line polyline polygon text tspan textPath defs marker pattern linearGradient radialGradient stop clipPath mask filter feGaussianBlur feDropShadow feOffset feMerge feMergeNode feFlood feComposite title desc style symbol use'.split(' ').map(x=>x.toLowerCase()));
 const safeCss=(v:string)=>!/@(?:import|font-face|namespace|document)|(?:expression|javascript:|data:|https?:|file:|\/\/)|\\/i.test(v)&&![...v.matchAll(/url\s*\(([^)]*)\)/gi)].some(m=>!/^\s*['"]?#[a-z0-9_.:-]+['"]?\s*$/i.test(m[1]));
 for(const node of all){
  const tag=node.localName.toLowerCase();if(node.namespaceURI!=='http://www.w3.org/2000/svg'||!allowed.has(tag)){if(node===root)return null;node.remove();continue}
  if(tag==='style'&&!safeCss(node.textContent||'')){node.remove();continue}
  for(const a of [...node.attributes]){const k=a.name.toLowerCase();const v=a.value;if(k.startsWith('on')||['src','srcdoc','xml:base','target','data','download','ping'].includes(k)||(k==='href'||k==='xlink:href')&&!/^#[a-z0-9_.:-]+$/i.test(v)||(k==='style'||/url\s*\(/i.test(v))&&!safeCss(v))node.removeAttribute(a.name)}
 }
 return new XMLSerializer().serializeToString(root);
}
