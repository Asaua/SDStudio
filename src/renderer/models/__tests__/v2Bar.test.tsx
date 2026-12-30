/** @jest-environment jsdom */
// 모바일 V2 하단 줄 V2Bar 평소 상태(2026-12-30) — 저장 배치대로 하단 줄·더보기를 그리고, 래퍼에 설명서 표식을 단다.
jest.mock('../AppService', () => {
  const { observable } = require('mobx');
  return { appState: observable({ uiMobileV2Bars: {} as Record<string, unknown>, editMode: false }) };
});
jest.mock('..', () => ({ backend: { getConfig: jest.fn(async () => ({})), setConfig: jest.fn(async () => {}) } }));
jest.mock('../BackStackService', () => ({ backStackService: { push: jest.fn(() => ({ remove: jest.fn() })) } }));
jest.mock('../../componenets/haptics', () => ({ hapticTick: jest.fn() }));
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { runInAction } from 'mobx';
import { V2Bar } from '../../componenets/V2Bar';
import { v2NodeItem, v2SlotItem, type V2BarDef, type V2SlotDef } from '../../componenets/MobileV2Bars';
const { appState } = jest.requireMock('../AppService');

const slot = (key: string, extra: Partial<V2SlotDef> = {}): V2SlotDef => ({ key, name: key.toUpperCase(), icon: null, onTap: jest.fn(), ...extra });
const node = (id: string, onClick = jest.fn()) => v2NodeItem({ id, label: id.toUpperCase(), node: <button onClick={onClick}>{id}</button> });
const gridDef = (): V2BarDef => ({
  id: 'grid', mainCount: 4,
  items: [...['a', 'b', 'c', 'd'].map((k) => v2SlotItem(slot(k))), node('e'), node('f')],
  more: { key: 'more', name: '더보기', icon: null },
});
const selectDef = (): V2BarDef => ({
  id: 'grid-select', mainCount: 3, selecting: true,
  items: [v2SlotItem(slot('all')), v2SlotItem(slot('fav-toggle', { disabled: true })), v2SlotItem(slot('delete'))],
  more: { key: 'more', name: '더보기', icon: null },
  end: [slot('done')],
});
const keysIn = (root: Element, sel = '[data-v2-slot], [data-v2-tier-cell], [data-v2-main-blank]') =>
  [...root.querySelectorAll(sel)].map((e) => e.getAttribute('data-v2-slot') ?? e.getAttribute('data-v2-tier-cell') ?? 'blank');
const mainRow = (c: Element) => c.querySelector('[data-v2-main-row]')!;
const openMore = (c: Element) => fireEvent.click(c.querySelector('[data-v2-main-row] [data-v2-slot="more"]')!);
beforeEach(() => runInAction(() => { appState.uiMobileV2Bars = {}; }));

describe('V2Bar 평소 상태 (2026-12-30)', () => {
  it('저장값이 없으면 현행과 같다 — 하단 줄·더보기·래퍼 표식', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} wrapperProps={{ 'data-v2-gallery-bar': '' }} guideMoreTools />);
    expect(keysIn(mainRow(container))).toEqual(['a', 'b', 'c', 'd', 'more']);
    expect(container.querySelector('[data-v2-tier]')).toBeNull();
    const wrap = container.firstElementChild!;
    expect([wrap.getAttribute('data-v2-gallery-bar'), wrap.getAttribute('data-v2-bar'), wrap.getAttribute('data-v2-more-ids'), wrap.getAttribute('data-v2-hidden-ids'), wrap.getAttribute('data-guide-more-tools')])
      .toEqual(['', 'grid', 'e f', '', 'e f']);
    openMore(container);
    expect(keysIn(container.querySelector('[data-v2-tier]')!, '[data-v2-tier-cell]')).toEqual(['e', 'f']);
    expect(container.querySelector('[data-v2-edit-entry]')!.textContent).toBe('편집');
  });
  it('저장된 순서대로 — 노드 칸이 하단 줄에, 메인 칸이 더보기에', () => {
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: ['e', 'a', 'b', 'c', 'd', 'f'] } }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    expect(keysIn(mainRow(container))).toEqual(['e', 'a', 'b', 'c', 'more']);
    openMore(container);
    expect(keysIn(container.querySelector('[data-v2-tier]')!, '[data-v2-tier-cell]')).toEqual(['d', 'f']);
    expect(container.querySelector('[data-v2-tier] [data-v2-slot="d"]')).not.toBeNull();
  });
  it('숨긴 버튼은 평소 어디에도 없다', () => {
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: ['a', 'c', 'd', 'e', 'f'], hidden: ['b'] } }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    openMore(container);
    expect(container.querySelector('[data-v2-slot="b"], [data-v2-tier-cell="b"]')).toBeNull();
    expect(container.firstElementChild!.getAttribute('data-v2-hidden-ids')).toBe('b');
  });
  it('다 숨겨도 더보기를 열어 편집할 수 있다', () => {
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: [], hidden: ['a', 'b', 'c', 'd', 'e', 'f'] } }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    expect(keysIn(mainRow(container))).toEqual(['blank', 'blank', 'blank', 'blank', 'more']);
    const more = container.querySelector('[data-v2-slot="more"]') as HTMLButtonElement;
    expect(more.disabled).toBe(false);
    openMore(container);
    expect(container.querySelector('[data-v2-edit-entry]')).not.toBeNull();
  });
  it('선택 중 줄을 보여도 래퍼 표식은 평소 줄 기준', () => {
    const { container } = render(<V2Bar bars={[gridDef(), selectDef()]} active={1} />);
    expect(mainRow(container).getAttribute('data-v2-main-row')).toBe('select');
    expect(keysIn(mainRow(container))).toEqual(['all', 'fav-toggle', 'delete', 'more', 'done']);
    expect(container.firstElementChild!.getAttribute('data-v2-bar')).toBe('grid');
    expect(container.firstElementChild!.getAttribute('data-v2-more-ids')).toBe('e f');
  });
  it('위로 밀기는 하단 줄에 있을 때만', () => {
    const def = gridDef();
    def.items[0] = v2SlotItem(slot('a', { swipeUp: { name: '빠른 실행', run: jest.fn() } }));
    const r1 = render(<V2Bar bars={[def]} active={0} />);
    expect(r1.container.querySelector('[data-v2-main-row] [data-v2-slot="a"]')!.getAttribute('aria-label')).toContain('위로 밀면');
    r1.unmount();
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: ['b', 'c', 'd', 'e', 'a', 'f'] } }; });
    const r2 = render(<V2Bar bars={[def]} active={0} />);
    openMore(r2.container);
    expect(r2.container.querySelector('[data-v2-tier] [data-v2-slot="a"]')!.getAttribute('aria-label')).toBe('A');
  });
  it('보이는 줄이 바뀌면 더보기가 접힌다', () => {
    const { container, rerender } = render(<V2Bar bars={[gridDef(), selectDef()]} active={0} />);
    openMore(container);
    rerender(<V2Bar bars={[gridDef(), selectDef()]} active={1} />);
    expect(container.querySelector('[data-v2-tier]')).toBeNull();
  });
});
