/** Fixed coordinates in the visible viewport, including a panned iOS keyboard. */
export function suggestionPosition(rect: DOMRect) {
  const viewport = window.visualViewport;
  const edge = viewport?.offsetTop || 0;
  const above = rect.top - edge - 8;
  const below =
    edge + (viewport?.height || window.innerHeight) - rect.bottom - 8;
  const flip = below < 180 && above > below;
  return {
    left: rect.left,
    top: flip ? rect.top - 4 : rect.bottom + 4,
    transform: flip ? 'translateY(-100%)' : undefined,
    maxHeight: Math.max(0, Math.min(280, flip ? above : below)),
    width: rect.width,
  };
}
