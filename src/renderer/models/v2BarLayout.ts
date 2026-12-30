import type { UiMobileV2Bars, V2BarId, V2BarLayout } from '../../main/config';

// 모바일 V2 하단 줄 버튼 배치(2026-12-30 사용자 결정) — 해석·편집 연산·놓을 자리 판정의 단일 출처(순수 함수).
//  · 줄마다 "하단 줄+더보기를 합친 순서"(order)와 숨김(hidden)을 저장한다. 앞 mainCount 개가 하단 줄, 나머지가 더보기.
//  · 저장값이 없으면 화면이 넘긴 기본 순서 그대로(= 현행). 고정 칸(더보기·완료)은 여기서 다루지 않는다.
//  · 지금 문맥에 없는 버튼(조건부 샘플 뽑기·인페인트 씬 전용 버튼 등)은 건너뛰되 저장값에서는 지우지 않는다 —
//    문맥이 돌아오면 원래 자리로 돌아온다.

export interface V2BarResolved {
  /** 하단 줄(앞 mainCount 개, 지금 문맥에 있는 것만) */
  main: string[];
  /** 더보기(같은 순서) */
  more: string[];
  /** 지금 문맥에 있는 숨긴 버튼(숨긴 순서) — 편집 상태의 숨긴 줄 */
  hidden: string[];
  /** 정규화한 전체 저장값(지금 문맥에 없는 id 포함) — 편집 연산의 입력 */
  layout: V2BarLayout;
}

/** 놓을 자리: index = 놓은 뒤 보이는 순서(하단 줄+더보기)에서의 최종 자리 */
export type V2BarDrop = { zone: 'bar'; index: number } | { zone: 'hidden' };

const uniq = (ids: readonly string[]): string[] => [...new Set(ids)];

export function resolveV2Bar(
  available: readonly string[],
  saved: V2BarLayout | undefined,
  mainCount: number,
): V2BarResolved {
  const avail = uniq(available);
  let layout: V2BarLayout;
  if (!saved) {
    layout = { order: avail };
  } else {
    const hidden = uniq(saved.hidden ?? []);
    const hiddenSet = new Set(hidden);
    const order = uniq(saved.order).filter((id) => !hiddenSet.has(id));
    // 새 버튼: 기본 순서상 가장 가까운 앞 이웃(이미 순서에 있는 것) 바로 뒤, 없으면 맨 앞(presetLayout resolvePresetOrder 와 같은 방침)
    avail.forEach((id, i) => {
      if (order.includes(id) || hiddenSet.has(id)) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) {
        const k = order.indexOf(avail[j]);
        if (k >= 0) {
          at = k + 1;
          break;
        }
      }
      order.splice(at, 0, id);
    });
    layout = hidden.length > 0 ? { order, hidden } : { order };
  }
  const availSet = new Set(avail);
  const visible = layout.order.filter((id) => availSet.has(id));
  return {
    main: visible.slice(0, mainCount),
    more: visible.slice(mainCount),
    hidden: (layout.hidden ?? []).filter((id) => availSet.has(id)),
    layout,
  };
}

export function moveV2BarItem(
  layout: V2BarLayout,
  visible: readonly string[],
  id: string,
  drop: V2BarDrop,
): V2BarLayout {
  const order = layout.order.filter((x) => x !== id);
  const hidden = (layout.hidden ?? []).filter((x) => x !== id);
  if (drop.zone === 'hidden') {
    hidden.push(id);
  } else {
    const vis = visible.filter((x) => x !== id);
    if (drop.index < vis.length) {
      order.splice(order.indexOf(vis[Math.max(0, drop.index)]), 0, id);
    } else if (vis.length > 0) {
      order.splice(order.indexOf(vis[vis.length - 1]) + 1, 0, id);
    } else {
      order.push(id);
    }
  }
  return hidden.length > 0 ? { order, hidden } : { order };
}

export function resetV2Bar(bars: UiMobileV2Bars, id: V2BarId): UiMobileV2Bars {
  const next = { ...bars };
  delete next[id];
  return next;
}

// ── 되돌리기 버튼 바(2026-12-30 사용자 결정: 하단 줄 버튼처럼 떼고 붙이기) ──
// 줄 편집 중 바를 멀리 끌어 놓으면 숨고, 편집 화면 숨긴 줄의 칸을 끌어 올리면 다시 붙는다. 저장은 uiMobileV2Bars.undoHidden.

/** 편집 화면 숨긴 줄에서 되돌리기 바를 나타내는 칸 id */
export const V2_UNDO_ITEM_ID = 'undo-redo-bar';

export function setV2UndoHidden(bars: UiMobileV2Bars, hidden: boolean): UiMobileV2Bars {
  const next = { ...bars };
  if (hidden) next.undoHidden = true;
  else delete next.undoHidden;
  return next;
}

/** (x, y)가 모든 사각형에서 hideDistancePx 넘게 떨어졌나(= 놓으면 숨김) */
export function v2FarFromAll(
  x: number,
  y: number,
  rects: readonly V2Rect[],
  hideDistancePx: number = V2_HIDE_DISTANCE_PX,
): boolean {
  return rects.every((r) => {
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    return Math.hypot(dx, dy) > hideDistancePx;
  });
}

// ── 상단 작업 탭 줄(2026-12-30 사용자 결정: 안 쓰는 탭이 자리만 차지한다) ──
// 더보기 없이 보이는 탭은 전부 한 줄. 탭 id = 탭의 사용 설명서 표식(guideTarget). 저장은 uiMobileV2Bars.tabs.

