/** @jest-environment jsdom */
// 모바일 V2 하단 줄 부품(2026-12-30) — 더보기 둘째 줄 모양 유지, 머리 칸, 메인 줄 children, 더보기에 놓인 메인 칸.
jest.mock('../AppService', () => ({ appState: { editMode: false } }));
jest.mock('../BackStackService', () => ({ backStackService: { push: jest.fn(() => ({ remove: jest.fn() })) } }));
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { slotAsTierItem, V2MainRow, V2TierRows, v2PerRow } from '../../componenets/MobileV2Bars';

const node = (id: string, onClick = jest.fn()) => ({ id, label: id.toUpperCase(), node: <button onClick={onClick}>{id}</button> });

describe('MobileV2Bars 부품 (2026-12-30)', () => {
  it('더보기 둘째 줄은 지금 모양 그대로 — 칸·빈칸, 버튼 탭 뒤 접힘', () => {
    const onClick = jest.fn();
    const onClose = jest.fn();
    const { container } = render(<V2TierRows open onClose={onClose} perRow={5} items={[node('e', onClick), node('f')]} />);
    expect([...container.querySelectorAll('[data-v2-tier-cell]')].map((e) => e.getAttribute('data-v2-tier-cell'))).toEqual(['e', 'f']);
    expect(container.querySelectorAll('[data-v2-tier-blank]')).toHaveLength(3);
    fireEvent.click(container.querySelector('[data-v2-tier-cell="e"] button')!);
    expect([onClick, onClose].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });
  it('머리 칸(header)은 첫 줄 위, 항목이 없어도 보인다', () => {
    const { container } = render(<V2TierRows open onClose={() => {}} perRow={5} items={[]} header={<button data-h="">편집</button>} />);
    expect(container.querySelector('[data-v2-tier]')!.firstElementChild!.querySelector('[data-h]')).not.toBeNull();
    expect(container.querySelectorAll('[data-v2-tier-row]')).toHaveLength(0);
  });
  it('메인 줄 children 은 slots 뒤, 되돌리기 자리 앞', () => {
    const { container } = render(
      <V2MainRow slots={[{ key: 'a', name: 'A', icon: null, onTap: () => {} }]}><span data-child="" /></V2MainRow>,
    );
    const kids = [...container.querySelector('[data-v2-main-row]')!.children];
    expect(kids[0].getAttribute('data-v2-slot')).toBe('a');
    expect(kids[1].hasAttribute('data-child')).toBe(true);
    expect(kids[2].hasAttribute('data-undo-slot')).toBe(true);
  });
  it('더보기에 놓인 메인 칸: 같은 표식·동작, 위로 밀기 없음, 톤은 칸 색으로', () => {
    const onTap = jest.fn();
    const t = slotAsTierItem({ key: 'delete', name: '삭제', icon: null, tone: 'danger', guideTarget: 'g', swipeUp: { name: 'x', run: () => {} }, onTap });
    const { container } = render(<V2TierRows open onClose={() => {}} perRow={5} items={[t]} />);
    const btn = container.querySelector('[data-v2-slot="delete"]')!;
    expect(btn.getAttribute('data-guide-target')).toBe('g');
    expect(btn.getAttribute('aria-label')).toBe('삭제');
    expect(container.querySelector('[data-v2-tier-cell="delete"]')!.className).toContain('text-red-500');
    fireEvent.click(btn);
    expect(onTap).toHaveBeenCalledTimes(1);
  });
  it('둘째 줄 칸 수 = 하단 줄 칸 수 + 고정 칸 수', () => {
    expect(v2PerRow({ id: 'grid-select', mainCount: 3, items: [], more: { key: 'more', name: '', icon: null }, end: [{ key: 'done', name: '', icon: null, onTap: () => {} }] })).toBe(5);
    expect(v2PerRow({ id: 'scene-select', mainCount: 4, items: [], end: [{ key: 'select-end', name: '', icon: null, onTap: () => {} }] })).toBe(5);
  });
});
