import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { observer } from 'mobx-react-lite';
import { appState } from '../models/AppService';
import { backStackService } from '../models/BackStackService';
import { tierRows } from '../models/mobileV2';
import {
  moveV2BarItem,
  pickV2Drop,
  resetV2Bar,
  type V2BarDrop,
  type V2DropZones,
  type V2Rect,
} from '../models/v2BarLayout';
import { persistV2Bars } from '../models/v2BarStore';
import {
  resolveV2BarDef,
  V2_CELL_CLASS,
  V2MainRow,
  v2PerRow,
  v2ItemMap,
  V2Slot,
  type V2BarDef,
  type V2BarItem,
} from './MobileV2Bars';
import { hapticTick } from './haptics';
import { UndoBarSlot } from './UndoBarSlot';

// 모바일 V2 하단 줄 편집 상태(2026-12-30 사용자 결정) — 더보기 안 「편집」으로 들어온다.
//  · 위→아래: 머리줄(초기화 · 평소 줄|선택 중 줄 · 완료) / 더보기 / 하단 줄 / 숨긴 줄. 버튼들이 흔들린다.
//  · 이 동안 버튼을 눌러도 기능이 실행되지 않는다. 고정 칸(더보기·완료)은 흐리게 두고 움직이지 않는다.
//  · 끝내기: 「완료」·Escape·Android 뒤로 가기. 바탕 탭은 삼키기만 한다(실수로 끝나지 않게).

