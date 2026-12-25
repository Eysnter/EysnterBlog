// Preview-only presentation. Never change the logical device or front-end layout.
export function studioPreviewGeometry({
  logicalWidth, logicalHeight, contentWidth, viewportWidth, viewportHeight, device, zoom,
}: {
  logicalWidth: number; logicalHeight: number; contentWidth: number;
  viewportWidth: number; viewportHeight: number;
  device: 'desktop' | 'tablet' | 'mobile'; zoom: string;
}) {
  const available = Math.max(1, viewportWidth);
  const readable = zoom === 'readable';
  const focused = readable && device === 'desktop';
  const visibleLogicalWidth = focused ? Math.min(logicalWidth, contentWidth) : logicalWidth;
  const fitWidth = device === 'desktop'
    ? available / visibleLogicalWidth
    : Math.min(1, available / visibleLogicalWidth);
  const scale = readable || zoom === 'device' ? fitWidth
    : zoom === 'fit' ? Math.min(fitWidth, Math.max(1, viewportHeight) / logicalHeight)
    : Number(zoom);
  const shownWidth = readable || zoom === 'device'
    ? Math.min(available, visibleLogicalWidth * scale)
    : visibleLogicalWidth * scale;
  return { readable, focused, visibleLogicalWidth, scale, shownWidth };
}
