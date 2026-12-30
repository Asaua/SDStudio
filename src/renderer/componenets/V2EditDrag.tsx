import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  pickV2Drop,
  type V2BarDrop,
  type V2DropZones,
  type V2Rect,
} from '../models/v2BarLayout';
import { hapticTick } from './haptics';

// 모바일 V2 편집 상태의 끌기(2026-12-30) — 하단 줄 편집(V2BarEditor)과 상단 작업 탭 줄 편집(V2TabStrip)이 함께 쓴다.
//  · 편집 화면 뿌리 안의 [data-v2-edit-zone="main|more|hidden"]·[data-v2-edit-group] 을 집을 때 한 번 잰다.
//  · 집은 손가락의 이벤트만 따른다. 놓으면 onDrop(제자리 판정·저장은 부르는 쪽).

export const swallowClick = (e: React.SyntheticEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

const toRect = (el: Element): V2Rect => {
  const b = el.getBoundingClientRect();
  return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
};

/** 편집 화면 뿌리에서 구간·칸 사각형을 잰다(집을 때 한 번). 칸은 [data-v2-edit-cell]·[data-v2-edit-blank] 를 DOM 순서로 */
export function measureV2DropZones(root: HTMLElement): V2DropZones {
  const zone = (name: string) =>
    root.querySelector(`[data-v2-edit-zone="${name}"]`);
  const cellsIn = (z: Element) =>
    [...z.querySelectorAll('[data-v2-edit-cell], [data-v2-edit-blank]')].map(
      (el) => ({
        rect: toRect(el),
        blank: el.hasAttribute('data-v2-edit-blank'),
      }),
    );
  const empty: V2Rect = { left: 0, top: 0, right: 0, bottom: 0 };
  const mainEl = zone('main');
  const moreEl = zone('more');
  const hiddenEl = zone('hidden');
  const groups = [...root.querySelectorAll('[data-v2-edit-group]')].map(toRect);
  const group = groups.reduce(
    (a, b) => ({
      left: Math.min(a.left, b.left),
      top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom),
    }),
    groups[0] ?? empty,
  );
  return {
    main: mainEl
      ? { box: toRect(mainEl), cells: cellsIn(mainEl) }
      : { box: empty, cells: [] },
    more: moreEl ? { box: toRect(moreEl), cells: cellsIn(moreEl) } : null,
    hidden: hiddenEl ? { box: toRect(hiddenEl) } : null,
    group,
  };
}

export interface V2DragState<T> {
  item: T;
  x: number;
  y: number;
  /** 손가락과 칸 왼쪽 위 사이 거리 — 복제본이 손가락에 붙어 다니게 */
  dx: number;
  dy: number;
  w: number;
  h: number;
  drop: V2BarDrop | null;
}

export function useV2EditDrag<T>(
  rootRef: React.RefObject<HTMLElement | null>,
  opts: {
    onDrop: (item: T, drop: V2BarDrop) => void;
    /** 놓을 자리 거르기(숨길 수 없는 칸 등) — null 이면 제자리 */
    filterDrop?: (item: T, drop: V2BarDrop | null) => V2BarDrop | null;
  },
): {
  drag: V2DragState<T> | null;
  startDrag: (item: T, e: React.PointerEvent<HTMLElement>) => void;
} {
  const [drag, setDrag] = useState<V2DragState<T> | null>(null);
  // 끄는 중 창 이벤트 해제 — 편집이 끝나 언마운트되면(뒤로 가기 등) 저장 없이 버린다
  const stopDragRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDragRef.current?.(), []);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const startDrag = (it: T, e: React.PointerEvent<HTMLElement>) => {
    const root = rootRef.current;
    // 끄는 중 다른 손가락의 새 집기는 무시한다(최종 검토 2026-12-30)
    if (!root || (e.button ?? 0) > 0 || stopDragRef.current) return;
    const pointerId = e.pointerId;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 합성 이벤트 등 캡처 불가 — 창 이벤트로 따라간다 */
    }
    const zones = measureV2DropZones(root);
    const cellRect = e.currentTarget.getBoundingClientRect();
    const dropAt = (x: number, y: number) => {
      const d = pickV2Drop(x, y, zones);
      const f = optsRef.current.filterDrop;
      return f ? f(it, d) : d;
    };
    hapticTick();
    let cur: V2DragState<T> = {
      item: it,
      x: e.clientX,
      y: e.clientY,
      dx: e.clientX - cellRect.left,
      dy: e.clientY - cellRect.top,
      w: cellRect.width,
      h: cellRect.height,
      drop: null,
    };
    setDrag(cur);
    // 집은 손가락의 이벤트만 따른다 — 손바닥·다른 엄지가 닿아도 복제본이 튀거나 엉뚱한 곳에 놓이지 않게
    const mine = (ev: PointerEvent) => ev.pointerId === pointerId;
    const onMove = (ev: PointerEvent) => {
      if (!mine(ev)) return;
      cur = {
        ...cur,
        x: ev.clientX,
        y: ev.clientY,
        drop: dropAt(ev.clientX, ev.clientY),
      };
      setDrag(cur);
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      stopDragRef.current = null;
    };
    const onCancel = (ev: PointerEvent) => {
      if (!mine(ev)) return;
      stop();
      setDrag(null);
    };
    const onUp = (ev: PointerEvent) => {
      if (!mine(ev)) return;
      stop();
      setDrag(null);
      const drop = dropAt(ev.clientX, ev.clientY);
      if (drop) optsRef.current.onDrop(it, drop);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    stopDragRef.current = stop;
  };

  return { drag, startDrag };
}

/** 손가락을 따라다니는 복제본 — 숨김 자리면 「놓으면 숨김」 */
export const V2DragGhost: React.FC<{
  drag: V2DragState<unknown>;
  children: React.ReactNode;
}> = ({ drag, children }) =>
  createPortal(
    <div
      data-v2-drag-ghost=""
      className="fixed pointer-events-none z-[var(--z-context-menu)] flex items-center justify-center rounded-[10px] bg-[var(--c-zone)] border line-color shadow-[0_6px_16px_rgba(0,0,0,0.35)] text-sub"
      style={{
        left: drag.x - drag.dx,
        top: drag.y - drag.dy,
        width: drag.w,
        height: drag.h,
      }}
    >
      {drag.drop?.zone === 'hidden' && (
        <span
          data-v2-hide-pill=""
          className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-[8px] bg-red-500 text-white text-[11px]"
        >
          놓으면 숨김
        </span>
      )}
      {children}
    </div>,
    document.body,
  );
