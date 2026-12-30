import React, { useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { appState } from '../models/AppService';
import { backStackService } from '../models/BackStackService';
import { tierRows } from '../models/mobileV2';
import {
  moveV2BarItem,
  resetV2Bar,
  setV2UndoHidden,
  V2_UNDO_ITEM_ID,
} from '../models/v2BarLayout';
import { ActionIcon } from './ActionIcon';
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
import { UndoBarSlot } from './UndoBarSlot';
import {
  measureV2DropZones,
  swallowClick,
  useV2EditDrag,
  V2DragGhost,
} from './V2EditDrag';

export { measureV2DropZones };

// 모바일 V2 하단 줄 편집 상태(2026-12-30 사용자 결정) — 더보기 안 「편집」으로 들어온다.
//  · 위→아래: 머리줄(초기화 · 평소 줄|선택 중 줄 · 완료) / 더보기 / 하단 줄 / 숨긴 줄. 버튼들이 흔들린다.
//  · 이 동안 버튼을 눌러도 기능이 실행되지 않는다. 고정 칸(더보기·완료)은 흐리게 두고 움직이지 않는다.
//  · 끝내기: 「완료」·Escape·Android 뒤로 가기. 바탕 탭은 삼키기만 한다(실수로 끝나지 않게).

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

/** 숨긴 되돌리기 버튼 바를 숨긴 줄에서 나타내는 칸 — 끌어 올리면 바가 다시 붙는다(2026-12-30) */
const UNDO_ITEM: V2BarItem = {
  id: V2_UNDO_ITEM_ID,
  kind: 'node',
  label: '되돌리기', // UNDO_TEXT.undoName 과 같은 말(undoService 를 끌어오지 않으려고 글자로)
  node: (
    <span className="flex items-center gap-1">
      <ActionIcon id="undo" size={15} />
      <ActionIcon id="redo" size={15} />
    </span>
  ),
};

const HIDE_TINT = 'rgba(239,68,68,0.22)';
const BACK_TINT = 'rgba(0,0,0,0.25)';

export const V2BarEditor: React.FC<{
  bars: readonly V2BarDef[];
  editing: 0 | 1;
  onSwitch: (i: 0 | 1) => void;
  onDone: () => void;
}> = observer(({ bars, editing, onSwitch, onDone }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);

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
  // 숨긴 되돌리기 바는 숨긴 줄 끝의 칸
  if (appState.uiMobileV2Bars.undoHidden) hidden.push(UNDO_ITEM);
  const { drag, startDrag } = useV2EditDrag<V2BarItem>(rootRef, {
    onDrop: (it, drop) => {
      // 놓는 순간의 최신 배치 기준(연달아 옮겨도 앞 결과 위에 쌓이게)
      const saved = appState.uiMobileV2Bars;
      if (it.id === V2_UNDO_ITEM_ID) {
        // 숨긴 줄 밖 편집 화면 어디든 놓으면 다시 붙인다(자리는 바가 스스로 — 하단 줄 위)
        if (drop && drop.zone !== 'hidden') persistV2Bars(setV2UndoHidden(saved, false));
        return;
      }
      const now = resolveV2BarDef(def, saved);
      const next = moveV2BarItem(
        now.layout,
        [...now.main, ...now.more],
        it.id,
        drop,
      );
      if (JSON.stringify(next) === JSON.stringify(now.layout)) return; // 제자리(탭 등)는 쓰지 않는다
      persistV2Bars({ ...saved, [def.id]: next });
    },
  });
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
            ) : null}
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
      {/* 숨긴 버튼 줄 — 숨긴 것이 있을 때만(안내 문구는 넣지 않는다, 2026-12-30 사용자 결정) */}
      {hidden.length > 0 && (
        <div
          data-v2-edit-group=""
          data-v2-edit-zone="hidden"
          data-edge-swipe-ignore=""
          className="relative z-20 bg-[var(--c-zone)] border-t line-color"
        >
          {rows(hidden, true)}
        </div>
      )}
      {drag && (
        <V2DragGhost drag={drag}>
          <V2EditCellBody item={drag.item} />
        </V2DragGhost>
      )}
    </div>
  );
});
