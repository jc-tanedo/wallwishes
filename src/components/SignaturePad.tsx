'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, ButtonGroup, IconButton, Tooltip } from 'm3-expressive-react';
import { Eraser, PenTool, Undo2 } from 'lucide-react';
import getStroke from 'perfect-freehand';
import {
  SIGNATURE_HEIGHT,
  SIGNATURE_WIDTH,
  pointsToSvgPath,
} from '@/lib/signature';

type StrokeWeight = 'fine' | 'medium' | 'bold';

interface RawStroke {
  points: [number, number, number][];
  size: number;
}

const WEIGHT_SIZES: Record<StrokeWeight, number> = {
  fine: 5,
  medium: 8.5,
  bold: 13,
};

function renderStrokePath(points: [number, number, number][], size: number): string {
  const outline = getStroke(points, {
    size,
    thinning: 0.55,
    smoothing: 0.55,
    streamline: 0.5,
    easing: (t) => t,
    start: { taper: 0, cap: true },
    end: { taper: 0, cap: true },
  });
  return pointsToSvgPath(outline);
}

export interface SignaturePadProps {
  onChange: (paths: string[]) => void;
  resetSignal?: number;
  disabled?: boolean;
  error?: boolean;
}

export function SignaturePad({
  onChange,
  resetSignal = 0,
  disabled = false,
  error = false,
}: SignaturePadProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const currentPointsRef = useRef<[number, number, number][]>([]);

  const [strokes, setStrokes] = useState<RawStroke[]>([]);
  const [activePoints, setActivePoints] = useState<[number, number, number][] | null>(null);
  const [weight, setWeight] = useState<StrokeWeight>('medium');

  const committedPaths = useMemo(
    () => strokes.map((s) => renderStrokePath(s.points, s.size)).filter(Boolean),
    [strokes]
  );

  const activePath = useMemo(() => {
    if (!activePoints || activePoints.length === 0) return '';
    return renderStrokePath(activePoints, WEIGHT_SIZES[weight]);
  }, [activePoints, weight]);

  useEffect(() => {
    onChange(committedPaths);
  }, [committedPaths, onChange]);

  useEffect(() => {
    if (resetSignal > 0) {
      setStrokes([]);
      setActivePoints(null);
      currentPointsRef.current = [];
      activePointerIdRef.current = null;
    }
  }, [resetSignal]);

  const toCanvasPoint = useCallback((clientX: number, clientY: number, pressure: number): [number, number, number] => {
    const el = containerRef.current;
    if (!el) return [0, 0, 0.5];
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(SIGNATURE_WIDTH, ((clientX - rect.left) / rect.width) * SIGNATURE_WIDTH));
    const y = Math.max(0, Math.min(SIGNATURE_HEIGHT, ((clientY - rect.top) / rect.height) * SIGNATURE_HEIGHT));
    const safePressure = pressure > 0 && pressure <= 1 ? pressure : 0.5;
    return [x, y, safePressure];
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button > 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const pt = toCanvasPoint(
      e.clientX,
      e.clientY,
      e.pointerType === 'pen' ? e.pressure : 0.5
    );
    currentPointsRef.current = [pt];
    setActivePoints([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const nativeEvent = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof nativeEvent.getCoalescedEvents === 'function'
        ? nativeEvent.getCoalescedEvents()
        : [nativeEvent];

    const newPts: [number, number, number][] = [];
    for (const ev of coalesced.length > 0 ? coalesced : [nativeEvent]) {
      newPts.push(
        toCanvasPoint(
          ev.clientX,
          ev.clientY,
          e.pointerType === 'pen' ? ev.pressure : 0.5
        )
      );
    }

    currentPointsRef.current = [...currentPointsRef.current, ...newPts];
    setActivePoints(currentPointsRef.current);
  };

  const finishStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const pts = currentPointsRef.current;
    activePointerIdRef.current = null;
    currentPointsRef.current = [];
    setActivePoints(null);

    if (pts.length > 0) {
      setStrokes((prev) => [...prev, { points: pts, size: WEIGHT_SIZES[weight] }]);
    }
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    setActivePoints(null);
  };

  const isEmpty = strokes.length === 0 && !activePoints;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <PenTool className="h-4 w-4 text-[var(--md-sys-color-primary)]" />
          <span>Your Signature *</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonGroup
            variant="connected"
            size="xs"
            selectionMode="single"
            selectionRequired
            value={weight}
            onChange={(_ev, val) => {
              if (val === 'fine' || val === 'medium' || val === 'bold') {
                setWeight(val);
              }
            }}
            aria-label="Pen thickness"
          >
            <Button value="fine" variant="outlined" size="xs" type="button">
              Fine
            </Button>
            <Button value="medium" variant="outlined" size="xs" type="button">
              Medium
            </Button>
            <Button value="bold" variant="outlined" size="xs" type="button">
              Bold
            </Button>
          </ButtonGroup>

          <Tooltip text="Undo last stroke">
            <IconButton
              type="button"
              variant="tonal"
              size="xs"
              aria-label="Undo last stroke"
              disabled={disabled || strokes.length === 0}
              onClick={handleUndo}
              icon={<Undo2 className="h-4 w-4" />}
            />
          </Tooltip>

          <Button
            type="button"
            variant="outlined"
            size="xs"
            disabled={disabled || strokes.length === 0}
            onClick={handleClear}
            startIcon={<Eraser className="h-3.5 w-3.5" />}
          >
            Clear
          </Button>
        </div>
      </div>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        style={{ touchAction: 'none' }}
        role="application"
        aria-label="Signature drawing pad"
        className={[
          'relative w-full aspect-[5/2] min-h-[210px] rounded-[24px] border-2 select-none overflow-hidden transition-colors',
          'bg-white text-[#111827]',
          error
            ? 'border-[var(--md-sys-color-error)]'
            : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]',
          disabled ? 'opacity-60 pointer-events-none' : 'cursor-crosshair',
        ].join(' ')}
      >
        {/* Subtle signing baseline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-[24%] border-b border-dashed border-neutral-300"
        />

        {isEmpty && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center text-neutral-500">
            <span className="text-base font-medium">
              Sign here with your finger, stylus, or mouse
            </span>
            <span className="text-xs">
              Captured as crisp vector ink for the pledge wall
            </span>
          </div>
        )}

        <svg
          viewBox={`0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`}
          preserveAspectRatio="none"
          className="pointer-events-none block h-full w-full"
        >
          {committedPaths.map((d, idx) => (
            <path key={idx} d={d} fill="#111827" />
          ))}
          {activePath && <path d={activePath} fill="#111827" />}
        </svg>
      </div>
    </div>
  );
}
