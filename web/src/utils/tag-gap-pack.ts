type MeasuredTag<T> = { item: T; width: number };

/** Keep the configured tags in order; use the remaining tags only in existing rows. */
export function fillTagRows<T>(
 primary: readonly MeasuredTag<T>[],
 candidates: readonly MeasuredTag<T>[],
 capacity: number,
 gap: number,
): T[][] {
 const rows: { items: T[]; used: number }[] = [];
 for (const {item,width} of primary) {
  const last=rows.at(-1);
  if (!last || last.used + gap + width > capacity) rows.push({items:[item],used:width});
  else { last.items.push(item); last.used+=gap+width; }
 }
 const pool=candidates.filter(t=>t.width>0).slice().sort((a,b)=>b.width-a.width);
 for (const row of rows) {
  while (true) {
   const index=pool.findIndex(t=>row.used+gap+t.width<=capacity);
   if (index<0) break;
   const [{item,width}]=pool.splice(index,1);
   row.items.push(item);
   row.used+=gap+width;
  }
 }
 return rows.map(row=>row.items);
}
