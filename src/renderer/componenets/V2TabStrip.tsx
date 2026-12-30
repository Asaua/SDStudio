import React, { useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { appState } from '../models/AppService';
import {
  moveV2BarItem,
  resetV2Bar,
  resolveV2Tabs,
  V2_TABS_FIXED,
} from '../models/v2BarLayout';
import { persistV2Bars } from '../models/v2BarStore';
import { swallowClick, useV2EditDrag, V2DragGhost } from './V2EditDrag';

// 모바일 V2 상단 작업 탭 줄(2026-12-30 사용자 결정: 안 쓰는 탭이 자리만 차지한다) — 순서·숨김.
//  · 평소: 저장 순서대로, 숨긴 탭은 빼고 그린다. 탭 묶음이 줄면 왼쪽 씬 검색 칸(flex-1)이 그만큼 넓어진다.
//  · 씬 목록 하단 줄 편집 중(appState.v2BarEditing = scene | scene-select)이면 이 줄도 함께 편집 상태 —
//    끌어서 순서 바꾸기, 멀리 끌면 숨김, 숨긴 탭은 바로 아래 줄에서 다시 꺼낸다. 끝내기는 하단 줄 편집이 맡는다.
//  · 「이미지생성」은 숨기지 못한다(편집 입구가 그 탭에 있다). 버튼 순서만 바꾸고 본문은 원래 순번 그대로(다시 그리지 않음).

export interface V2TabDef {
  /** 탭 id = 사용 설명서 표식(guideTarget) */
  id: string;
  label: string;
  emoji: React.ReactNode;
  /** TabComponent 의 원래 순번(본문 자리) */
  index: number;
}

const STRIP_CLASS =
  'tab-seg flex gap-1 ml-auto overflow-x-auto no-scrollbar py-0.5 flex-none max-w-[62%]';
const tabClass = (on: boolean) =>
  'select-none px-3 text-base rounded-md h-10 flex-none flex items-center justify-center ' +
  (on ? 'back-sky' : 'back-llgray tab-seg-off');

const TabEditCell: React.FC<{
  tab: V2TabDef;
  active: boolean;
  dim?: boolean;
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
}> = ({ tab, active, dim, dragging, onPointerDown }) => (
  <div
    data-v2-edit-cell={tab.id}
    data-v2-dragging={dragging ? '' : undefined}
    aria-label={tab.label}
    className={`${tabClass(active)} ${dragging ? 'border border-dashed line-color opacity-30' : 'toolbar-wiggle'} ${dim ? 'opacity-60' : ''}`}
    style={{ touchAction: 'none' }}
    onClickCapture={swallowClick}
    onContextMenu={(e) => e.preventDefault()}
    onPointerDown={onPointerDown}
  >
    <span className="pointer-events-none flex items-center">{tab.emoji}</span>
  </div>
);

export const V2TabStrip: React.FC<{
  tabs: readonly V2TabDef[];
  activeTab: number;
  onTab: (index: number) => void;
}> = observer(({ tabs, activeTab, onTab }) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const ids = tabs.map((t) => t.id);
  const byId = new Map(tabs.map((t) => [t.id, t] as const));
  const pick = (list: string[]) =>
    list.map((id) => byId.get(id)).filter((t): t is V2TabDef => !!t);
  const r = resolveV2Tabs(ids, appState.uiMobileV2Bars.tabs);
  const visible = pick(r.visible);
  const hidden = pick(r.hidden);
  const editing =
    appState.v2BarEditing === 'scene' ||
    appState.v2BarEditing === 'scene-select';

  const { drag, startDrag } = useV2EditDrag<V2TabDef>(rootRef, {
    filterDrop: (t, d) =>
      t.id === V2_TABS_FIXED && d?.zone === 'hidden' ? null : d,
    onDrop: (t, drop) => {
      // 놓는 순간의 최신 배치 기준
      const saved = appState.uiMobileV2Bars;
      const now = resolveV2Tabs(ids, saved.tabs);
      const next = moveV2BarItem(now.layout, now.visible, t.id, drop);
      if (JSON.stringify(next) === JSON.stringify(now.layout)) return; // 제자리는 쓰지 않는다
      persistV2Bars({ ...saved, tabs: next });
    },
  });

  const marks = {
    'data-v2-bar': 'tabs',
    'data-v2-hidden-ids': r.hidden.join(' '),
  };

  if (!editing) {
    return (
      <div className={STRIP_CLASS} {...marks}>
        {visible.map((t) => (
          <button
            key={t.id}
            type="button"
            data-guide-target={t.id}
            className={`active:brightness-90 hover:brightness-95 ${tabClass(t.index === activeTab)}`}
            aria-label={t.label}
            onClick={() => onTab(t.index)}
          >
            {t.emoji}
          </button>
        ))}
      </div>
    );
  }

  const cell = (t: V2TabDef, dim?: boolean) => (
    <TabEditCell
      key={t.id}
      tab={t}
      active={t.index === activeTab}
      dim={dim}
      dragging={drag?.item.id === t.id}
      onPointerDown={(e) => startDrag(t, e)}
    />
  );

  return (
    // display:contents — 상자를 만들지 않고 편집 범위(잴 뿌리)만 표시한다. 하단 줄 편집의 바탕(z-10) 위로 올라온다
    <div ref={rootRef} data-v2-tabs-edit="" className="contents">
      <div
        data-v2-edit-group=""
        data-v2-edit-zone="main"
        data-edge-swipe-ignore=""
        className={`${STRIP_CLASS} relative z-20`}
        {...marks}
      >
        {visible.map((t) => cell(t))}
      </div>
      <div
        data-v2-edit-group=""
        data-v2-edit-zone="hidden"
        data-edge-swipe-ignore=""
        className="absolute left-0 right-0 top-full z-20 mt-1 rounded-[10px] bg-[var(--c-zone)] border line-color shadow-[0_6px_16px_rgba(0,0,0,0.25)]"
      >
        <div className="flex items-center gap-2 px-2 pt-1">
          <span className="flex-1 min-w-0 text-[11px] text-sub truncate">
            {hidden.length > 0
              ? '숨긴 탭 — 끌어서 다시 꺼내기'
              : '탭도 끌어서 순서 바꾸기 · 멀리 끌어다 놓으면 숨겨집니다'}
          </span>
          {appState.uiMobileV2Bars.tabs && (
            <button
              type="button"
              data-v2-tabs-reset=""
              className="h-6 px-2 rounded-[8px] text-[11px] text-sub clickable select-none"
              onClick={() =>
                persistV2Bars(resetV2Bar(appState.uiMobileV2Bars, 'tabs'))
              }
            >
              탭 초기화
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 px-2 pt-1 pb-2 min-h-[48px]">
          {hidden.map((t) => cell(t, true))}
        </div>
      </div>
      {drag && (
        <V2DragGhost drag={drag}>
          <span className="flex items-center">{drag.item.emoji}</span>
        </V2DragGhost>
      )}
    </div>
  );
});