const swallowClick = (e: React.SyntheticEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

const EditBlank: React.FC = () => (
  <div
    data-v2-edit-blank=""
    className={`${V2_CELL_CLASS} border border-dashed line-color`}
  />
);

const slotTone = (it: V2BarItem) =>
  it.kind === 'slot' && it.def.tone === 'danger'
    ? 'text-red-500'
    : it.kind === 'slot' && it.def.tone === 'accent'
      ? 'text-sky-500'
      : 'text-sub';

/** 편집 칸 — 기능 없이 모양만. 기존 표식(data-v2-slot·data-v2-tier-cell)은 달지 않는다(설명서가 편집 칸을 집지 않게) */
export const V2EditCell: React.FC<{
  item: V2BarItem;
  dim?: boolean;
  dragging?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
}> = ({ item, dim, dragging, onPointerDown }) => (
  <div
    data-v2-edit-cell={item.id}
    data-v2-dragging={dragging ? '' : undefined}
    className={`${V2_CELL_CLASS} v2-tier-cell ${dragging ? 'border border-dashed line-color opacity-30' : 'toolbar-wiggle'} ${slotTone(item)} ${dim ? 'opacity-60' : ''}`}
    style={{ touchAction: 'none' }}
    onClickCapture={swallowClick}
    onContextMenu={(e) => e.preventDefault()}
    onPointerDown={onPointerDown}
  >
    <V2EditCellBody item={item} />
  </div>
);

export const V2EditCellBody: React.FC<{ item: V2BarItem }> = ({ item }) =>
  item.kind === 'slot' ? (
    <div
      className={`pointer-events-none flex flex-col items-center gap-px min-w-0 max-w-full ${item.def.disabled ? 'opacity-50' : ''}`}
    >
      <span className="h-5 flex items-center justify-center text-[17px] leading-5">
        {item.def.icon}
      </span>
      <span className="text-[11px] leading-[13px] whitespace-nowrap max-w-full truncate">
        {item.def.name}
      </span>
    </div>
  ) : (
    <div className="pointer-events-none flex flex-col items-center gap-px min-w-0 max-w-full">
      <div className="h-5 flex items-center justify-center">{item.node}</div>
      <span className="text-[11px] leading-[13px] whitespace-nowrap max-w-full truncate">
        {item.label}
      </span>
    </div>
  );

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

interface V2DragState {
  item: V2BarItem;
  x: number;
  y: number;
  /** 손가락과 칸 왼쪽 위 사이 거리 — 복제본이 손가락에 붙어 다니게 */
  dx: number;
  dy: number;
  w: number;
  h: number;
  drop: V2BarDrop | null;
}

const HIDE_TINT = 'rgba(239,68,68,0.22)';
const BACK_TINT = 'rgba(0,0,0,0.25)';

export const V2BarEditor: React.FC<{
  bars: readonly V2BarDef[];
  editing: 0 | 1;
  onSwitch: (i: 0 | 1) => void;
  onDone: () => void;
}> = observer(({ bars, editing, onSwitch, onDone }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<V2DragState | null>(null);
  // 끄는 중 창 이벤트 해제 — 편집이 끝나 언마운트되면(뒤로 가기 등) 저장 없이 버린다
  const stopDragRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDragRef.current?.(), []);

  useEffect(() => {
    const handle = backStackService.push(onDone);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onDone();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      handle.remove();
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onDone]);

  const def = bars[editing] ?? bars[0];
  const r = resolveV2BarDef(def, appState.uiMobileV2Bars);
  const byId = v2ItemMap(def);
  const pick = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((x): x is V2BarItem => !!x);
  const perRow = v2PerRow(def);
  const main = pick(r.main);
  const more = pick(r.more);
  const hidden = pick(r.hidden);
  const startDrag = (it: V2BarItem, e: React.PointerEvent<HTMLDivElement>) => {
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
    hapticTick();
    let cur: V2DragState = {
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
        drop: pickV2Drop(ev.clientX, ev.clientY, zones),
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
      const drop = pickV2Drop(ev.clientX, ev.clientY, zones);
      if (!drop) return;
      // 놓는 순간의 최신 배치 기준(연달아 옮겨도 앞 결과 위에 쌓이게)
      const saved = appState.uiMobileV2Bars;
      const now = resolveV2BarDef(def, saved);
      const next = moveV2BarItem(
        now.layout,
        [...now.main, ...now.more],
        it.id,
        drop,
      );
      if (JSON.stringify(next) === JSON.stringify(now.layout)) return; // 제자리(탭 등)는 쓰지 않는다
      persistV2Bars({ ...saved, [def.id]: next });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    stopDragRef.current = stop;
  };
  const cell = (it: V2BarItem, dim?: boolean) => (
    <V2EditCell
      key={it.id}
      item={it}
      dim={dim}
      dragging={drag?.item.id === it.id}
      onPointerDown={(e) => startDrag(it, e)}
    />
  );
  const rows = (items: V2BarItem[], dim?: boolean) =>
    (items.length > 0
      ? tierRows(items, perRow)
      : [Array.from({ length: perRow }, () => null)]
    ).map((row, ri) => (
      // eslint-disable-next-line react/no-array-index-key
      <div key={ri} className="flex items-center gap-0.5 px-1 pt-[3px] pb-0.5">
        {row.map((it, ci) =>
          it ? (
            cell(it, dim)
          ) : (
            // eslint-disable-next-line react/no-array-index-key
            <EditBlank key={`blank-${ci}`} />
          ),
        )}
      </div>
    ));
  const headBtn = 'h-7 px-2.5 rounded-[8px] text-[12px] clickable select-none';

  return (
    // display:contents — 상자를 만들지 않고 편집 화면 뿌리(잴 범위)만 표시한다
    <div ref={rootRef} data-v2-edit="" className="contents">
      <div
        data-v2-edit-back=""
        className="fixed inset-0 z-10"
        style={{
          background: drag?.drop?.zone === 'hidden' ? HIDE_TINT : BACK_TINT,
        }}
        onClick={swallowClick}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div
        data-v2-edit-group=""
        // 되돌리기 버튼 바는 편집 화면 윗부분 위로 올라간다 — 더보기 칸을 가리면 칸 대신 되돌리기가 눌린다(최종 검토 2026-12-30).
        // 자리 = 끝의 UndoBarSlot(펼친 더보기 둘째 줄 V2TierRows 와 같은 방식)
        data-undo-anchor=""
        data-edge-swipe-ignore=""
        className="absolute left-0 right-0 bottom-full z-20 flex flex-col bg-[var(--c-zone)] border-t line-color shadow-[0_-6px_16px_rgba(0,0,0,0.25)]"
      >
        <div
          data-v2-edit-head=""
          className="flex items-center gap-1 px-1.5 h-9"
        >
          <button
            type="button"
            data-v2-edit-reset=""
            className={`${headBtn} text-sub`}
            onClick={() =>
              persistV2Bars(resetV2Bar(appState.uiMobileV2Bars, def.id))
            }
          >
            초기화
          </button>
          <div className="flex-1 flex items-center justify-center gap-1 min-w-0">
            {bars.length > 1 ? (
              ([0, 1] as const).map((i) => (
                <button
                  key={i}
                  type="button"
                  data-v2-edit-switch={String(i)}
                  aria-pressed={editing === i}
                  className={`${headBtn} ${editing === i ? 'bg-sky-500/15 text-sky-500' : 'text-sub'}`}
                  onClick={() => onSwitch(i)}
                >
                  {i === 0 ? '평소 줄' : '선택 중 줄'}
                </button>
              ))
            ) : (
              <span className="text-[12px] text-sub truncate">
                끌어서 순서 바꾸기
              </span>
            )}
          </div>
          <button
            type="button"
            data-v2-edit-done=""
            className={`${headBtn} text-sky-500 font-semibold`}
            onClick={onDone}
          >
            완료
          </button>
        </div>
        {def.more && <div data-v2-edit-zone="more">{rows(more)}</div>}
        <UndoBarSlot tone="tier" />
      </div>
      <div
        data-v2-edit-group=""
        data-v2-edit-zone="main"
        data-edge-swipe-ignore=""
        className="relative z-20"
      >
        <V2MainRow selecting={def.selecting}>
          {main.map((it) => cell(it))}
          {Array.from(
            { length: Math.max(0, def.mainCount - main.length) },
            (_, i) => (
              // eslint-disable-next-line react/no-array-index-key
              <EditBlank key={`blank-${i}`} />
            ),
          )}
          {def.more && (
            <div className="flex-1 basis-0 min-w-0 flex pointer-events-none opacity-40">
              <V2Slot def={{ ...def.more, onTap: () => {} }} />
            </div>
          )}
          {def.end?.map((s) => (
            <div
              key={s.key}
              className="flex-1 basis-0 min-w-0 flex pointer-events-none opacity-40"
            >
              <V2Slot def={{ ...s, onTap: () => {} }} />
            </div>
          ))}
        </V2MainRow>
      </div>
      <div
        data-v2-edit-group=""
        data-v2-edit-zone="hidden"
        data-edge-swipe-ignore=""
        className="relative z-20 bg-[var(--c-zone)] border-t line-color"
      >
        {hidden.length > 0 ? (
          <>
            <div className="px-2 pt-1 text-[11px] text-sub">
              숨긴 버튼 — 끌어서 다시 꺼내기
            </div>
            {rows(hidden, true)}
          </>
        ) : (
          <div className="px-2 py-2 text-[11px] text-sub text-center">
            멀리 끌어다 놓으면 숨겨집니다
          </div>
        )}
      </div>
      {drag &&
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
            <V2EditCellBody item={drag.item} />
          </div>,
          document.body,
        )}
    </div>
  );
});
