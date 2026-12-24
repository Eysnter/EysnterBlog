// Geometry uses actual wrapped textarea lines, not total document progress.
export function readingAnchor(height: number): number {
  return Math.min(80, Math.max(0, height * .2));
}

export function sourceLineAtPosition(value: string, position: number): number {
  let line = 1;
  const end = Math.max(0, Math.min(value.length, position));
  for (let i = 0; i < end; i++) if (value.charCodeAt(i) === 10) line++;
  return line;
}

export function sourceLineAtOffset(offsets: readonly number[], offset: number): number {
  const count = offsets.length - 1;
  if (count <= 0 || offset <= offsets[0]) return 1;
  if (offset >= offsets[count]) return count;
  let lo = 0, hi = count;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (offsets[mid] <= offset) lo = mid;
    else hi = mid;
  }
  return Math.min(count, lo + 1 + (offset - offsets[lo]) / Math.max(1, offsets[lo + 1] - offsets[lo]));
}

export function offsetAtSourceLine(offsets: readonly number[], line: number): number {
  if (offsets.length < 2) return 0;
  const clamped = Math.max(1, Math.min(offsets.length - 1, Number.isFinite(line) ? line : 1));
  const index = Math.floor(clamped) - 1;
  return offsets[index] + (clamped - index - 1) * (offsets[index + 1] - offsets[index]);
}

type Geometry = { value: string; key: string; offsets: number[]; padding: number };
const cache = new WeakMap<HTMLTextAreaElement, Geometry>();
const typographic = [
  'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'fontStretch', 'fontVariant',
  'fontKerning', 'fontFeatureSettings', 'fontVariationSettings', 'lineHeight', 'letterSpacing',
  'wordSpacing', 'textTransform', 'textIndent', 'tabSize', 'direction', 'writingMode',
  'wordBreak', 'overflowWrap', 'whiteSpace', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
] as const;

// Temporarily place a hidden same-style mirror in the editor itself (also works in fullscreen).
// Block rects include soft wraps; never persist or transmit the Markdown contents.
function measure(el: HTMLTextAreaElement): Geometry | undefined {
  if (!el.clientWidth || !el.clientHeight || !el.parentElement) return undefined;
  const style = getComputedStyle(el);
  const key = [el.clientWidth, document.fonts?.status, ...typographic.map(k => style[k])].join('|');
  const prior = cache.get(el);
  const value = el.value;
  if (prior?.value === value && prior.key === key) return prior;
  const mirror = document.createElement('div');
  Object.assign(mirror.style, {
    position:'absolute', top:'0', left:'0', margin:'0', border:'0',
    width:el.clientWidth+'px', height:'auto', boxSizing:'border-box',
    visibility:'hidden', pointerEvents:'none', overflow:'hidden', display:'block',
  });
  for (const prop of typographic) mirror.style[prop] = style[prop];
  mirror.style.whiteSpace=el.wrap === 'off' ? 'pre' : 'pre-wrap';
  mirror.style.overflowWrap=el.wrap === 'off' ? 'normal' : 'break-word';
  mirror.setAttribute('aria-hidden','true');
  mirror.inert=true;
  const rows = value.split('\n').map(line => {
    const row = document.createElement('div');
    row.style.cssText='display:block;margin:0;padding:0;border:0;min-height:1lh;';
    row.textContent = line || '\u200b';
    return row;
  });
  mirror.append(...rows.slice(0, 4096));
  for(let offset=4096;offset<rows.length;offset+=4096) mirror.append(...rows.slice(offset,offset+4096));
  el.parentElement.appendChild(mirror);
  try {
    const first = rows[0].getBoundingClientRect().top;
    const offsets = rows.map(row => row.getBoundingClientRect().top - first);
    offsets.push(rows[rows.length-1].getBoundingClientRect().bottom - first);
    const geometry = { value, key, offsets, padding: parseFloat(style.paddingTop) || 0 };
    cache.set(el, geometry);
    return geometry;
  } finally { mirror.remove(); }
}

export function visibleEditorSourceLine(el: HTMLTextAreaElement): number {
  const geometry = measure(el);
  if (!geometry) return 1;
  if (el.scrollTop < 1) return 1;
  return sourceLineAtOffset(geometry.offsets, el.scrollTop + readingAnchor(el.clientHeight) - geometry.padding);
}

export function editorScrollTopForLine(el: HTMLTextAreaElement, line: number): number {
  const geometry = measure(el);
  if (!geometry) return el.scrollTop;
  return Math.max(0, Math.min(el.scrollHeight - el.clientHeight,
    offsetAtSourceLine(geometry.offsets, line) + geometry.padding - readingAnchor(el.clientHeight)));
}
