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
    expect(container.querySelector('[data-v2-edit-head]')!.textContent).toContain('끌어서 순서 바꾸기');
    expect([cellIds(container, 'main'), cellIds(container, 'more'), cellIds(container, 'hidden')]).toEqual([['a', 'b', 'c', 'd'], ['e', 'f'], []]);
    expect(container.querySelector('[data-v2-edit-zone="hidden"]')!.textContent).toContain('멀리 끌어다 놓으면 숨겨집니다');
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
