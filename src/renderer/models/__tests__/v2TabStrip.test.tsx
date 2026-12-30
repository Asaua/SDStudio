/** @jest-environment jsdom */
// 모바일 V2 상단 작업 탭 줄 순서·숨김(2026-12-30 사용자 결정: 안 쓰는 탭이 자리만 차지한다)
// — 평소 그리기(저장 순서·숨김·표식), 씬 목록 줄 편집 중 함께 편집, 끌기, 탭 초기화.
jest.mock('..', () => ({
  isMobile: true,
  backend: { getConfig: jest.fn(async () => ({})), setConfig: jest.fn(async () => {}) },
}));
jest.mock('../mobileV2', () => ({ ...jest.requireActual('../mobileV2'), isV2: () => true }));
jest.mock('../../componenets/FloatView', () => ({ FloatView: ({ children }: any) => children }));
jest.mock('../../componenets/haptics', () => ({ hapticTick: jest.fn() }));
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { runInAction } from 'mobx';
import { appState } from '../AppService';
import { TabComponent } from '../../componenets/UtilComponents';
const { backend } = jest.requireMock('..');

const T = (id: string) => ({
  label: id.toUpperCase(),
  guideTarget: id,
  emoji: <span>{id}</span>,
  content: (active: boolean) => <div data-content={id} data-active={String(active)} />,
});
const GEN = 'image-generation-tab';
const tabs = [GEN, 'image-variant-tab', 'global-preset-tab', 'quick-gen'].map(T);
const host = (c: Element) => c.querySelector('[data-v2-bar="tabs"]')!;
const stripIds = (c: Element) =>
  [...host(c).querySelectorAll('[data-guide-target]')].map((e) => e.getAttribute('data-guide-target'));
const editIds = (c: Element, zone: string) =>
  [...c.querySelectorAll(`[data-v2-tabs-edit] [data-v2-edit-zone="${zone}"] [data-v2-edit-cell]`)].map((e) =>
    e.getAttribute('data-v2-edit-cell'),
  );
const content = (c: Element, id: string) => c.querySelector(`[data-content="${id}"]`)!;
const setTabs = (tabsLayout: any) => runInAction(() => { appState.uiMobileV2Bars = { tabs: tabsLayout }; });
const editing = (id: any) => act(() => runInAction(() => { appState.v2BarEditing = id; }));

beforeEach(() => {
  jest.clearAllMocks();
  runInAction(() => {
    appState.uiMobileV2Bars = {};
    appState.v2BarEditing = null;
  });
});

describe('상단 작업 탭 줄 평소 그리기 (2026-12-30)', () => {
  it('저장값이 없으면 현행 순서, 저장값대로 순서·숨김, 숨긴 탭은 표식으로 남는다', () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    expect(stripIds(container)).toEqual([GEN, 'image-variant-tab', 'global-preset-tab', 'quick-gen']);
    act(() => setTabs({ order: ['quick-gen', GEN, 'image-variant-tab'], hidden: ['global-preset-tab'] }));
    expect(stripIds(container)).toEqual(['quick-gen', GEN, 'image-variant-tab']);
    expect(host(container).getAttribute('data-v2-hidden-ids')).toBe('global-preset-tab');
  });
  it('순서를 바꿔도 누른 탭의 본문이 열리고, 본문은 다시 그려지지 않는다', () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    const variantBody = content(container, 'image-variant-tab');
    act(() => setTabs({ order: ['quick-gen', 'image-variant-tab', GEN, 'global-preset-tab'] }));
    fireEvent.click(host(container).querySelector('[data-guide-target="quick-gen"]')!);
    expect(content(container, 'quick-gen').getAttribute('data-active')).toBe('true');
    expect(content(container, GEN).getAttribute('data-active')).toBe('false');
    expect(content(container, 'image-variant-tab')).toBe(variantBody);
  });
  it('v2Customizable 이 없으면(씬 편집 창 등) 손대지 않는다', () => {
    setTabs({ order: ['quick-gen'], hidden: ['image-variant-tab'] });
    const { container } = render(<TabComponent tabs={tabs} />);
    expect(container.querySelector('[data-v2-bar="tabs"]')).toBeNull();
    expect(container.querySelector('[aria-label="IMAGE-VARIANT-TAB"]')).not.toBeNull();
  });
});

