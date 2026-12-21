import MarkdownIt from "markdown-it";
import {createRenderer} from "astro-expressive-code";
import {toHtml} from "@expressive-code/core/hast";
import {pluginLineNumbers} from "@expressive-code/plugin-line-numbers";
import katex from "katex";
import {expressiveCodeShared} from "../config/integrationsConfig";

const renderer = createRenderer({
 ...expressiveCodeShared,
 frames:{showCopyToClipboardButton:true},
 plugins:[pluginLineNumbers()],
});

export async function renderArticle(source:string) {
 const md = new MarkdownIt({html:false,maxNesting:20});
 const image = md.renderer.rules.image!;
 md.renderer.rules.image = (tokens,i,opts,env,self)=>{
  const src = String(tokens[i].attrGet("src") || "");
  return /^https:\/\//i.test(src) ? image(tokens,i,opts,env,self) : md.utils.escapeHtml(tokens[i].content);
 };
 md.inline.ruler.before("escape","math",(state,silent)=>{
  if (state.src[state.pos]!=="$") return false;
  const delimiter=state.src.startsWith("$$",state.pos)?"$$":"$";
  const start=state.pos+delimiter.length;
  const end=state.src.indexOf(delimiter,start);
  if(end<=start||end-start>2048) return false;
  if(!silent){
   const token=state.push("math","",0);
   token.content=state.src.slice(start,end);
   token.markup=delimiter;
  }
  state.pos=end+delimiter.length;
  return true;
 });
 md.renderer.rules.math=(tokens,i)=>katex.renderToString(tokens[i].content,{
  displayMode:tokens[i].markup==="$$",trust:false,throwOnError:false,maxExpand:100,maxSize:10,
 });
 const tokens=md.parse(source,{});
 const {ec,baseStyles,themeStyles,jsModules}=await renderer;
 const styles=new Set<string>();
 const blocks=new Map<number,string>();
 const fallback=md.renderer.rules.fence!;
 md.renderer.rules.fence=(ts,i,o,e,s)=>blocks.get(i)??fallback(ts,i,o,e,s);
 const headings: {slug:string;depth:number;text:string}[]=[];
 for(const [i,t] of tokens.entries()){
  if(t.type==="heading_open"){
   const slug="section-"+(headings.length+1);
   t.attrSet("id",slug);
   headings.push({slug,depth:Number(t.tag.slice(1)),text:tokens[i+1].content});
  }
  if(t.type!=="fence"||t.content.length>32000||blocks.size>=40) continue;
  const lang=t.info.trim().split(/\s/)[0].toLowerCase();
  if(!/^(java|mysql|sql|js|ts|python|json|bash|css|html|ansi|text)$/.test(lang)) continue;
  const result=await ec.render({code:t.content,language:lang==="mysql"?"sql":lang});
  for(const style of result.styles) styles.add(style);
  blocks.set(i,toHtml(result.renderedGroupAst));
 }
 return {html:md.renderer.render(tokens,md.options,{}),headings,
  css:blocks.size?[baseStyles,themeStyles,...styles].join("\n"):"",
  scripts:blocks.size?jsModules:[]};
}


const fragments = new Map<string, Awaited<ReturnType<typeof renderArticle>>>();

// The route rechecks publication and retrieves the current revision before every lookup.
export async function renderRevision(revision: string, source: string) {
 const hit = fragments.get(revision);
 if (hit) return hit;
 const result = await renderArticle(source);
 if (result.html.length + result.css.length <= 1_000_000) {
  if (fragments.size >= 16) fragments.delete(fragments.keys().next().value!);
  fragments.set(revision, result);
 }
 return result;
}
