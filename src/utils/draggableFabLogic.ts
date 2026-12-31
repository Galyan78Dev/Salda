export interface FabCoords {
  x: number;
  y: number;
}

export interface FabBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export const FAB_SIZE = 56; // w-14 h-14 (px)
export const FAB_DRAG_THRESHOLD_PX = 6;
export const FAB_STORAGE_KEY = 'salda_fab_position_v1';

export function computeFabBounds(viewportWidth: number, viewportHeight: number): FabBounds {
  const edgeX = 12;
  const topSafe = 72; // clear mobile top header
  const bottomSafe = 80; // clear mobile bottom nav bar (h-16 = 64px) + 16px margin

  const minX = edgeX;
  const maxX = Math.max(minX, viewportWidth - FAB_SIZE - edgeX);
  const minY = topSafe;
  const maxY = Math.max(minY, viewportHeight - FAB_SIZE - bottomSafe);

  return { minX, maxX, minY, maxY };
}

export function clampFabCoords(
  coords: FabCoords,
  viewportWidth: number,
  viewportHeight: number
): FabCoords {
  const bounds = computeFabBounds(viewportWidth, viewportHeight);
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, coords.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, coords.y)),
  };
}

export function getDefaultFabCoords(viewportWidth: number, viewportHeight: number): FabCoords {
  const bounds = computeFabBounds(viewportWidth, viewportHeight);
  return {
    x: Math.max(bounds.minX, viewportWidth - FAB_SIZE - 16), // right-4
    y: Math.max(bounds.minY, Math.min(bounds.maxY, viewportHeight - FAB_SIZE - 80)), // bottom-20
  };
}

export interface FabRatio {
  rx: number;
  ry: number;
}

export function coordsToRatio(
  coords: FabCoords,
  viewportWidth: number,
  viewportHeight: number
): FabRatio {
  const bounds = computeFabBounds(viewportWidth, viewportHeight);
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  return {
    rx: spanX > 0 ? (coords.x - bounds.minX) / spanX : 1,
    ry: spanY > 0 ? (coords.y - bounds.minY) / spanY : 1,
  };
}

export function ratioToCoords(
  ratio: FabRatio,
  viewportWidth: number,
  viewportHeight: number
): FabCoords {
  const bounds = computeFabBounds(viewportWidth, viewportHeight);
  const safeRx = Number.isFinite(ratio.rx) ? Math.min(1, Math.max(0, ratio.rx)) : 1;
  const safeRy = Number.isFinite(ratio.ry) ? Math.min(1, Math.max(0, ratio.ry)) : 1;
  return {
    x: Math.round(bounds.minX + safeRx * (bounds.maxX - bounds.minX)),
    y: Math.round(bounds.minY + safeRy * (bounds.maxY - bounds.minY)),
  };
}

export function loadSavedFabRatio(): FabRatio | null {
  try {
    const raw = localStorage.getItem(FAB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FabRatio>;
    if (typeof parsed.rx === 'number' && typeof parsed.ry === 'number') {
      return { rx: parsed.rx, ry: parsed.ry };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveFabRatio(ratio: FabRatio): void {
  try {
    localStorage.setItem(FAB_STORAGE_KEY, JSON.stringify(ratio));
  } catch {
    // ignore storage quota errors
  }
}

export function hasExceededDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx = FAB_DRAG_THRESHOLD_PX
): boolean {
  const dx = currentX - startX;
  const dy = currentY - startY;
  return Math.hypot(dx, dy) >= thresholdPx;
}
