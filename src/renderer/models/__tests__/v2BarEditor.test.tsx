/** @jest-environment jsdom */
// 모바일 V2 하단 줄 편집 상태(2026-12-30) — 머리줄·더보기·하단 줄·숨긴 줄, 초기화·전환·완료·뒤로 가기, 끌기.
jest.mock('../AppService', () => {
  const { observable } = require('mobx');
  return { appState: observable({ uiMobileV2Bars: {} as Record<string, unknown>, editMode: false }) };
});
jest.mock('..', () => ({ backend: { getConfig: jest.fn(async () => ({})), setConfig: jest.fn(async () => {}) } }));
jest.mock('../BackStackService', () => ({ backStackService: { push: jest.fn(() => ({ remove: jest.fn() })) } }));
jest.mock('../../componenets/haptics', () => ({ hapticTick: jest.fn() }));
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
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
const openMore = (c: Element) => fireEvent.click(c.querySelector('[data-v2-main-row] [data-v2-slot="more"]')!);
beforeEach(() => runInAction(() => { appState.uiMobileV2Bars = {}; }));

const { backStackService } = jest.requireMock('../BackStackService');
const { backend } = jest.requireMock('..');
const enterEdit = (c: Element) => { openMore(c); fireEvent.click(c.querySelector('[data-v2-edit-entry]')!); };
const cellIds = (c: Element, zone: string) =>
  [...c.querySelectorAll(`[data-v2-edit-zone="${zone}"] [data-v2-edit-cell]`)].map((e) => e.getAttribute('data-v2-edit-cell'));

describe('V2BarEditor 편집 상태 (2026-12-30)', () => {
  beforeEach(() => jest.clearAllMocks());
  it('편집으로 들어가면 머리줄·더보기·하단 줄·숨긴 줄이 함께 보인다', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    openMore(container);
    const pushedBefore = backStackService.push.mock.calls.length; // 더보기 둘째 줄이 연 뒤로 가기 몫은 빼고 센다
    fireEvent.click(container.querySelector('[data-v2-edit-entry]')!);
    expect([cellIds(container, 'main'), cellIds(container, 'more'), cellIds(container, 'hidden')]).toEqual([['a', 'b', 'c', 'd'], ['e', 'f'], []]);
    // 안내 문구는 넣지 않는다(2026-12-30 사용자 결정) — 숨긴 것이 없으면 숨긴 줄 자체가 없다
    expect(container.querySelector('[data-v2-edit-zone="hidden"]')).toBeNull();
    expect(container.textContent).not.toMatch(/끌어|숨겨집니다|꺼내기/);
    expect(container.querySelector('[data-v2-edit-cell="a"]')!.className).toContain('toolbar-wiggle');
    expect(backStackService.push.mock.calls.length - pushedBefore).toBe(1);
  });
  it('편집 중 탭은 기능을 실행하지 않는다', () => {
    const def = gridDef();
    const onClick = jest.fn();
    def.items[4] = node('e', onClick);
    const { container } = render(<V2Bar bars={[def]} active={0} />);
    enterEdit(container);
    fireEvent.click(container.querySelector('[data-v2-edit-cell="a"]')!);
    fireEvent.click(container.querySelector('[data-v2-edit-cell="e"] button')!);
    expect((def.items[0] as any).def.onTap).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });
  it('「완료」·Escape·뒤로 가기로 끝나고 더보기도 닫힌다', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    fireEvent.click(container.querySelector('[data-v2-edit-done]')!);
    expect(container.querySelector('[data-v2-edit-head], [data-v2-tier]')).toBeNull();
    enterEdit(container);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('[data-v2-edit-head]')).toBeNull();
    enterEdit(container);
    act(() => backStackService.push.mock.calls.at(-1)[0]());
    expect(container.querySelector('[data-v2-edit-head]')).toBeNull();
  });
  it('「초기화」는 그 줄만 기본으로 되돌려 저장한다', async () => {
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: ['f', 'a'] }, detail: { order: ['x'] } }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    await act(async () => { fireEvent.click(container.querySelector('[data-v2-edit-reset]')!); });
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: { detail: { order: ['x'] } } });
    expect(cellIds(container, 'main')).toEqual(['a', 'b', 'c', 'd']);
  });
  it('「평소 줄 | 선택 중 줄」 전환으로 선택 중 줄을 편집한다', () => {
    const { container } = render(<V2Bar bars={[gridDef(), selectDef()]} active={0} />);
    enterEdit(container);
    fireEvent.click(container.querySelector('[data-v2-edit-switch="1"]')!);
    expect(container.querySelector('[data-v2-edit-zone="main"] [data-v2-main-row]')!.getAttribute('data-v2-main-row')).toBe('select');
    expect(cellIds(container, 'main')).toEqual(['all', 'fav-toggle', 'delete']);
    expect(container.querySelector('[data-v2-edit-switch="1"]')!.getAttribute('aria-pressed')).toBe('true');
  });
  it('편집 중에는 appState.v2BarEditing 이 편집 중인 줄 id — 상단 탭 줄이 함께 편집 상태가 된다', () => {
    const { container, unmount } = render(<V2Bar bars={[gridDef(), selectDef()]} active={0} />);
    expect(appState.v2BarEditing ?? null).toBeNull();
    enterEdit(container);
    expect(appState.v2BarEditing).toBe('grid');
    fireEvent.click(container.querySelector('[data-v2-edit-switch="1"]')!);
    expect(appState.v2BarEditing).toBe('grid-select');
    fireEvent.click(container.querySelector('[data-v2-edit-done]')!);
    expect(appState.v2BarEditing).toBeNull();
    enterEdit(container);
    unmount();
    expect(appState.v2BarEditing).toBeNull();
  });
  it('더보기가 없는 줄(씬 선택 중 줄)은 더보기 구간 없이 머리줄만', () => {
    const scene: V2BarDef = { id: 'scene', mainCount: 4, items: ['m1', 'm2', 'm3', 'm4'].map((k) => v2SlotItem(slot(k))), more: { key: 'more', name: '더보기', icon: null } };
    const sceneSel: V2BarDef = { id: 'scene-select', mainCount: 4, selecting: true, items: ['s1', 's2', 's3', 's4'].map((k) => v2SlotItem(slot(k))), end: [slot('select-end')] };
    const { container } = render(<V2Bar bars={[scene, sceneSel]} active={0} />);
    enterEdit(container);
    fireEvent.click(container.querySelector('[data-v2-edit-switch="1"]')!);
    expect(container.querySelector('[data-v2-edit-zone="more"]')).toBeNull();
    expect(container.querySelector('[data-v2-edit-head]')).not.toBeNull();
  });
});

