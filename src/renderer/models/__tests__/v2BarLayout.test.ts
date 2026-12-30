/** @jest-environment jsdom */
// 모바일 V2 하단 줄 버튼 배치(2026-12-30) — 해석·편집 연산·래퍼 표식·놓을 자리 판정(순수 함수).
import {
  moveV2BarItem, readV2Placement, resetV2Bar, resolveV2Bar, v2BarMarkers,
  v2HiddenGuideText, V2_DETAIL_GUIDE_ITEMS,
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
