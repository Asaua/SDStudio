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
