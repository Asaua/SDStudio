/** @jest-environment jsdom */
// 모바일 V2 하단 줄 버튼 배치(2026-12-30) — 해석·편집 연산·래퍼 표식·놓을 자리 판정(순수 함수).
import { setV2UndoHidden, v2FarFromAll,
  moveV2BarItem, pickV2Drop, readV2Placement, resetV2Bar, resolveV2Bar, v2BarMarkers,
  v2HiddenGuideText, V2_DETAIL_GUIDE_ITEMS, type V2DropZones,
} from '../v2BarLayout';

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('resolveV2Bar (2026-12-30)', () => {
  it('저장값이 없으면 현행 그대로 — 앞 4개가 하단 줄', () => {
    expect(resolveV2Bar(ids, undefined, 4)).toEqual({
      main: ['a', 'b', 'c', 'd'], more: ['e', 'f'], hidden: [], layout: { order: ids },
    });
  });
  it('저장 순서대로 나눈다', () => {
    const r = resolveV2Bar(ids, { order: ['e', 'a', 'b', 'c', 'd', 'f'] }, 4);
    expect([r.main, r.more]).toEqual([['e', 'a', 'b', 'c'], ['d', 'f']]);
  });
  it('지금 문맥에 없는 저장 id 는 건너뛰되 저장값에서는 지우지 않는다', () => {
    const r = resolveV2Bar(['a', 'b'], { order: ['a', 'x', 'b'] }, 4);
    expect(r.main).toEqual(['a', 'b']);
    expect(r.layout.order).toEqual(['a', 'x', 'b']);
  });
  it('새 버튼은 기본 순서상 앞 이웃 바로 뒤, 앞 이웃이 없으면 맨 앞', () => {
    expect(resolveV2Bar(['a', 'n', 'b', 'c'], { order: ['c', 'a', 'b'] }, 9).main).toEqual(['c', 'a', 'n', 'b']);
    expect(resolveV2Bar(['n', 'a', 'b'], { order: ['b', 'a'] }, 9).main).toEqual(['n', 'b', 'a']);
  });
  it('숨긴 버튼은 하단 줄·더보기에서 빠지고, 순서와 숨김에 다 있으면 숨김이 이긴다', () => {
    const r = resolveV2Bar(['a', 'b', 'c'], { order: ['a', 'b', 'c'], hidden: ['b', 'z'] }, 4);
    expect(r).toMatchObject({ main: ['a', 'c'], more: [], hidden: ['b'] });
    expect(r.layout).toEqual({ order: ['a', 'c'], hidden: ['b', 'z'] });
  });
  it('같은 id 가 두 번 오면 첫 번째만', () => {
    expect(resolveV2Bar(['a', 'a', 'b'], undefined, 4).main).toEqual(['a', 'b']);
  });
});

describe('moveV2BarItem', () => {
  const layout = { order: ['a', 'b', 'c', 'd', 'e', 'f'] };
  const vis = layout.order;
  it('하단 줄 안에서 옮기면 놓은 칸 자리를 차지한다', () => {
    expect(moveV2BarItem(layout, vis, 'b', { zone: 'bar', index: 3 }).order).toEqual(['a', 'c', 'd', 'b', 'e', 'f']);
  });
  it('더보기 → 하단 줄: 하단 줄 마지막이 더보기 맨 앞으로 밀린다', () => {
    const next = moveV2BarItem(layout, vis, 'e', { zone: 'bar', index: 1 });
    expect(resolveV2Bar(vis, next, 4)).toMatchObject({ main: ['a', 'e', 'b', 'c'], more: ['d', 'f'] });
  });
  it('하단 줄 → 더보기: 더보기 맨 앞이 올라와 빈칸을 채운다', () => {
    const next = moveV2BarItem(layout, vis, 'b', { zone: 'bar', index: 4 });
    expect(resolveV2Bar(vis, next, 4)).toMatchObject({ main: ['a', 'c', 'd', 'e'], more: ['b', 'f'] });
  });
  it('끝보다 큰 자리는 마지막 보이는 버튼 바로 뒤(안 보이는 저장 id 앞)', () => {
    expect(moveV2BarItem({ order: ['a', 'b', 'x'] }, ['a', 'b'], 'a', { zone: 'bar', index: 9 }).order).toEqual(['b', 'a', 'x']);
  });
  it('숨기기와 다시 꺼내기', () => {
    const hid = moveV2BarItem(layout, vis, 'c', { zone: 'hidden' });
    expect(hid).toEqual({ order: ['a', 'b', 'd', 'e', 'f'], hidden: ['c'] });
    expect(moveV2BarItem(hid, hid.order, 'c', { zone: 'bar', index: 0 })).toEqual({ order: ['c', 'a', 'b', 'd', 'e', 'f'] });
  });
  it('입력을 바꾸지 않는다', () => {
    const before = JSON.stringify(layout);
    moveV2BarItem(layout, vis, 'a', { zone: 'hidden' });
    expect(JSON.stringify(layout)).toBe(before);
  });
});

