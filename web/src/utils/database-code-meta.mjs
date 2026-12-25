/** A small allowlist for authored Expressive Code metadata. EC's own parser
 * handles rendering; this layer limits inputs before it encounters RegExp,
 * ranges/labels or optional plugins. Unknown properties are ignored. */
const booleanKeys=new Set(["wrap","preserveIndent","showLineNumbers"]);
const markerKeys=new Set(["mark","ins","del"]);
function safeRegex(raw,code){
 if(raw.length>128||code.split("\n").some(line=>line.length>1024))return false;
 let inClass=false,quantifiers=0;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c==="\\"){
   const next=raw[++i];if(!next||!/[dDwWsS\\/.[\]{}()*+?^$|\-]/.test(next))return false;
   continue;
  }
  if(c==="["&&!inClass){inClass=true;continue}
  if(c==="]"&&inClass){inClass=false;continue}
  if(inClass){if(c==="[")return false;continue}
  if("()|{}".includes(c))return false;
  if("*+?".includes(c)){if(++quantifiers>1||raw[i-1]!==".")return false}
 }
 if(inClass)return false;
 // Only bounded, simple, single-wildcard or character-class regex. No
 // lookaround, capturing groups, backreferences or user-set flags.
 try{new RegExp(raw);return true}catch{return false}
}
function splitItems(input,delimiter){
 const result=[];let start=0,quote="",escaped=false;
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(escaped){escaped=false;continue}
  if(c==="\\"){escaped=true;continue}
  if(quote){if(c===quote)quote="";continue}
  if(c==='"'||c==="'"){quote=c;continue}
  if(c===delimiter){result.push(input.slice(start,i).trim());start=i+1}
 }
 if(quote||escaped)return null;
 result.push(input.slice(start).trim());return result;
}
function safeRanges(raw,lineCount){
 const items=splitItems(raw,",");if(!items||items.length===0||items.length>24)return false;
 return items.every(item=>{
  const m=/^(?:(?:"(?:[^"\\]|\\["\\]){0,160}"|'(?:[^'\\]|\\['\\]){0,160}')\s*:\s*)?(\d{1,6})(?:\s*-\s*(\d{1,6}))?$/.exec(item);
  return !!m&&Number(m[1])>=1&&Number(m[2]||m[1])>=Number(m[1])&&Number(m[2]||m[1])<=Math.min(lineCount,2000);
 });
}
function scanToken(input,index){
 let i=index;while(i<input.length&&!/[\s=]/.test(input[i])&&!['{','"',"'",'/'].includes(input[i]))i++;
 let key="";
 if(i>index&&input[i]==="="){key=input.slice(index,i);i++}
 else if(i>index)return {key:input.slice(index,i),value:"",kind:"bare",end:i};
 const first=input[i];
 if(first!=='"'&&first!=="'"&&first!=='{'&&first!=='/'){
  const start=i;while(i<input.length&&!/\s/.test(input[i]))i++;
  return {key,value:input.slice(start,i),kind:"plain",end:Math.max(i,index+1)};
 }
 const close=first==='{'?'}':first;let quote="",escaped=false;
 for(let j=i+1;j<input.length;j++){
  const c=input[j];if(escaped){escaped=false;continue}if(c==="\\"){escaped=true;continue}
  if(first==='{'){
   if(quote){if(c===quote)quote="";continue}
   if(c==='"'||c==="'"){quote=c;continue}
  }
  if(c===close)return {key,value:input.slice(i+1,j),kind:first,end:j+1};
 }
 return {key,value:"",kind:"invalid",end:input.length};
}
export function safeDatabaseCodeMeta(value,code){
 if(typeof value!=="string"||value.length>2048||/[\u0000-\u001f\u007f]/.test(value))return "";
 const result=[];let regexes=0;const lines=code.split("\n").length;
 for(let i=0;i<value.length&&result.length<24;){
  if(/\s/.test(value[i])){i++;continue}
  const t=scanToken(value,i),raw=value.slice(i,t.end);i=t.end;
  if(t.kind==="invalid")break;
  if(i<value.length&&!/\s/.test(value[i])){while(i<value.length&&!/\s/.test(value[i]))i++;continue}
  if(t.kind==="bare"&&booleanKeys.has(t.key)){result.push(raw);continue}
  if(t.kind==="plain"&&booleanKeys.has(t.key)&&/^(?:true|false)$/.test(t.value)){result.push(raw);continue}
  if(t.kind==="plain"&&t.key==="startLineNumber"&&/^\d{1,5}$/.test(t.value)&&Number(t.value)>=1){result.push(raw);continue}
  if(t.kind==="{"&&(!t.key||markerKeys.has(t.key)||t.key==="collapse")&&safeRanges(t.value,lines)){result.push(raw);continue}
  if(t.kind==="/"&&(!t.key||markerKeys.has(t.key))&&regexes<4&&safeRegex(t.value,code)){regexes++;result.push(raw);continue}
  if(t.kind==='"'||t.kind==="'"){
   if(t.value.length>192)continue;
   if(!t.key||markerKeys.has(t.key)||t.key==="title"){result.push(raw);continue}
   if(t.key==="frame"&&["none","code","terminal","auto"].includes(t.value)){result.push(raw);continue}
   if(t.key==="lang"&&/^[A-Za-z0-9_+-]{1,30}$/.test(t.value)){result.push(raw);continue}
  }
  if(t.kind==="plain"&&t.key==="frame"&&["none","code","terminal","auto"].includes(t.value))result.push(raw);
  if(t.kind==="plain"&&t.key==="lang"&&/^[A-Za-z0-9_+-]{1,30}$/.test(t.value))result.push(raw);
 }
 return result.join(" ");
}