const { hapticTick } = jest.requireMock('../../componenets/haptics');
const rect = (left: number, top: number, w: number, h: number) =>
  ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON() {} }) as DOMRect;
// Task 3 의 기하: 칸 60×46, 간격 2. 더보기 y 550, 하단 줄 y 600, 숨긴 줄 y 650, 윗부분(머리줄 포함) y 500.
function layoutRects(c: Element) {
  const put = (el: Element | null, r: DOMRect) => { if (el) (el as HTMLElement).getBoundingClientRect = () => r; };
  const groups = c.querySelectorAll('[data-v2-edit-group]');
  put(groups[0], rect(0, 500, 310, 96)); // 머리줄+더보기
  put(c.querySelector('[data-v2-edit-zone="more"]'), rect(0, 550, 310, 46));
  put(c.querySelector('[data-v2-edit-zone="main"]'), rect(0, 600, 310, 46));
  put(c.querySelector('[data-v2-edit-zone="hidden"]'), rect(0, 650, 310, 50));
  for (const zone of ['more', 'main', 'hidden']) {
    const top = { more: 550, main: 600, hidden: 660 }[zone]!;
    const z = `[data-v2-edit-zone="${zone}"]`;
    c.querySelectorAll(`${z} [data-v2-edit-cell], ${z} [data-v2-edit-blank]`) // 문서 순서
      .forEach((el, i) => put(el, rect(i * 62, top, 60, 46)));
  }
}
const ptr = (el: Element, type: string, x: number, y: number) =>
  act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })); });
const drag = async (c: Element, id: string, to: [number, number], end = 'pointerup') => {
  layoutRects(c);
  const el = c.querySelector(`[data-v2-edit-cell="${id}"]`)!;
  ptr(el, 'pointerdown', 10, 10);
  ptr(el, 'pointermove', ...to);
  await act(async () => { ptr(el, end, ...to); });
};