describe('resetV2Bar · 래퍼 표식 · 설명서 보조', () => {
  it('그 줄 키만 지운다', () => {
    const bars = { detail: { order: ['a'] }, grid: { order: ['b'] } };
    expect(resetV2Bar(bars, 'detail')).toEqual({ grid: { order: ['b'] } });
    expect(bars.detail).toEqual({ order: ['a'] });
  });
  it('표식을 달고 읽는다', () => {
    const r = resolveV2Bar(['a', 'b', 'c', 'd'], { order: ['a', 'b', 'd'], hidden: ['c'] }, 2);
    const m = v2BarMarkers(r);
    expect(m).toEqual({ 'data-v2-more-ids': 'd', 'data-v2-hidden-ids': 'c' });
    const el = document.createElement('div');
    Object.entries(m).forEach(([k, v]) => el.setAttribute(k, v));
    expect([readV2Placement(el, 'd'), readV2Placement(el, 'c'), readV2Placement(el, 'a'), readV2Placement(null, 'd')])
      .toEqual(['more', 'hidden', null, null]);
  });
  it('상세 보기 설명서 대상 → 상세 줄 버튼 id, 숨김 안내 문구', () => {
    expect(V2_DETAIL_GUIDE_ITEMS).toEqual({ 'result-download-button': 'download', 'result-inpaint': 'inpaint', 'result-variant': 'plugin:variant' });
    expect(v2HiddenGuideText('다운로드')).toBe('「다운로드」 버튼이 하단 줄 편집에서 숨겨져 있습니다. 더보기 → 편집에서 다시 꺼낼 수 있습니다.');
  });
});

// 칸 폭 60, 간격 2. 하단 줄 y 600–646(움직이는 칸 0–3열, 4열은 고정 「더보기」라 cells 에 없음),
// 더보기 한 줄 y 550–596(0–2열 버튼, 3–4열 빈칸), 머리줄 y 500–550, 숨긴 줄 y 650–700.
const c = (col: number, top: number, blank = false) => ({ rect: { left: col * 62, right: col * 62 + 60, top, bottom: top + 46 }, blank });
const zones = (over: Partial<V2DropZones> = {}): V2DropZones => ({
  main: { box: { left: 0, top: 600, right: 310, bottom: 646 }, cells: [0, 1, 2, 3].map((i) => c(i, 600)) },
  more: { box: { left: 0, top: 550, right: 310, bottom: 596 }, cells: [c(0, 550), c(1, 550), c(2, 550), c(3, 550, true), c(4, 550, true)] },
  hidden: { box: { left: 0, top: 650, right: 310, bottom: 700 } },
  group: { left: 0, top: 500, right: 310, bottom: 700 },
  ...over,
});

describe('pickV2Drop (2026-12-30)', () => {
  it('하단 줄 칸 위 → 그 칸 자리', () => expect(pickV2Drop(155, 623, zones())).toEqual({ zone: 'bar', index: 2 }));
  it('고정 칸(더보기) 위 → 그 바로 앞 칸 자리', () => expect(pickV2Drop(278, 623, zones())).toEqual({ zone: 'bar', index: 3 }));
  it('더보기 칸 위 → 하단 줄 수 + 더보기 안 순번', () => expect(pickV2Drop(93, 573, zones())).toEqual({ zone: 'bar', index: 5 }));
  it('더보기 빈칸 위 → 맨 끝', () => expect(pickV2Drop(279, 573, zones())).toEqual({ zone: 'bar', index: 7 }));
  it('숨긴 줄 위 → 숨김', () => expect(pickV2Drop(100, 675, zones())).toEqual({ zone: 'hidden' }));
  it('머리줄 위·묶음 바로 바깥 → 제자리, 24px 넘게 떨어지면 숨김', () => {
    expect(pickV2Drop(100, 520, zones())).toBeNull();
    expect(pickV2Drop(100, 490, zones())).toBeNull();
    expect(pickV2Drop(100, 470, zones())).toEqual({ zone: 'hidden' });
  });
  it('하단 줄 빈칸 위 → 하단 줄 버튼 뒤', () => {
    const z = zones({ main: { box: { left: 0, top: 600, right: 310, bottom: 646 }, cells: [c(0, 600), c(1, 600), c(2, 600, true), c(3, 600, true)] }, more: null });
    expect(pickV2Drop(200, 623, z)).toEqual({ zone: 'bar', index: 2 });
  });
  it('더보기가 없는 줄(선택 중 줄)도 판정한다', () => {
    const z = zones({ more: null, group: { left: 0, top: 550, right: 310, bottom: 700 } });
    expect(pickV2Drop(31, 623, z)).toEqual({ zone: 'bar', index: 0 });
    expect(pickV2Drop(100, 500, z)).toEqual({ zone: 'hidden' });
  });
});

