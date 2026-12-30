/** @jest-environment jsdom */
// 모바일 V2 하단 줄 배치 저장(2026-12-30) — 미러 즉시 반영, 겹친 저장은 마지막 값, config 에는 평범한 객체.
jest.mock('../AppService', () => ({ appState: { uiMobileV2Bars: {} } }));
jest.mock('..', () => ({
  backend: { getConfig: jest.fn(async () => ({})), setConfig: jest.fn(async () => {}) },
}));
import { isObservable, observable } from 'mobx';
import { persistV2Bars } from '../v2BarStore';

const { appState } = jest.requireMock('../AppService');
const { backend } = jest.requireMock('..');

beforeEach(() => jest.clearAllMocks());

describe('하단 줄 배치 저장 (2026-12-30)', () => {
  it('미러를 바로 바꾸고, 다른 설정은 그대로 둔 채 저장한다', async () => {
    backend.getConfig.mockResolvedValueOnce({ whiteMode: true });
    await persistV2Bars({ detail: { order: ['delete', 'download'] } });
    expect(appState.uiMobileV2Bars).toEqual({ detail: { order: ['delete', 'download'] } });
    expect(backend.setConfig).toHaveBeenLastCalledWith({
      whiteMode: true,
      uiMobileV2Bars: { detail: { order: ['delete', 'download'] } },
    });
  });

  it('저장이 겹치면 마지막 배치가 남는다', async () => {
    let r1!: (v: object) => void;
    let r2!: (v: object) => void;
    backend.getConfig
      .mockReturnValueOnce(new Promise((r) => (r1 = r)))
      .mockReturnValueOnce(new Promise((r) => (r2 = r)));
    const p1 = persistV2Bars({ grid: { order: ['a'] } });
    const p2 = persistV2Bars({ grid: { order: ['b'] } });
    r2({});
    await p2;
    r1({});
    await p1;
    expect(backend.setConfig).toHaveBeenLastCalledWith({ uiMobileV2Bars: { grid: { order: ['b'] } } });
  });

  it('config 에는 MobX 프록시가 아닌 평범한 객체를 넘긴다', async () => {
    await persistV2Bars(observable({ grid: { order: ['a'], hidden: ['b'] } }));
    const sent = backend.setConfig.mock.calls[0][0].uiMobileV2Bars;
    expect(sent).toEqual({ grid: { order: ['a'], hidden: ['b'] } });
    expect([isObservable(sent), isObservable(sent.grid), isObservable(sent.grid.order)]).toEqual([false, false, false]);
  });

  it('저장 실패는 삼키고 미러는 유지한다', async () => {
    backend.getConfig.mockRejectedValueOnce(new Error('x'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(persistV2Bars({ scene: { order: ['b'] } })).resolves.toBeUndefined();
    expect(appState.uiMobileV2Bars).toEqual({ scene: { order: ['b'] } });
    spy.mockRestore();
  });
});