describe('V2BarEditor 끌기 (2026-12-30)', () => {
  beforeEach(() => jest.clearAllMocks());
  it('숨긴 되돌리기 바는 숨긴 줄의 칸 — 끌어 올리면 다시 보인다(줄 배치는 그대로)', async () => {
    runInAction(() => { appState.uiMobileV2Bars = { undoHidden: true }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    expect(cellIds(container, 'hidden')).toEqual(['undo-redo-bar']);
    await drag(container, 'undo-redo-bar', [31, 623]);
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: {} });
    expect(cellIds(container, 'main')).toEqual(['a', 'b', 'c', 'd']);
    expect(container.querySelector('[data-v2-edit-zone="hidden"]')).toBeNull();
  });
  it('숨긴 되돌리기 칸을 숨긴 줄 안에 다시 놓으면 아무것도 쓰지 않는다', async () => {
    runInAction(() => { appState.uiMobileV2Bars = { undoHidden: true }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    await drag(container, 'undo-redo-bar', [100, 670]);
    expect(backend.setConfig).not.toHaveBeenCalled();
  });
  it('하단 줄 칸을 더보기 첫 칸에 놓으면 더보기 맨 앞이 올라온다 — 바로 저장', async () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    await drag(container, 'b', [31, 573]);
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: { grid: { order: ['a', 'c', 'd', 'e', 'b', 'f'] } } });
    expect([cellIds(container, 'main'), cellIds(container, 'more')]).toEqual([['a', 'c', 'd', 'e'], ['b', 'f']]);
    expect(hapticTick).toHaveBeenCalledTimes(1);
  });
  it('멀리 끌면 붉은 표시와 「놓으면 숨김」, 놓으면 숨긴 줄로', async () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    layoutRects(container);
    const el = container.querySelector('[data-v2-edit-cell="c"]')!;
    ptr(el, 'pointerdown', 10, 10);
    ptr(el, 'pointermove', 100, 300);
    expect(document.querySelector('[data-v2-hide-pill]')!.textContent).toBe('놓으면 숨김');
    expect((container.querySelector('[data-v2-edit-back]') as HTMLElement).style.background).toContain('239');
    await act(async () => { ptr(el, 'pointerup', 100, 300); });
    expect(cellIds(container, 'hidden')).toEqual(['c']);
    expect(document.querySelector('[data-v2-drag-ghost]')).toBeNull();
  });
  it('숨긴 버튼을 끌어 올리면 다시 나온다', async () => {
    runInAction(() => { appState.uiMobileV2Bars = { grid: { order: ['a', 'b', 'd', 'e', 'f'], hidden: ['c'] } }; });
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    await drag(container, 'c', [31, 623]);
    expect(cellIds(container, 'main')).toEqual(['c', 'a', 'b', 'd']);
    expect(cellIds(container, 'hidden')).toEqual([]);
  });
  it('끌다가 취소하면 아무것도 바뀌지 않는다', async () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    await drag(container, 'b', [100, 300], 'pointercancel');
    expect(backend.setConfig).not.toHaveBeenCalled();
    expect(document.querySelector('[data-v2-drag-ghost], [data-v2-hide-pill]')).toBeNull();
    expect(cellIds(container, 'main')).toEqual(['a', 'b', 'c', 'd']);
  });
  it('끄는 중 뒤로 가기는 편집을 끝내고 저장하지 않는다', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    layoutRects(container);
    const el = container.querySelector('[data-v2-edit-cell="b"]')!;
    ptr(el, 'pointerdown', 10, 10);
    ptr(el, 'pointermove', 31, 573);
    act(() => backStackService.push.mock.calls.at(-1)[0]());
    expect(container.querySelector('[data-v2-edit-head]')).toBeNull();
    expect(document.querySelector('[data-v2-drag-ghost]')).toBeNull();
    expect(backend.setConfig).not.toHaveBeenCalled();
  });
  it('비활성 칸도 집힌다(선택 모드 밖에서 선택 중 줄 편집)', async () => {
    const { container } = render(<V2Bar bars={[gridDef(), selectDef()]} active={0} />);
    enterEdit(container);
    fireEvent.click(container.querySelector('[data-v2-edit-switch="1"]')!);
    await drag(container, 'fav-toggle', [31, 623]);
    expect(cellIds(container, 'main')).toEqual(['fav-toggle', 'all', 'delete']);
  });
  it('고정 칸은 집히지 않는다', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    ptr(container.querySelector('[data-v2-edit-zone="main"] [data-v2-slot="more"]')!, 'pointerdown', 280, 620);
    expect(document.querySelector('[data-v2-drag-ghost]')).toBeNull();
  });
});

// 최종 검토(2026-12-30) 수정 — 실기기에서만 보이는 두 가지
const ptrId = (el: Element | Window, type: string, x: number, y: number, pointerId: number) =>
  act(() => {
    const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
    Object.defineProperty(ev, 'pointerId', { value: pointerId });
    el.dispatchEvent(ev);
  });

describe('V2BarEditor 최종 검토 수정 (2026-12-30)', () => {
  beforeEach(() => jest.clearAllMocks());
  it('되돌리기 버튼 바는 편집 화면 윗부분(더보기) 위에 붙는다 — 더보기 칸을 가리지 않게', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    const top = container.querySelectorAll('[data-v2-edit-group]')[0];
    expect(top.hasAttribute('data-undo-anchor')).toBe(true);
    expect([...top.children].some((k) => k.hasAttribute('data-undo-slot'))).toBe(true);
  });
  it('끄는 중 다른 손가락은 무시한다 — 그 손가락을 떼도 놓이지 않는다', async () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    layoutRects(container);
    const b = container.querySelector('[data-v2-edit-cell="b"]')!;
    ptrId(b, 'pointerdown', 10, 10, 1);
    ptrId(window, 'pointermove', 31, 573, 1);
    // 두 번째 손가락: 다른 칸을 집으려 하고, 멀리서 움직이고 뗀다
    ptrId(container.querySelector('[data-v2-edit-cell="c"]')!, 'pointerdown', 50, 50, 2);
    ptrId(window, 'pointermove', 100, 300, 2);
    expect(document.querySelector('[data-v2-hide-pill]')).toBeNull();
    await act(async () => { ptrId(window, 'pointerup', 100, 300, 2); });
    expect(backend.setConfig).not.toHaveBeenCalled();
    expect(document.querySelector('[data-v2-drag-ghost]')).not.toBeNull();
    // 첫 손가락을 떼면 b 가 놓인다
    await act(async () => { ptrId(window, 'pointerup', 31, 573, 1); });
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: { grid: { order: ['a', 'c', 'd', 'e', 'b', 'f'] } } });
  });
});