// 모바일 V2 상단 작업 탭 줄(2026-12-30 사용자 결정: 안 쓰는 탭이 자리만 차지) — 순서·숨김. 더보기 없이 전부 한 줄.
import { resolveV2Tabs, v2HiddenTabGuideText, V2_TABS_FIXED } from '../v2BarLayout';

describe('resolveV2Tabs (2026-12-30)', () => {
  const tabs = [V2_TABS_FIXED, 'image-variant-tab', 'global-preset-tab', 'artist-library-tab', 'quick-gen'];
  it('저장값이 없으면 기본 순서 그대로 전부 보인다', () => {
    expect(resolveV2Tabs(tabs, undefined)).toEqual({ visible: tabs, hidden: [], layout: { order: tabs } });
  });
  it('저장 순서대로, 숨긴 탭은 빠진다', () => {
    const r = resolveV2Tabs(tabs, { order: ['quick-gen', V2_TABS_FIXED, 'image-variant-tab'], hidden: ['artist-library-tab', 'global-preset-tab'] });
    expect(r.visible).toEqual(['quick-gen', V2_TABS_FIXED, 'image-variant-tab']);
    expect(r.hidden).toEqual(['artist-library-tab', 'global-preset-tab']);
  });
  it('「이미지생성」은 저장값에 숨김으로 있어도 보인다(편집 입구가 그 탭에 있다)', () => {
    const r = resolveV2Tabs(tabs, { order: tabs.slice(1), hidden: [V2_TABS_FIXED] });
    expect(r.visible).toContain(V2_TABS_FIXED);
    expect(r.hidden).not.toContain(V2_TABS_FIXED);
    expect(r.layout.hidden ?? []).not.toContain(V2_TABS_FIXED);
  });
  it('지금 없는 탭(에이전트 미사용)은 건너뛰고, 생기면 기본 순서상 자리로 들어온다', () => {
    const saved = { order: ['quick-gen', V2_TABS_FIXED] };
    expect(resolveV2Tabs([V2_TABS_FIXED, 'quick-gen'], { order: ['quick-gen', 'agent-chat-tab', V2_TABS_FIXED] }).visible).toEqual(['quick-gen', V2_TABS_FIXED]);
    expect(resolveV2Tabs([V2_TABS_FIXED, 'quick-gen', 'agent-chat-tab'], saved).visible).toEqual(['quick-gen', 'agent-chat-tab', V2_TABS_FIXED]);
  });
  it('숨긴 탭 설명서 안내는 편집 입구를 알려 준다', () => {
    expect(v2HiddenTabGuideText('이미지변형')).toBe('「이미지변형」 탭이 숨겨져 있습니다. 씬 목록 더보기 → 편집에서 다시 꺼낼 수 있습니다.');
  });
});

describe('되돌리기 바 숨김 (2026-12-30 사용자 결정: 하단 줄 버튼처럼 떼고 붙이기)', () => {
  it('setV2UndoHidden: 켜면 undoHidden true, 끄면 키를 지운다 — 다른 줄 배치는 그대로', () => {
    const bars = { grid: { order: ['a'] } };
    expect(setV2UndoHidden(bars, true)).toEqual({ grid: { order: ['a'] }, undoHidden: true });
    expect(setV2UndoHidden({ ...bars, undoHidden: true }, false)).toEqual({ grid: { order: ['a'] } });
  });
  it('v2FarFromAll: 모든 사각형에서 24px 넘게 떨어져야 멀다', () => {
    const r = { left: 0, top: 100, right: 100, bottom: 136 };
    expect(v2FarFromAll(50, 80, [r])).toBe(false); // 위로 20px
    expect(v2FarFromAll(50, 70, [r])).toBe(true); // 위로 30px
    expect(v2FarFromAll(50, 70, [r, { left: 0, top: 40, right: 100, bottom: 60 }])).toBe(false); // 다른 사각형과 10px
    expect(v2FarFromAll(50, 70, [])).toBe(true);
  });
});

