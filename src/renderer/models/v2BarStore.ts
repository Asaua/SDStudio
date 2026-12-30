import { runInAction, toJS } from 'mobx';
import type { UiMobileV2Bars } from '../../main/config';
import { backend } from '.';
import { appState } from './AppService';

// 모바일 V2 하단 줄 배치 저장의 단일 관문(2026-12-30) — 미러(appState.uiMobileV2Bars)를 바로 바꾸고 config 에 쓴다.
// 패턴은 ToolbarDnd.tsx applyToolbarMove 와 같다. 두 가지를 더 지킨다:
//  · 연달아 놓아 저장이 겹쳐도 마지막 배치가 남게, config 에 쓰는 값은 getConfig 를 기다린 "뒤에" 읽은 최신값.
//  · Electron IPC 구조화 복제가 MobX 프록시를 못 넘기므로 평범한 객체(toJS)로 바꿔 둔다.
let latest: UiMobileV2Bars = {};

export async function persistV2Bars(next: UiMobileV2Bars): Promise<void> {
  latest = toJS(next);
  const snapshot = latest;
  runInAction(() => {
    appState.uiMobileV2Bars = snapshot;
  });
  try {
    const config = await backend.getConfig();
    await backend.setConfig({ ...config, uiMobileV2Bars: latest });
  } catch (e) {
    console.error('하단 줄 배치 저장 실패:', e);
  }
}
