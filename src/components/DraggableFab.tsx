import React, { useEffect, useRef, useState } from 'react';
import {
  clampFabCoords,
  coordsToRatio,
  getDefaultFabCoords,
  hasExceededDragThreshold,
  loadSavedFabRatio,
  ratioToCoords,
  saveFabRatio,
  type FabCoords,
} from '../utils/draggableFabLogic';

interface DraggableFabProps {
  onClick: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}

export const DraggableFab: React.FC<DraggableFabProps> = ({
  onClick,
  ariaLabel,
  children,
}) => {
  const getInitialCoords = (): FabCoords => {
    if (typeof window === 'undefined') return { x: 318, y: 708 };
    const saved = loadSavedFabRatio();
    if (saved) {
      return ratioToCoords(saved, window.innerWidth, window.innerHeight);
    }
    return getDefaultFabCoords(window.innerWidth, window.innerHeight);
  };

  const [coords, setCoords] = useState<FabCoords>(getInitialCoords);
  const [dragging, setDragging] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startPointerX: number;
    startPointerY: number;
    startCoordX: number;
    startCoordY: number;
    latestCoords: FabCoords;
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startPointerX: 0,
    startPointerY: 0,
    startCoordX: 0,
    startCoordY: 0,
    latestCoords: getInitialCoords(),
  });

  useEffect(() => {
    const syncToViewport = () => {
      const saved = loadSavedFabRatio();
      const next = saved
        ? ratioToCoords(saved, window.innerWidth, window.innerHeight)
        : getDefaultFabCoords(window.innerWidth, window.innerHeight);
      dragStateRef.current.latestCoords = next;
      setCoords(next);
    };

    syncToViewport();
    window.addEventListener('resize', syncToViewport);
    window.addEventListener('orientationchange', syncToViewport);
    return () => {
      window.removeEventListener('resize', syncToViewport);
      window.removeEventListener('orientationchange', syncToViewport);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startCoordX: coords.x,
      startCoordY: coords.y,
      latestCoords: coords,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st.active || (st.pointerId !== null && e.pointerId !== st.pointerId)) return;

    if (
      !st.moved &&
      !hasExceededDragThreshold(st.startPointerX, st.startPointerY, e.clientX, e.clientY)
    ) {
      return;
    }

    if (!st.moved) {
      st.moved = true;
      setDragging(true);
    }

    const next = clampFabCoords(
      {
        x: st.startCoordX + (e.clientX - st.startPointerX),
        y: st.startCoordY + (e.clientY - st.startPointerY),
      },
      window.innerWidth,
      window.innerHeight
    );
    st.latestCoords = next;
    setCoords(next);
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const st = dragStateRef.current;
    if (!st.active || (st.pointerId !== null && e.pointerId !== st.pointerId)) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const wasMoved = st.moved;
    const finalCoords = st.latestCoords;
    st.active = false;
    st.moved = false;
    st.pointerId = null;
    setDragging(false);

    if (wasMoved) {
      saveFabRatio(coordsToRatio(finalCoords, window.innerWidth, window.innerHeight));
      return;
    }

    if (!cancelled) {
      onClick();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <button
      type="button"
      data-testid="mobile-draggable-fab"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
      onKeyDown={handleKeyDown}
      aria-label={ariaLabel}
      style={{ transform: `translate3d(${coords.x}px, ${coords.y}px, 0)` }}
      className={`md:hidden fixed left-0 top-0 z-40 w-14 h-14 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink shadow-xl shadow-black/50 flex items-center justify-center touch-none select-none cursor-grab ${
        dragging
          ? 'cursor-grabbing ring-4 ring-salda-accent/35 brightness-110'
          : 'active:scale-95 transition-[background-color,box-shadow]'
      }`}
    >
      {children}
    </button>
  );
};