describe('상단 작업 탭 줄 편집 상태 (2026-12-30)', () => {
  it('씬 목록 줄을 편집하는 동안 탭 줄도 흔들리고, 눌러도 탭이 바뀌지 않는다', () => {
    setTabs({ order: [GEN, 'image-variant-tab', 'quick-gen'], hidden: ['global-preset-tab'] });
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    expect(editIds(container, 'main')).toEqual([GEN, 'image-variant-tab', 'quick-gen']);
    expect(editIds(container, 'hidden')).toEqual(['global-preset-tab']);
    expect(container.querySelector('[data-v2-edit-cell="quick-gen"]')!.className).toContain('toolbar-wiggle');
    // 안내 문구는 넣지 않는다(2026-12-30 사용자 결정)
    expect(container.textContent).not.toMatch(/끌어|숨겨집니다|꺼내기|숨긴 탭/);
    fireEvent.click(container.querySelector('[data-v2-edit-cell="quick-gen"]')!);
    expect(content(container, 'quick-gen').getAttribute('data-active')).toBe('false');
    editing('scene-select');
    expect(editIds(container, 'main')).toEqual([GEN, 'image-variant-tab', 'quick-gen']);
    editing(null);
    expect(container.querySelector('[data-v2-tabs-edit]')).toBeNull();
  });
  it('숨긴 탭도 바꾼 순서도 없으면 아래 줄을 열지 않는다(씬 목록을 덮지 않게)', () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    expect(container.querySelector('[data-v2-tabs-edit] [data-v2-edit-zone="hidden"]')).toBeNull();
    expect(container.querySelector('[data-v2-tabs-reset]')).toBeNull();
  });
  it('이미지 그리드·상세 줄 편집 때는 탭 줄이 편집 상태가 되지 않는다(그 화면에 덮여 있다)', () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('grid');
    expect(container.querySelector('[data-v2-tabs-edit]')).toBeNull();
  });
  it('「탭 초기화」는 탭 줄만 기본으로 되돌린다', async () => {
    runInAction(() => {
      appState.uiMobileV2Bars = { tabs: { order: ['quick-gen', GEN], hidden: ['image-variant-tab'] }, grid: { order: ['x'] } };
    });
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    await act(async () => { fireEvent.click(container.querySelector('[data-v2-tabs-reset]')!); });
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: { grid: { order: ['x'] } } });
    expect(editIds(container, 'main')).toEqual([GEN, 'image-variant-tab', 'global-preset-tab', 'quick-gen']);
  });
});

const rect = (left: number, top: number, w: number, h: number) =>
  ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON() {} }) as DOMRect;
// 기하: 탭 줄 x 200~440 · y 0~44, 칸 56×40 간격 4(x = 200 + 60i). 숨긴 줄 x 0~440 · y 48~108, 칸 y 70.
function layoutRects(c: Element) {
  const put = (el: Element | null, r: DOMRect) => { if (el) (el as HTMLElement).getBoundingClientRect = () => r; };
  const root = c.querySelector('[data-v2-tabs-edit]')!;
  put(root.querySelector('[data-v2-edit-zone="main"]'), rect(200, 0, 240, 44));
  put(root.querySelector('[data-v2-edit-zone="hidden"]'), rect(0, 48, 440, 60));
  root.querySelectorAll('[data-v2-edit-zone="main"] [data-v2-edit-cell]').forEach((el, i) => put(el, rect(200 + i * 60, 2, 56, 40)));
  root.querySelectorAll('[data-v2-edit-zone="hidden"] [data-v2-edit-cell]').forEach((el, i) => put(el, rect(8 + i * 60, 70, 56, 40)));
}
const ptr = (el: Element, type: string, x: number, y: number) =>
  act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })); });
const drag = async (c: Element, id: string, to: [number, number]) => {
  layoutRects(c);
  const el = c.querySelector(`[data-v2-tabs-edit] [data-v2-edit-cell="${id}"]`)!;
  ptr(el, 'pointerdown', 10, 10);
  ptr(el, 'pointermove', ...to);
  await act(async () => { ptr(el, 'pointerup', ...to); });
};

describe('상단 작업 탭 줄 끌기 (2026-12-30)', () => {
  it('탭을 첫 칸에 놓으면 맨 앞으로 — 바로 저장', async () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    await drag(container, 'quick-gen', [215, 20]);
    expect(backend.setConfig).toHaveBeenLastCalledWith({
      uiMobileV2Bars: { tabs: { order: ['quick-gen', GEN, 'image-variant-tab', 'global-preset-tab'] } },
    });
    expect(editIds(container, 'main')).toEqual(['quick-gen', GEN, 'image-variant-tab', 'global-preset-tab']);
  });
  it('멀리 끌면 「놓으면 숨김」, 놓으면 숨긴 줄로 — 탭 줄에서 빠진다', async () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    layoutRects(container);
    const el = container.querySelector('[data-v2-tabs-edit] [data-v2-edit-cell="global-preset-tab"]')!;
    ptr(el, 'pointerdown', 10, 10);
    ptr(el, 'pointermove', 300, 400);
    expect(document.querySelector('[data-v2-hide-pill]')!.textContent).toBe('놓으면 숨김');
    await act(async () => { ptr(el, 'pointerup', 300, 400); });
    expect(editIds(container, 'hidden')).toEqual(['global-preset-tab']);
    editing(null);
    expect(stripIds(container)).toEqual([GEN, 'image-variant-tab', 'quick-gen']);
  });
  it('「이미지생성」은 멀리 끌어도 숨겨지지 않는다(저장하지 않음)', async () => {
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    layoutRects(container);
    const el = container.querySelector(`[data-v2-tabs-edit] [data-v2-edit-cell="${GEN}"]`)!;
    ptr(el, 'pointerdown', 10, 10);
    ptr(el, 'pointermove', 300, 400);
    expect(document.querySelector('[data-v2-hide-pill]')).toBeNull();
    await act(async () => { ptr(el, 'pointerup', 300, 400); });
    expect(backend.setConfig).not.toHaveBeenCalled();
    expect(editIds(container, 'hidden')).toEqual([]);
  });
  it('숨긴 탭을 끌어 올리면 다시 나온다', async () => {
    setTabs({ order: [GEN, 'image-variant-tab', 'quick-gen'], hidden: ['global-preset-tab'] });
    const { container } = render(<TabComponent tabs={tabs} v2Customizable />);
    editing('scene');
    await drag(container, 'global-preset-tab', [275, 20]);
    expect(editIds(container, 'main')).toEqual([GEN, 'global-preset-tab', 'image-variant-tab', 'quick-gen']);
    expect(editIds(container, 'hidden')).toEqual([]);
  });
});
