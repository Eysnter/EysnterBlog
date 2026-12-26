/** Matches the published article's non-whitespace body-source count.
 * Markdown syntax and code are counted; metadata and whitespace are not. */
const WHITESPACE=/[\t\n\r\f\v \u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/u;
export function articleReadingStats(body:string){
  let characters=0;
  for(const char of body)if(!WHITESPACE.test(char))characters++;
  return {characters,minutes:Math.max(1,Math.ceil(characters/250))};
}