/** 숨길 수 없는 탭 — 「이미지생성」. 편집 입구(씬 목록 더보기 → 편집)가 이 탭에 있어 숨기면 되돌릴 길이 없다 */
export const V2_TABS_FIXED = 'image-generation-tab';

export function resolveV2Tabs(
  available: readonly string[],
  saved: V2BarLayout | undefined,
): { visible: string[]; hidden: string[]; layout: V2BarLayout } {
  const cleaned =
    saved?.hidden?.includes(V2_TABS_FIXED)
      ? { ...saved, hidden: saved.hidden.filter((id) => id !== V2_TABS_FIXED) }
      : saved;
  const r = resolveV2Bar(available, cleaned, Infinity);
  return { visible: r.main, hidden: r.hidden, layout: r.layout };
}

/** 숨긴 탭의 설명서 안내 */
export function v2HiddenTabGuideText(label: string): string {
  return `「${label}」 탭이 숨겨져 있습니다. 씬 목록 더보기 → 편집에서 다시 꺼낼 수 있습니다.`;
}

// ── 래퍼 표식(사용 설명서가 DOM 만 보고 위치를 안다) ──

export function v2BarMarkers(r: V2BarResolved): { 'data-v2-more-ids': string; 'data-v2-hidden-ids': string } {
  return { 'data-v2-more-ids': r.more.join(' '), 'data-v2-hidden-ids': r.hidden.join(' ') };
}

export function readV2Placement(host: Element | null | undefined, itemId: string): 'more' | 'hidden' | null {
  if (!host) return null;
  const has = (attr: string) => (host.getAttribute(attr) ?? '').split(/\s+/).includes(itemId);
  if (has('data-v2-more-ids')) return 'more';
  if (has('data-v2-hidden-ids')) return 'hidden';
  return null;
}

/** 상세 보기 설명서 대상 → 상세 줄 버튼 id */
export const V2_DETAIL_GUIDE_ITEMS: Readonly<
  Record<'result-download-button' | 'result-inpaint' | 'result-variant', string>
> = {
  'result-download-button': 'download',
  'result-inpaint': 'inpaint',
  'result-variant': 'plugin:variant',
};

/** 하단 줄 편집에서 숨긴 버튼의 설명서 안내(V1 툴바 숨김 안내와 같은 결) */
export function v2HiddenGuideText(label: string): string {
  return `「${label}」 버튼이 하단 줄 편집에서 숨겨져 있습니다. 더보기 → 편집에서 다시 꺼낼 수 있습니다.`;
}

// ── 놓을 자리 판정(편집 상태 끌기, 2026-12-30) ──
// 칸 위에 놓으면 그 칸 자리를 차지한다(뒤가 밀림). 고정 칸은 cells 에 없으므로 그 위는 바로 앞 칸으로 잡힌다.
// 빈칸 위는 그 구간의 끝. 줄 묶음(group) 밖으로 일정 거리 넘게 끌고 나가면 숨김, 그 안쪽(머리줄 등)은 제자리.

export interface V2Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface V2DropCell {
  rect: V2Rect;
  blank?: boolean;
}
export interface V2DropZones {
  /** 하단 줄 움직이는 칸·빈칸(그린 순서). 고정 칸은 넣지 않는다 */
  main: { box: V2Rect; cells: V2DropCell[] };
  /** 더보기 칸·빈칸(줄 순서대로 이어서). 더보기 없는 줄은 null */
  more: { box: V2Rect; cells: V2DropCell[] } | null;
  /** 숨긴 줄 */
  hidden: { box: V2Rect } | null;
  /** 머리줄·더보기·하단 줄·숨긴 줄을 다 덮는 사각형 */
  group: V2Rect;
}

export const V2_HIDE_DISTANCE_PX = 24;

const inside = (x: number, y: number, r: V2Rect) =>
  x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
const cx = (r: V2Rect) => (r.left + r.right) / 2;
const cy = (r: V2Rect) => (r.top + r.bottom) / 2;
const visibleCount = (cells: V2DropCell[]) => cells.filter((c) => !c.blank).length;

/** 가장 가까운 칸의 구간 안 자리(빈칸 아닌 칸의 순번, 빈칸·칸 없음 = 구간 끝) */
function zoneSlot(cells: V2DropCell[], dist: (r: V2Rect) => number): number {
  let best = -1;
  let bestD = Infinity;
  cells.forEach((c, i) => {
    const d = dist(c.rect);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  if (best < 0 || cells[best].blank) return visibleCount(cells);
  return cells.slice(0, best).filter((c) => !c.blank).length;
}

export function pickV2Drop(
  x: number,
  y: number,
  zones: V2DropZones,
  hideDistancePx: number = V2_HIDE_DISTANCE_PX,
): V2BarDrop | null {
  if (zones.hidden && inside(x, y, zones.hidden.box)) return { zone: 'hidden' };
  const mainVisible = visibleCount(zones.main.cells);
  if (zones.more && inside(x, y, zones.more.box)) {
    const j = zoneSlot(zones.more.cells, (r) => Math.hypot(cx(r) - x, cy(r) - y));
    return { zone: 'bar', index: mainVisible + j };
  }
  if (inside(x, y, zones.main.box)) {
    return { zone: 'bar', index: zoneSlot(zones.main.cells, (r) => Math.abs(cx(r) - x)) };
  }
  const g = zones.group;
  const dx = Math.max(g.left - x, 0, x - g.right);
  const dy = Math.max(g.top - y, 0, y - g.bottom);
  return Math.hypot(dx, dy) > hideDistancePx ? { zone: 'hidden' } : null;
}
