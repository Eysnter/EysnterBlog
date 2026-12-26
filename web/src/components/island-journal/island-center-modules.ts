export type IslandCenterModuleItem = Readonly<{ id: string }>;
/** Native order for legacy layouts; explicit layouts may hide/reorder supported modules. */
export function orderIslandCenterModules(items: readonly IslandCenterModuleItem[] | undefined, available: readonly string[]): string[] {
  if (items === undefined) return [...available];
  const allowed = new Set(available);
  return [...new Set(items.map(item => item.id).filter(id => allowed.has(id)))];
}
