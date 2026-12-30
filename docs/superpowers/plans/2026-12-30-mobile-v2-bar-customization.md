# 모바일 V2 하단 줄 버튼 순서·숨김 편집 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 모바일 V2 하단 줄 5벌(scene, scene-select, grid, grid-select, detail)에서 더보기 안 「편집」으로 들어가 버튼을 끌어 순서를 바꾸고, 멀리 끌어 숨기고, 숨긴 버튼을 다시 꺼내게 한다.

**Architecture:** 저장은 새 설정 키 `uiMobileV2Bars`(줄 id → `{order, hidden}`). 해석·편집 연산·놓을 자리 판정은 순수 함수 모듈 `models/v2BarLayout.ts`. 세 화면(씬 목록, 이미지 그리드, 상세 보기)은 지금의 `V2MainRow`+`V2TierRows` 조합 대신 새 `V2Bar`에 줄 정의(`V2BarDef`)를 넘긴다. `V2Bar`는 해석 결과대로 하단 줄·더보기를 그리고, 편집 상태는 `V2BarEditor`(포인터 이벤트 끌기)가 맡는다. 사용 설명서(`GuideSpotlight`)는 줄 래퍼의 DOM 표식으로 "더보기 안 / 숨김"을 읽는다.

**Tech Stack:** React 18, TypeScript 5.2, MobX(`mobx-react-lite` observer, `@observable accessor`), Tailwind, Jest 29 + jsdom 20 + @testing-library/react 14, Capacitor 6.

**Spec:** `docs/superpowers/specs/2026-12-29-mobile-v2-bar-customization-design.md` (2026-12-30 승인)

## Global Constraints

- 대상은 모바일 V2 하단 줄뿐. `src/renderer/models/uiLayout.ts`, `src/renderer/componenets/ToolbarDnd.tsx`, V1·PC 툴바, `uiToolbar` 형식은 바꾸지 않는다.
- 한 번도 편집하지 않은 줄은 지금과 똑같이 그린다: 칸 순서·칸 수·라벨·아이콘·톤·disabled·위로 밀기·data-* 표식. 유일한 예외(스펙 §6.3): 씬 목록 「더보기」 칸은 더보기가 비어도 비활성으로 만들지 않는다.
- 기존 표식 문자열을 지운다거나 이름을 바꾸지 않는다: `data-v2-slot`, `data-v2-tier`, `data-v2-tier-row`, `data-v2-tier-cell`, `data-v2-tier-blank`, `data-v2-tier-back`, `data-v2-main-row`, `data-guide-target`, `data-v2-bottom`, `data-v2-gallery-bar`, `data-v2-detail-bar`, `data-guide-scene`, `data-guide-more-tools`, `data-undo-anchor`, `data-edge-swipe-ignore`.
- 설정 키 `uiMobileV2Bars`. 줄 id는 정확히 `'scene' | 'scene-select' | 'grid' | 'grid-select' | 'detail'`(배포 후 불변).
- 하단 줄 칸 수 `mainCount`(고정 칸 제외): scene 4, scene-select 4, grid 4, grid-select 3, detail 5. 더보기 둘째 줄 칸 수 = `mainCount` + 고정 칸 수(scene 5, grid 5, grid-select 5, detail 6 — 지금 값과 같다).
- 고정 칸(움직이지도 숨겨지지도 않음): scene·grid·detail = 「더보기」(끝). grid-select = 「더보기」, 「완료」(`done`)(끝 두 칸, 이 순서). scene-select = 「완료」(`select-end`, 끝).
- 상세 보기 "그 밖의 플러그인 버튼" id = `` `plugin:${b.id ?? pluginLabel(b)}` ``. 즐겨찾기·인페인트 칸 id는 지금처럼 `fav`·`inpaint`.
- 문구(그대로): 「편집」, 「초기화」, 「완료」, 안내 「끌어서 순서 바꾸기」, 「놓으면 숨김」, 숨긴 줄 머리 「숨긴 버튼 — 끌어서 다시 꺼내기」, 숨긴 것이 없을 때 「멀리 끌어다 놓으면 숨겨집니다」, 전환 「평소 줄」 | 「선택 중 줄」, 설명서 숨김 안내 `「${label}」 버튼이 하단 줄 편집에서 숨겨져 있습니다. 더보기 → 편집에서 다시 꺼낼 수 있습니다.`
- 주석은 저장소 관례대로 한국어 + 날짜 `(2026-12-30)`.
- specGuard(`src/renderer/models/__tests__/specGuard.test.ts`) 규칙을 지킨다: z-index 51 이상 리터럴 금지(떠 다니는 복제본은 `z-[var(--z-context-menu)]`), `round-button`에 `rounded-full`·`!` 패딩 금지, 뒤로 가기는 `backStackService.push`로만.
- 타입 검사 명령: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep "error TS" | grep -v "src/main/__tests__/agentMcp"` → 출력 없음이 통과(기준선 6건은 모두 `src/main/__tests__/agentMcp*.test.ts`, MCP SDK 미설치).
- 전체 테스트 기준선(2026-12-30): `npx jest` → `Test Suites: 2 failed, 415 passed` — 실패 2개는 `agentMcpbRelay.test.ts`·`agentMcpSdkCompat.test.ts`(같은 이유). 이 두 개 말고는 실패가 없어야 한다.
- 저장 함수가 config 에 넘기는 값은 MobX 프록시가 아닌 평범한 객체여야 한다(Electron IPC 구조화 복제).

## Review Focus

1. **한 줄의 움직이는 버튼을 전부 숨김** — 하단 줄은 빈칸만 남아도 「더보기」는 열리고 「편집」으로 되돌릴 수 있어야 한다. → Task 5 테스트 `다 숨겨도 더보기를 열어 편집할 수 있다`.
2. **연달아 빠르게 놓기** — 저장(getConfig→setConfig)이 겹쳐도 마지막 배치가 config 에 남아야 한다. → Task 1 테스트 `저장이 겹치면 마지막 배치가 남는다`.
3. **편집 중 더보기 칸 속 실제 버튼을 탭** — 칸 안의 원래 버튼(onClick)이 실행되면 안 된다. → Task 6 테스트 `편집 중 탭은 기능을 실행하지 않는다`.
4. **끌다가 취소(pointercancel·뒤로 가기)** — 아무것도 저장되지 않고 복제본·붉은 표시가 사라져야 한다. → Task 7 테스트 `끌다가 취소하면 아무것도 바뀌지 않는다`, `끄는 중 뒤로 가기는 편집을 끝내고 저장하지 않는다`.
5. **선택 모드가 아닐 때 선택 중 줄 편집** — 비활성(disabled) 버튼도 집혀서 옮겨져야 한다. → Task 7 테스트 `비활성 칸도 집힌다`.

## File Structure

| 파일 | 할 일 |
|---|---|
| `src/main/config.ts` | 타입 `V2BarId`·`V2BarLayout`·`UiMobileV2Bars`, 필드 `uiMobileV2Bars?` |
| `src/renderer/models/configSync.ts` | 제외 목록에 `'uiMobileV2Bars'` |
| `src/renderer/models/AppService.ts` | 미러 `uiMobileV2Bars` |
| `src/renderer/componenets/App.tsx` | 시작·config-changed 때 미러 읽기 |
| `src/renderer/models/v2BarStore.ts` (신규) | `persistV2Bars` — 미러 반영 + config 저장 |
| `src/renderer/models/v2BarLayout.ts` (신규) | 순수 함수: 해석·편집 연산·놓을 자리 판정·래퍼 표식·설명서 보조 |
| `src/renderer/componenets/MobileV2Bars.tsx` | `V2BarItem`·`V2BarDef` 타입과 보조 함수, `V2Slot` 공개, `V2NodeCell` 분리, `V2MainRow` children, `V2TierRows` header |
| `src/renderer/componenets/V2Bar.tsx` (신규) | 평소 상태 그리기, 더보기 열림·편집 상태 보유 |
| `src/renderer/componenets/V2BarEditor.tsx` (신규) | 편집 상태 화면, 끌기 |
| `src/renderer/componenets/SceneQueueControl.tsx` | 씬 목록 하단 줄 → `V2Bar` |
| `src/renderer/componenets/ResultViewer.tsx` | 이미지 그리드·상세 보기 하단 줄 → `V2Bar` |
| `src/renderer/componenets/GuideSpotlight.tsx` | 상세 보기 열림 판정, 더보기/숨김 안내 |
| 테스트 (모두 `src/renderer/models/__tests__/`) | `v2BarStore.test.ts`, `v2BarLayout.test.ts`, `mobileV2Bars.test.tsx`, `v2Bar.test.tsx`, `v2BarEditor.test.tsx`, `v2BarWiring.test.ts` 신규, `configSync.test.ts` 수정 |

## 스펙 대비 구현 세부(계획 단계에서 정한 것)

스펙에서 *[내 판단]*으로 열어 둔 것을 아래처럼 구체화한다. 사용자에게 계획을 넘길 때 이 목록을 같이 알린다.

- 설명서의 상세 보기 열림 판정: 스펙은 `appState.resultViewerOpen` + `data-guide-scene`. 계획은 **보이는 `[data-v2-detail-bar]` 래퍼(V2) → 없으면 지금처럼 다운로드 버튼(PC·클래식)**. 래퍼에 이미 `data-guide-scene`이 있어 씬 판정까지 되고, PC 경로는 한 글자도 안 바뀐다.
- 숨김 판정: 스펙은 "설명서가 `resolveV2Bar`를 직접 부른다". `available` 목록은 화면만 알기 때문에, 계획은 래퍼 표식 `data-v2-hidden-ids`로 읽는다(`data-v2-more-ids`와 같은 방식).
- 래퍼 표식은 언제나 **평소 줄(bars[0])** 기준이다. 씬 목록의 `data-guide-more-tools`가 지금도 선택 모드와 상관없이 평소 줄 더보기 목록이기 때문(설명서 `exitSelection` 판정이 이것을 쓴다).
- 편집 상태의 빈칸은 점선 테두리로 보이게 한다(놓을 수 있는 자리임을 알리려고). 놓일 자리 강조 표시는 이번에 넣지 않는다.
- 놓을 자리 규칙: 칸 위에 놓으면 그 칸 자리를 차지한다(뒤가 밀림). 고정 칸 위는 그 바로 앞 칸으로 본다. 줄 묶음 밖 24px 넘게 떨어지면 숨김, 그 안쪽(머리줄 등)은 제자리.

---

### Task 1: 설정 키 · 미러 · 저장

**Files:**
- Modify: `src/main/config.ts` (타입은 `UiToolbarConfig` 근처 ~249, 필드는 `uiMobileV2Parts` 바로 아래 ~163)
- Modify: `src/renderer/models/configSync.ts` (`CONFIG_SYNC_EXCLUDED`, `'uiMobileV2Parts'` 바로 아래 ~116)
- Modify: `src/renderer/models/AppService.ts` (`uiMobileV2Parts` 미러 바로 아래 ~335)
- Modify: `src/renderer/componenets/App.tsx` (`appState.uiMobileV2Parts = conf.uiMobileV2Parts;` 바로 아래 ~331)
- Create: `src/renderer/models/v2BarStore.ts`
- Test: `src/renderer/models/__tests__/v2BarStore.test.ts` (신규), `src/renderer/models/__tests__/configSync.test.ts` (수정)

**Interfaces:**
- Produces:
  ```ts
  // src/main/config.ts
  export type V2BarId = 'scene' | 'scene-select' | 'grid' | 'grid-select' | 'detail';
  export interface V2BarLayout {
    order: string[];   // 하단 줄+더보기 합친 순서(고정 칸 제외). 앞 mainCount 개가 하단 줄
    hidden?: string[]; // 숨긴 버튼 id(숨긴 순서)
  }
  export type UiMobileV2Bars = Partial<Record<V2BarId, V2BarLayout>>;
  // Config: uiMobileV2Bars?: UiMobileV2Bars;
  // appState.uiMobileV2Bars: UiMobileV2Bars  (@observable accessor, 기본 {})
  // src/renderer/models/v2BarStore.ts
  export function persistV2Bars(next: UiMobileV2Bars): Promise<void>;
  ```

- [ ] **Step 1: 실패하는 테스트 쓰기**

`configSync.test.ts`의 `describe('화이트리스트')` 안에 추가:

```ts
it('모바일 V2 하단 줄 배치(uiMobileV2Bars)는 기기별 — 제외 목록(uiToolbar 와 같은 취급)', () => {
  expect(CONFIG_SYNC_EXCLUDED).toContain('uiMobileV2Bars');
});
```

`v2BarStore.test.ts` 신규:

```ts
/** @jest-environment jsdom */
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
```

- [ ] **Step 2: 실패 확인**

Run: `npx jest src/renderer/models/__tests__/v2BarStore.test.ts src/renderer/models/__tests__/configSync.test.ts`
Expected: FAIL — `Cannot find module '../v2BarStore'`, 그리고 `toContain('uiMobileV2Bars')` 실패.

- [ ] **Step 3: 구현**

- `config.ts`: Interfaces 의 타입 셋을 export, `Config`에 `uiMobileV2Bars?: UiMobileV2Bars;`(주석: "모바일 V2 하단 줄 버튼 배치(2026-12-30). 키 = 줄 id(배포 후 불변). 없음 = 기본 배치(현행). 해석은 renderer models/v2BarLayout.ts 단일 출처.").
- `configSync.ts`: `CONFIG_SYNC_EXCLUDED`의 `'uiMobileV2Parts',` 다음 줄에 `'uiMobileV2Bars',`.
- `AppService.ts`: `@observable accessor uiMobileV2Bars: UiMobileV2Bars = {};` (`UiMobileV2Bars`는 기존 `import type { Config, … } from '../../main/config'`에 추가).
- `App.tsx`: `appState.uiMobileV2Bars = conf.uiMobileV2Bars ?? {};`
- `v2BarStore.ts`: `import { toJS } from 'mobx'`, `import { backend } from '.'`, `import { appState } from './AppService'`. 모듈 변수 `latest`에 `toJS(next)`를 담고 → `appState.uiMobileV2Bars = latest` → `await backend.getConfig()` → `await backend.setConfig({ ...config, uiMobileV2Bars: latest })`(await **뒤에** 읽은 `latest` — 겹친 저장에서 마지막 값이 이긴다). 실패는 `console.error('하단 줄 배치 저장 실패:', e)`. 패턴은 `ToolbarDnd.tsx:123 applyToolbarMove`와 같다.

- [ ] **Step 4: 통과 확인**

Run: `npx jest src/renderer/models/__tests__/v2BarStore.test.ts src/renderer/models/__tests__/configSync.test.ts`
Expected: PASS.
Run: 타입 검사 명령(Global Constraints) → 출력 없음(`configSync.test.ts`의 "모든 Config 필드 분류" 컴파일 점검 포함).

- [ ] **Step 5: 커밋**

```bash
git add src/main/config.ts src/renderer/models/configSync.ts src/renderer/models/AppService.ts src/renderer/componenets/App.tsx src/renderer/models/v2BarStore.ts src/renderer/models/__tests__/v2BarStore.test.ts src/renderer/models/__tests__/configSync.test.ts
git commit -m "모바일 V2 하단 줄 배치 설정 키(uiMobileV2Bars)·미러·저장"
```

---

### Task 2: 해석 · 편집 연산 · 래퍼 표식 (순수 함수)

**Files:**
- Create: `src/renderer/models/v2BarLayout.ts`
- Test: `src/renderer/models/__tests__/v2BarLayout.test.ts`

**Interfaces:**
- Consumes: `V2BarId`, `V2BarLayout`, `UiMobileV2Bars` (Task 1, `import type … from '../../main/config'`).
- Produces:
  ```ts
  export interface V2BarResolved {
    main: string[];      // 하단 줄(앞 mainCount 개, 지금 문맥에 있는 것만)
    more: string[];      // 더보기(같은 순서)
    hidden: string[];    // 지금 문맥에 있는 숨긴 버튼(숨긴 순서) — 편집 상태 숨긴 줄
    layout: V2BarLayout; // 정규화한 전체 저장값(지금 문맥에 없는 id 포함) — 편집 연산의 입력
  }
  export type V2BarDrop = { zone: 'bar'; index: number } | { zone: 'hidden' };
  export function resolveV2Bar(available: readonly string[], saved: V2BarLayout | undefined, mainCount: number): V2BarResolved;
  export function moveV2BarItem(layout: V2BarLayout, visible: readonly string[], id: string, drop: V2BarDrop): V2BarLayout;
  export function resetV2Bar(bars: UiMobileV2Bars, id: V2BarId): UiMobileV2Bars;
  export function v2BarMarkers(r: V2BarResolved): { 'data-v2-more-ids': string; 'data-v2-hidden-ids': string };
  export function readV2Placement(host: Element | null | undefined, itemId: string): 'more' | 'hidden' | null;
  export const V2_DETAIL_GUIDE_ITEMS: Readonly<Record<'result-download-button' | 'result-inpaint' | 'result-variant', string>>;
  // = { 'result-download-button': 'download', 'result-inpaint': 'inpaint', 'result-variant': 'plugin:variant' }
  export function v2HiddenGuideText(label: string): string;
  ```

규칙(테스트가 고정한다):
- `available`의 중복은 첫 번째만.
- `saved` 없음 → `layout = { order: available }`, 숨김 없음.
- `saved` 있음 → `order` = `saved.order`에서 `saved.hidden`에 있는 id를 뺀 것(둘 다 있으면 숨김이 이긴다). 지금 문맥에 없는 id도 남긴다. 그다음 `available`을 기본 순서대로 돌며 `order`·`hidden` 어디에도 없는 id(새 버튼)를 **기본 순서상 가장 가까운 앞 이웃(이미 `order`에 있는 것) 바로 뒤**에 끼운다. 앞 이웃이 없으면 맨 앞(`presetLayout.ts resolvePresetOrder`와 같은 방침).
- `visible` = `order` 중 `available`에 있는 것 → `main` = 앞 `mainCount`개, `more` = 나머지. `hidden` = `layout.hidden` 중 `available`에 있는 것.
- `moveV2BarItem`: `drop.index`는 **놓은 뒤 보이는 순서(main+more)에서의 최종 자리**. `visible`에서 `id`를 뺀 목록의 `index` 번째 앞에 끼우고, `index`가 그 길이 이상이면 마지막 보이는 id 바로 뒤(보이는 것이 없으면 `order` 끝). `order`·`hidden`에서 `id`를 먼저 지운다. `{ zone: 'hidden' }`이면 `hidden` 끝에 붙인다. `hidden`이 비면 키를 뺀다. 입력은 바꾸지 않는다.
- `v2BarMarkers`: 공백으로 이어 붙인 more·hidden id.
- `readV2Placement`: `host`의 두 속성을 공백으로 나눠 `itemId`가 있으면 `'more'`/`'hidden'`, 없거나 `host` 없음이면 `null`.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```ts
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
```

(파일 머리에 `/** @jest-environment jsdom */` — `document.createElement` 사용.)

- [ ] **Step 2: 실패 확인** — Run: `npx jest src/renderer/models/__tests__/v2BarLayout.test.ts` → FAIL (`Cannot find module '../v2BarLayout'`).
- [ ] **Step 3: 구현** — 위 Interfaces 와 규칙대로 `v2BarLayout.ts`를 만든다. 의존성은 `config.ts` 타입뿐(appState·backend 를 가져오지 않는다).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/models/v2BarLayout.ts src/renderer/models/__tests__/v2BarLayout.test.ts
git commit -m "모바일 V2 하단 줄 배치 해석·편집 연산(순수 함수)"
```

---

### Task 3: 놓을 자리 판정 (순수 함수)

**Files:**
- Modify: `src/renderer/models/v2BarLayout.ts`
- Test: `src/renderer/models/__tests__/v2BarLayout.test.ts`

**Interfaces:**
- Consumes: `V2BarDrop` (Task 2).
- Produces:
  ```ts
  export interface V2Rect { left: number; top: number; right: number; bottom: number }
  export interface V2DropCell { rect: V2Rect; blank?: boolean }
  export interface V2DropZones {
    main: { box: V2Rect; cells: V2DropCell[] };          // 하단 줄 움직이는 칸·빈칸(그린 순서). 고정 칸은 넣지 않는다
    more: { box: V2Rect; cells: V2DropCell[] } | null;   // 더보기 칸·빈칸(줄 순서대로 이어서). 더보기 없는 줄은 null
    hidden: { box: V2Rect } | null;                      // 숨긴 줄
    group: V2Rect;                                       // 머리줄·더보기·하단 줄·숨긴 줄을 다 덮는 사각형
  }
  export const V2_HIDE_DISTANCE_PX = 24;
  export function pickV2Drop(x: number, y: number, zones: V2DropZones, hideDistancePx?: number): V2BarDrop | null;
  ```

규칙: (1) `hidden.box` 안 → `{zone:'hidden'}`. (2) `more.box` 안 → `more.cells` 중 중심이 가장 가까운 칸(유클리드). 빈칸이 아닌 j번째(빈칸 빼고 센 순번)면 `index = mainVisible + j`, 빈칸이거나 칸이 없으면 `mainVisible + moreVisible`. (3) `main.box` 안 → `main.cells` 중 중심 x가 가장 가까운 칸. 빈칸이 아닌 j번째면 `j`, 빈칸이면 `mainVisible`, 칸이 없으면 `0`. (4) 그 밖: 점에서 `group`까지 거리(안이면 0)가 `hideDistancePx`(기본 24) 초과면 `{zone:'hidden'}`, 아니면 `null`(제자리). `mainVisible`/`moreVisible` = 각 구간의 빈칸 아닌 칸 수.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`v2BarLayout.test.ts`에 추가)

```ts
import { pickV2Drop, type V2DropZones } from '../v2BarLayout';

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
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarLayout.test.ts` → FAIL (`pickV2Drop is not a function`).
- [ ] **Step 3: 구현** — 위 규칙대로 `pickV2Drop`, `V2_HIDE_DISTANCE_PX = 24`.
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/models/v2BarLayout.ts src/renderer/models/__tests__/v2BarLayout.test.ts
git commit -m "모바일 V2 하단 줄 편집: 놓을 자리 판정(순수 함수)"
```

---

### Task 4: `MobileV2Bars.tsx` 부품 정리

**Files:**
- Modify: `src/renderer/componenets/MobileV2Bars.tsx`
- Test: `src/renderer/models/__tests__/mobileV2Bars.test.tsx` (신규)

**Interfaces:**
- Consumes: `resolveV2Bar`, `V2BarResolved` (Task 2), `V2BarId`, `UiMobileV2Bars` (Task 1).
- Produces:
  ```ts
  export type V2BarItem =
    | { id: string; kind: 'slot'; def: V2SlotDef }                  // 지금의 메인 칸
    | { id: string; kind: 'node'; label: string; node: ReactNode }; // 지금의 더보기 칸
  export interface V2BarDef {
    id: V2BarId;
    mainCount: number;
    /** 이 줄에 올 수 있는 버튼 전부, 기본 순서(앞 mainCount 개 = 지금 하단 줄, 나머지 = 지금 더보기) */
    items: V2BarItem[];
    /** 고정 「더보기」 칸(없으면 더보기·「편집」 입구 없음 — scene-select). onTap·expanded 는 V2Bar 가 채운다 */
    more?: Pick<V2SlotDef, 'key' | 'name' | 'icon' | 'guideTarget'>;
    /** 더보기 뒤 고정 칸(「완료」 등), 이 순서로 끝에 */
    end?: V2SlotDef[];
    /** 선택 중 줄 모양(V2MainRow selecting) */
    selecting?: boolean;
  }
  export function v2SlotItem(def: V2SlotDef): V2BarItem;          // id = def.key
  export function v2NodeItem(t: V2TierItem): V2BarItem;           // id = t.id
  export function slotAsTierItem(def: V2SlotDef): V2TierItem;     // 더보기에 놓인 메인 칸(위로 밀기 없음)
  export function v2PerRow(def: V2BarDef): number;                // mainCount + (more?1:0) + (end?.length ?? 0)
  export function resolveV2BarDef(def: V2BarDef, saved: UiMobileV2Bars): V2BarResolved; // resolveV2Bar(items 의 id, saved[def.id], mainCount)
  export const V2_CELL_CLASS: string; // 지금 V2TierRows 안 cellClass 에서 'text-sub' 만 뺀 것
  export const V2Slot: React.FC<{ def: V2SlotDef }>;              // 지금 비공개 → export(본문 불변)
  export const V2NodeCell: React.FC<{ item: V2TierItem; onAfterTap?: () => void }>;
  // V2TierItem 에 cellClass?: string 추가(칸 글자색. 없으면 'text-sub')
  // V2TierRows props 에 header?: ReactNode 추가 — [data-v2-tier] 안 첫 줄 위에 그린다(items 가 비어도 보인다)
  // V2MainRow props: slots?: V2SlotDef[] (선택), children?: ReactNode — slots 다음, UndoBarSlot 앞에 그린다
  ```
- `slotAsTierItem(def)`: `label = def.name`, `node = <button type="button" className="round-button" data-v2-slot={def.key} data-guide-target={def.guideTarget} disabled={def.disabled} aria-label={def.name} onClick={def.onTap}>{def.icon}</button>`, `cellClass` = `def.tone === 'danger'` → `'text-red-500'`, `'accent'` → `'text-sky-500'`, 그 밖 `undefined`.
- `V2NodeCell`: 지금 `V2TierRows` 칸 마크업과 클릭 처리를 그대로 옮긴다(`data-v2-tier-cell`, `v2-tier-cell clickable` 클래스, PC `appState.editMode` 오발 방지, 라벨 탭 → 안의 버튼 `click()` 위임). 지금의 `onClose()` 자리에서 `onAfterTap?.()`를 부른다. `V2TierRows`는 `<V2NodeCell item onAfterTap={onClose} />`를 쓴다. `UtilComponents.tsx:354`(하단 탭)의 `V2MainRow slots=` 사용은 그대로 동작해야 한다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```tsx
/** @jest-environment jsdom */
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
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/mobileV2Bars.test.tsx` → FAIL (`slotAsTierItem`/`v2PerRow` 없음, header 미지원).
- [ ] **Step 3: 구현** — Interfaces 대로. 파일 머리 주석 9행 "칸 구성은 고정(사용자 결정) — 길게 눌러 이동 대상이 아니다."는 지우지 않고, 바로 아래에 "(2026-12-30) 순서·숨김은 더보기 안 「편집」의 편집 상태에서만 바꾼다(V2Bar.tsx). 평소에는 여전히 길게 눌러 옮기지 않는다." 한 줄을 붙인다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. 하단 탭·V2 를 그리는 기존 테스트도: `npx jest $(git grep -l "UtilComponents" -- 'src/**/__tests__/*')` → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/MobileV2Bars.tsx src/renderer/models/__tests__/mobileV2Bars.test.tsx
git commit -m "모바일 V2 하단 줄 부품: 칸 통합 타입·노드 칸 분리·머리 칸"
```

---

### Task 5: `V2Bar` — 평소 상태

**Files:**
- Create: `src/renderer/componenets/V2Bar.tsx`
- Test: `src/renderer/models/__tests__/v2Bar.test.tsx`

**Interfaces:**
- Consumes: Task 4 의 `V2BarDef`·`V2BarItem`·`V2Slot`·`V2NodeCell`·`V2MainRow`·`V2TierRows`·`slotAsTierItem`·`v2PerRow`·`resolveV2BarDef`·`V2_CELL_CLASS`, Task 2 의 `v2BarMarkers`, `appState.uiMobileV2Bars`.
- Produces:
  ```ts
  export const V2Bar: React.FC<{
    /** [평소 줄, 선택 중 줄?] — 둘째가 있으면 편집 머리줄에 「평소 줄 | 선택 중 줄」 전환 */
    bars: readonly [V2BarDef] | readonly [V2BarDef, V2BarDef];
    /** 지금 보이는 줄: 0 = 평소, 1 = 선택 중 */
    active: 0 | 1;
    /** 래퍼 div 에 그대로 다는 표식(data-v2-bottom, data-v2-detail-bar, data-guide-scene …) */
    wrapperProps?: { [attr: `data-${string}`]: string | undefined };
    /** 씬 목록 전용: 래퍼에 data-guide-more-tools(평소 줄 더보기 id)도 단다 */
    guideMoreTools?: boolean;
  }>; // observer
  ```
- 동작:
  - 래퍼 `<div className="relative flex-none" {...wrapperProps} data-v2-bar={bars[0].id} {...v2BarMarkers(평소 줄 해석)} data-guide-more-tools={guideMoreTools ? 평소 줄 more id 공백 연결 : undefined}>`.
  - 상태: `moreOpen`(boolean), `editing`(`0 | 1 | null`). `active`가 바뀌면 `moreOpen = false`.
  - 평소(`editing === null`): `bars[active]`를 해석해 `V2TierRows`(def.more 가 있을 때만, `open={moreOpen}`, `perRow={v2PerRow(def)}`, `items` = more 를 `slot → slotAsTierItem(def)`, `node → {id,label,node}`로, `header` = 「편집」 버튼 `data-v2-edit-entry=""` → `setMoreOpen(false); setEditing(active)`) + `V2MainRow selecting={def.selecting}` 의 children: main 칸(`slot → <V2Slot def/>`, `node → <V2NodeCell item/>`), 모자라는 칸 수만큼 `<div data-v2-main-blank="" aria-hidden="true" className={`invisible ${V2_CELL_CLASS}`} />`, `def.more` → `<V2Slot def={{ ...def.more, onTap: () => setMoreOpen(true), expanded: moreOpen }} />`(비활성 없음), `def.end` 각 `<V2Slot />`.
  - 편집(`editing !== null`): 같은 래퍼 안에 `<V2BarEditor bars={bars} editing={editing} onSwitch={setEditing} onDone={done} />`(Task 6, `done`은 `useCallback`으로 고정해 `setEditing(null)`). 이 Task 에서는 `V2BarEditor`를 아직 만들지 않으므로 편집 분기는 Task 6 에서 붙인다.
  - `items`의 중복 id 는 첫 번째만 그린다(해석과 같은 규칙).

- [ ] **Step 1: 실패하는 테스트 쓰기**

파일 머리(Task 6·7 테스트 파일도 같은 머리를 쓴다):

```tsx
/** @jest-environment jsdom */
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
const keysIn = (root: Element, sel = '[data-v2-slot], [data-v2-tier-cell], [data-v2-main-blank]') =>
  [...root.querySelectorAll(sel)].map((e) => e.getAttribute('data-v2-slot') ?? e.getAttribute('data-v2-tier-cell') ?? 'blank');
const mainRow = (c: Element) => c.querySelector('[data-v2-main-row]')!;
const openMore = (c: Element) => fireEvent.click(c.querySelector('[data-v2-main-row] [data-v2-slot="more"]')!);
beforeEach(() => runInAction(() => { appState.uiMobileV2Bars = {}; }));
```

테스트:

```tsx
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
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2Bar.test.tsx` → FAIL (`Cannot find module '../../componenets/V2Bar'`).
- [ ] **Step 3: 구현** — Interfaces 의 동작대로 `V2Bar.tsx`(편집 분기 제외).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/V2Bar.tsx src/renderer/models/__tests__/v2Bar.test.tsx
git commit -m "모바일 V2 하단 줄: 저장 배치대로 그리는 V2Bar(평소 상태)"
```

---

### Task 6: `V2BarEditor` — 편집 상태 화면

**Files:**
- Create: `src/renderer/componenets/V2BarEditor.tsx`
- Modify: `src/renderer/componenets/V2Bar.tsx` (편집 분기 연결)
- Test: `src/renderer/models/__tests__/v2BarEditor.test.tsx` (Task 5 와 같은 파일 머리·도우미)

**Interfaces:**
- Consumes: Task 4 부품, `resolveV2BarDef`, `v2PerRow`, Task 2 `resetV2Bar`, Task 1 `persistV2Bars`, `backStackService.push`, `tierRows`(`models/mobileV2.ts`).
- Produces:
  ```ts
  export const V2BarEditor: React.FC<{
    bars: readonly V2BarDef[];
    editing: 0 | 1;
    onSwitch: (i: 0 | 1) => void;
    onDone: () => void;
  }>; // observer
  ```
- 화면(위→아래, 모두 V2Bar 래퍼 안):
  - 바탕 `<div data-v2-edit-back="" className="fixed inset-0 z-10" />` — 탭을 삼키기만 하고 닫지 않는다. 배경 기본 `rgba(0,0,0,0.25)`.
  - 윗부분 `<div data-v2-edit-group="" className="absolute left-0 right-0 bottom-full z-20 flex flex-col bg-[var(--c-zone)] border-t line-color …">`:
    - 머리줄 `data-v2-edit-head`: 「초기화」(`data-v2-edit-reset`) · 가운데(`bars.length > 1` → 「평소 줄」「선택 중 줄」 두 버튼 `data-v2-edit-switch="0"|"1"`, `aria-pressed`; 아니면 「끌어서 순서 바꾸기」) · 「완료」(`data-v2-edit-done`).
    - `def.more`가 있으면 더보기 구간 `data-v2-edit-zone="more"`: `tierRows(more, v2PerRow(def))` 줄. 비었으면 빈칸 한 줄. 빈칸 = `<div data-v2-edit-blank="" className={`${V2_CELL_CLASS} border border-dashed line-color`} />`.
  - 하단 줄 `<div data-v2-edit-group="" data-v2-edit-zone="main" className="relative z-20">` 안에 `<V2MainRow selecting={def.selecting}>`: main 편집 칸, 모자란 칸만큼 빈칸(위와 같은 모양), 고정 칸(`more`·`end`)은 `pointer-events-none opacity-40` 래퍼 안의 `V2Slot`(onTap 빈 함수).
  - 숨긴 줄 `<div data-v2-edit-group="" data-v2-edit-zone="hidden" className="relative z-20 bg-[var(--c-zone)] border-t line-color">`: 머리 「숨긴 버튼 — 끌어서 다시 꺼내기」, `tierRows(hidden, perRow)` 편집 칸(흐리게). 없으면 「멀리 끌어다 놓으면 숨겨집니다」.
  - 편집 칸 `<div data-v2-edit-cell={id} className={`${V2_CELL_CLASS} v2-tier-cell toolbar-wiggle …`} style={{ touchAction: 'none' }} onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); }}>` 안에 `pointer-events-none` 내용: slot → `def.icon` + `def.name`(def.disabled 면 `opacity-50`, 톤 색), node → `item.node` + `label`. 기존 표식(`data-v2-slot`·`data-v2-tier-cell`)은 편집 칸에 달지 않는다.
- 동작: 「초기화」 → `persistV2Bars(resetV2Bar(appState.uiMobileV2Bars, def.id))`. 「완료」·Escape(`window` keydown capture, `stopPropagation`)·Android 뒤로 가기(`backStackService.push(onDone)`, 해제는 `handle.remove()`) → `onDone`. 전환 → `onSwitch(i)`.
- `V2Bar`: `editing !== null`이면 평소 그리기 대신 `<V2BarEditor … />`. 진입은 Task 5 의 「편집」 버튼(`setEditing(active)`).

- [ ] **Step 1: 실패하는 테스트 쓰기** (Task 5 테스트 파일 머리·`gridDef`·`selectDef`·`slot`·`node`·`openMore`를 그대로 복사)

```tsx
const { backStackService } = jest.requireMock('../BackStackService');
const { backend } = jest.requireMock('..');
const enterEdit = (c: Element) => { openMore(c); fireEvent.click(c.querySelector('[data-v2-edit-entry]')!); };
const cellIds = (c: Element, zone: string) =>
  [...c.querySelectorAll(`[data-v2-edit-zone="${zone}"] [data-v2-edit-cell]`)].map((e) => e.getAttribute('data-v2-edit-cell'));

describe('V2BarEditor 편집 상태 (2026-12-30)', () => {
  beforeEach(() => jest.clearAllMocks());
  it('편집으로 들어가면 머리줄·더보기·하단 줄·숨긴 줄이 함께 보인다', () => {
    const { container } = render(<V2Bar bars={[gridDef()]} active={0} />);
    enterEdit(container);
    expect(container.querySelector('[data-v2-edit-head]')!.textContent).toContain('끌어서 순서 바꾸기');
    expect([cellIds(container, 'main'), cellIds(container, 'more'), cellIds(container, 'hidden')]).toEqual([['a', 'b', 'c', 'd'], ['e', 'f'], []]);
    expect(container.querySelector('[data-v2-edit-zone="hidden"]')!.textContent).toContain('멀리 끌어다 놓으면 숨겨집니다');
    expect(container.querySelector('[data-v2-edit-cell="a"]')!.className).toContain('toolbar-wiggle');
    expect(backStackService.push).toHaveBeenCalledTimes(1);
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
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarEditor.test.tsx` → FAIL.
- [ ] **Step 3: 구현** — Interfaces 대로 `V2BarEditor.tsx`, `V2Bar.tsx` 편집 분기.
- [ ] **Step 4: 통과 확인** — `npx jest src/renderer/models/__tests__/v2BarEditor.test.tsx src/renderer/models/__tests__/v2Bar.test.tsx` → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/V2BarEditor.tsx src/renderer/componenets/V2Bar.tsx src/renderer/models/__tests__/v2BarEditor.test.tsx
git commit -m "모바일 V2 하단 줄: 편집 상태 화면(초기화·전환·완료·뒤로 가기)"
```

---

### Task 7: 끌기

**Files:**
- Modify: `src/renderer/componenets/V2BarEditor.tsx`
- Test: `src/renderer/models/__tests__/v2BarEditor.test.tsx`

**Interfaces:**
- Consumes: Task 3 `pickV2Drop`·`V2DropZones`, Task 2 `moveV2BarItem`, Task 1 `persistV2Bars`, `hapticTick`(`./haptics`).
- Produces:
  ```ts
  /** 편집 화면 뿌리에서 구간·칸 사각형을 잰다(집을 때 한 번). 칸은 [data-v2-edit-cell]·[data-v2-edit-blank] 를 DOM 순서로 */
  export function measureV2DropZones(root: HTMLElement): V2DropZones;
  ```
- 동작:
  - 편집 칸 `pointerdown` → `preventDefault`, `setPointerCapture`(try), `measureV2DropZones`, `hapticTick()` 한 번, 끄는 상태 `{ id, x, y, dx, dy, w, h, drop }` 시작. 원래 칸은 `data-v2-dragging=""` + 점선·흐림.
  - `pointermove` → `drop = pickV2Drop(x, y, zones)`. 떠 다니는 복제본 `createPortal(<div data-v2-drag-ghost="" className="fixed pointer-events-none z-[var(--z-context-menu)] …" style={{ left: x - dx, top: y - dy, width: w, height: h }}>…</div>, document.body)`. `drop?.zone === 'hidden'`이면 바탕(`data-v2-edit-back`) 배경을 `rgba(239,68,68,0.22)`로, 복제본 위에 `<span data-v2-hide-pill="">놓으면 숨김</span>`.
  - `pointerup` → `drop`이 있으면 `persistV2Bars({ ...appState.uiMobileV2Bars, [def.id]: moveV2BarItem(r.layout, [...r.main, ...r.more], id, drop) })`. 끄는 상태 끝.
  - `pointercancel` → 저장 없이 끝. 편집이 끝나 언마운트되면(뒤로 가기) 끄는 상태도 버려진다.
  - 고정 칸에는 끌기 처리기를 달지 않는다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`v2BarEditor.test.tsx`에 추가)

```tsx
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
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarEditor.test.tsx` → 끌기 describe FAIL.
- [ ] **Step 3: 구현** — Interfaces 의 동작대로.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 PASS. specGuard 도: `npx jest src/renderer/models/__tests__/specGuard.test.ts` → PASS.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/V2BarEditor.tsx src/renderer/models/__tests__/v2BarEditor.test.tsx
git commit -m "모바일 V2 하단 줄 편집: 끌어서 옮기기·멀리 끌어 숨기기·다시 꺼내기"
```

---

### Task 8: 씬 목록 하단 줄 연결

**Files:**
- Modify: `src/renderer/componenets/SceneQueueControl.tsx` (import ~146, 더보기 상태 ~1410–1415, 하단 줄 ~3705–3855)
- Test: `src/renderer/models/__tests__/v2BarWiring.test.ts` (신규)

**Interfaces:**
- Consumes: `V2Bar` (Task 5), `v2SlotItem`·`v2NodeItem`·`V2BarDef` (Task 4).

- [ ] **Step 1: 실패하는 테스트 쓰기**

```ts
// 모바일 V2 하단 줄 편집(2026-12-30) 연결 가드 — 세 화면이 V2Bar 를 쓰고 줄 id 가 계약대로인지.
import * as fs from 'fs';
import * as path from 'path';

const read = (f: string) => fs.readFileSync(path.resolve(__dirname, '..', '..', 'componenets', f), 'utf8');

describe('하단 줄 V2Bar 연결', () => {
  it('씬 목록: scene·scene-select 두 줄, 래퍼 표식, 옛 조합 없음', () => {
    const src = read('SceneQueueControl.tsx');
    for (const s of ["id: 'scene'", "id: 'scene-select'", '<V2Bar', 'guideMoreTools', "'data-v2-bottom': ''"]) expect(src).toContain(s);
    for (const s of ['<V2TierRows', '<V2MainRow', 'setV2Tier']) expect(src).not.toContain(s);
  });
});
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts` → FAIL.
- [ ] **Step 3: 구현**
  - import: `V2MainRow`·`V2TierRows`를 빼고 `v2NodeItem, v2SlotItem, type V2BarDef`를 `./MobileV2Bars`에서, `V2Bar`를 `./V2Bar`에서.
  - `v2Tier`·`closeV2Tier`·선택 모드 접기 effect(~1410–1415)를 지운다(V2Bar 가 더보기 상태를 갖고, 보이는 줄이 바뀌면 접는다). 지우는 자리에 "(2026-12-30) 더보기 펼침은 V2Bar 가 맡는다" 한 줄.
  - `mainSlots`에서 `key: 'more'` 칸을 빼고, `selectSlots`에서 `key: 'select-end'` 칸을 `selectEnd` 상수로 뺀다(두 배열 위 주석은 그대로 — 기본 순서가 원작자 결정이므로).
  - 정의:
    ```tsx
    const sceneBar: V2BarDef = {
      id: 'scene', mainCount: 4,
      items: [...mainSlots.map(v2SlotItem), ...moreIds.map((id) => v2NodeItem({ id, label: sceneV2Label(id), node: buttonNode(id) }))],
      more: { key: 'more', name: '더보기', icon: <ActionIcon id="more" size={17} /> },
    };
    const sceneSelectBar: V2BarDef = { id: 'scene-select', mainCount: 4, selecting: true, items: selectSlots.map(v2SlotItem), end: [selectEnd] };
    ```
  - 래퍼 div(`data-v2-bottom`, `data-guide-more-tools`, `V2TierRows`, `V2MainRow` ~3841–3854)를 `<V2Bar bars={[sceneBar, sceneSelectBar]} active={selecting ? 1 : 0} wrapperProps={{ 'data-v2-bottom': '' }} guideMoreTools />`로 바꾼다. 그 뒤의 `ToolbarOverflowMenu`·포털은 그대로.
- [ ] **Step 4: 통과 확인**
  - `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts` → PASS.
  - `npx jest $(git grep -l "SceneQueueControl" -- 'src/**/__tests__/*')` → PASS.
  - 타입 검사 명령 → 출력 없음.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/SceneQueueControl.tsx src/renderer/models/__tests__/v2BarWiring.test.ts
git commit -m "모바일 V2 씬 목록 하단 줄을 V2Bar 로(순서·숨김 편집)"
```

---

### Task 9: 이미지 그리드 · 상세 보기 하단 줄 연결

**Files:**
- Modify: `src/renderer/componenets/ResultViewer.tsx` (import ~50; 상세: `v2More` ~1533, `detailSlots` ~1724–1746, 플러그인 칸 ~1779–1787, 렌더 ~2276–2279; 그리드: `v2More` ~2337, `moreSlot`·`gallerySlots`·`gallerySelectSlots` ~3254–3315, 렌더 ~3795–3804)
- Test: `src/renderer/models/__tests__/v2BarWiring.test.ts`

**Interfaces:**
- Consumes: Task 4·5 와 같다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`v2BarWiring.test.ts`의 describe 에 추가)

```ts
it('이미지 그리드·상세 보기: grid·grid-select·detail, 플러그인 안정 id, 옛 조합 없음', () => {
  const src = read('ResultViewer.tsx');
  for (const s of ["id: 'grid'", "id: 'grid-select'", "id: 'detail'", '`plugin:${', "'data-v2-detail-bar': ''", "'data-v2-gallery-bar': ''", "guideTarget: 'result-more'"]) expect(src).toContain(s);
  for (const s of ['<V2TierRows', '<V2MainRow', 'setV2More', 'plugin-${i}']) expect(src).not.toContain(s);
});
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts` → 새 it FAIL.
- [ ] **Step 3: 구현**
  - import: `V2MainRow`·`V2TierRows`를 빼고 `v2NodeItem, v2SlotItem, type V2BarDef`, `V2Bar`.
  - 상세 보기: `v2More` 상태 삭제. `detailSlots`에서 `key: 'more'` 칸 삭제. 플러그인 칸 id `` `plugin:${b.id ?? pluginLabel(b)}` ``(map 의 `i` 인자는 지운다). 정의 `detailBar: V2BarDef = { id: 'detail', mainCount: 5, items: [...detailSlots.map(v2SlotItem), ...detailTier.map(v2NodeItem)], more: { key: 'more', guideTarget: 'result-more', name: '더보기', icon: <ActionIcon id="more" /> } }`. 렌더 ~2276–2279 → `<V2Bar bars={[detailBar]} active={0} wrapperProps={{ 'data-v2-detail-bar': '', 'data-guide-scene': scene.type === 'scene' ? scene.name : undefined }} />`.
  - 그리드: `v2More` 상태·`moreSlot` 삭제. `gallerySlots`에서 `moreSlot` 빼기, `gallerySelectSlots`에서 `moreSlot`과 `done` 빼기(`done`은 `galleryDone` 상수로). 정의 `gridBar = { id: 'grid', mainCount: 4, items: [...gallerySlots.map(v2SlotItem), ...galleryTier.map(v2NodeItem)], more: { key: 'more', name: '더보기', icon: <ActionIcon id="more" /> } }`, `gridSelectBar = { id: 'grid-select', mainCount: 3, selecting: true, items: [...gallerySelectSlots.map(v2SlotItem), ...gallerySelectTier.map(v2NodeItem)], more: { key: 'more', name: '더보기', icon: <ActionIcon id="more" /> }, end: [galleryDone] }`. 렌더 ~3795–3804 → `<V2Bar bars={[gridBar, gridSelectBar]} active={selectMode ? 1 : 0} wrapperProps={{ 'data-v2-gallery-bar': '' }} />`.
  - V2 가 아닐 때 이 배열들은 지금처럼 빈 배열이고 V2Bar 는 `v2 &&` 안에서만 그린다.
- [ ] **Step 4: 통과 확인**
  - `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts` → PASS.
  - `npx jest $(git grep -l "ResultViewer" -- 'src/**/__tests__/*')` → PASS(`imageDragOut`·`resultDetailImageLoad`·`specGuard` 등 원문 검사 포함).
  - 타입 검사 명령 → 출력 없음.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/ResultViewer.tsx src/renderer/models/__tests__/v2BarWiring.test.ts
git commit -m "모바일 V2 이미지 그리드·상세 보기 하단 줄을 V2Bar 로(순서·숨김 편집)"
```

---

### Task 10: 사용 설명서 연동

**Files:**
- Modify: `src/renderer/componenets/GuideSpotlight.tsx` (`findVisibleBySelector` 아래 ~134, `guideEntry` ~201–204, `measure` ~690–780)
- Test: `src/renderer/models/__tests__/v2BarWiring.test.ts`

**Interfaces:**
- Consumes: Task 2 `readV2Placement`·`V2_DETAIL_GUIDE_ITEMS`·`v2HiddenGuideText`.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`v2BarWiring.test.ts`에 추가)

```ts
it('설명서: 상세 보기 열림은 V2 래퍼로, 옮긴·숨긴 버튼 안내', () => {
  const src = read('GuideSpotlight.tsx');
  for (const s of ['function findResultDetailHost', "'[data-v2-detail-bar]'", 'readV2Placement(', 'v2HiddenGuideText(', '[data-v2-bar="scene"][data-v2-hidden-ids~=']) expect(src).toContain(s);
  // 상세 보기 열림 판정에 다운로드 버튼을 직접 쓰지 않는다(옮기거나 숨기면 깨짐)
  expect(src).not.toMatch(/findVisibleBySelector\('\[data-guide-target="result-download-button"\]'\)\s*\n?\s*\?\.closest/);
});
```

- [ ] **Step 2: 실패 확인** — `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts` → 새 it FAIL.
- [ ] **Step 3: 구현**
  - `findResultDetailHost(): HTMLElement | null` = `findVisibleBySelector('[data-v2-detail-bar]') ?? findVisibleBySelector('[data-guide-target="result-download-button"]')`. 주석: V2 는 하단 줄 래퍼(다운로드를 옮기거나 숨겨도 남는다, `data-guide-scene` 보유), PC·클래식은 종전대로 다운로드 버튼(2026-12-30).
  - `measure` 따라하기 판정(~694): `isResOpen = practiceName != null && findResultDetailHost()?.closest<HTMLElement>('[data-guide-scene]')?.dataset.guideScene === practiceName`.
  - `measure` 결과 단계(~717): `const detail = resultStep ? findResultDetailHost() : null;` `const save = detail ? findVisibleBySelector('[data-guide-target="result-download-button"]') : null;`. `entry` 조건과 `else if (gallery || save)`의 `save`를 `detail`로, `shownScene`도 `detail?.closest(...)`로.
  - 결과 분기를 다음으로 바꾼다(기본 배치·PC 에서 결과가 지금과 같다 — `detail`이 다운로드 버튼이면 `readV2Placement`는 `null`):
    ```ts
    } else if (detail && resultAction) {
      targetEl = findVisibleBySelector(`[data-guide-target="${effectiveTargetId}"]`);
      reachedFinal = !!targetEl;
      if (!targetEl) {
        const where = readV2Placement(detail, V2_DETAIL_GUIDE_ITEMS[effectiveTargetId as keyof typeof V2_DETAIL_GUIDE_ITEMS]);
        if (where === 'hidden') {
          message = v2HiddenGuideText(meta.label);
        } else {
          if (where === 'more' || effectiveTargetId === 'result-variant') {
            targetEl = findVisibleBySelector('[data-guide-target="result-more"]');
            message = '상세 보기의 더보기를 여세요.';
          }
          if (!targetEl) message = '이미지생성 탭의 결과 이미지에서 확인하세요.';
        }
      }
    } else if (detail) {
      targetEl = save;
    } else if (gallery?.dataset.galleryState === 'select') {
    ```
    (지금의 `else if (save && transform)`·`else if (save)` 두 가지를 이것으로 대신한다. `mode === 'walkthrough' && shownScene !== practiceName` 분기는 그 앞에 그대로.)
  - `guideEntry`(~201) `if (more) return entry(more, …);` 바로 다음:
    ```ts
    const v2Hidden = find(`[data-v2-bar="scene"][data-v2-hidden-ids~="${meta.toolbarId}"]`);
    if (v2Hidden) return selecting ? exitSelection()
      : entry(find('[data-v2-main-row="main"] [data-v2-slot="more"]', v2Hidden), v2HiddenGuideText(meta.label));
    ```
- [ ] **Step 4: 통과 확인**
  - `npx jest src/renderer/models/__tests__/v2BarWiring.test.ts src/renderer/models/__tests__/guideInteractive.test.ts` → PASS.
  - 타입 검사 명령 → 출력 없음.
- [ ] **Step 5: 커밋**

```bash
git add src/renderer/componenets/GuideSpotlight.tsx src/renderer/models/__tests__/v2BarWiring.test.ts
git commit -m "사용 설명서: V2 하단 줄에서 옮기거나 숨긴 버튼도 위치 안내"
```

---

### Task 11: 전체 확인 · APK · PR 초안

**Files:**
- Create: `C:\Users\harri\AppData\Local\Temp\claude\s\746624312123\scratchpad\pr-v2-bar-customization.md` (저장소 밖)

- [ ] **Step 1: 전체 테스트** — Run: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)"` → Expected: `FAIL`은 `src/main/__tests__/agentMcpbRelay.test.ts`·`src/main/__tests__/agentMcpSdkCompat.test.ts`뿐, `Test Suites: 2 failed, 421 passed`(기준선 415 + 신규 6).
- [ ] **Step 2: 타입 검사** — 타입 검사 명령 → 출력 없음.
- [ ] **Step 3: 디버그 APK**

```bash
npm run build:renderer && npx cap sync android && (cd android && ./gradlew assembleDebug) \
  && git checkout -- android/app/capacitor.build.gradle android/capacitor.settings.gradle \
  && cp android/app/build/outputs/apk/debug/app-debug.apk "SDStudio-main-$(git rev-parse --short HEAD)-v2-bar-edit-debug.apk"
```
Expected: `BUILD SUCCESSFUL`, 저장소 루트에 APK. `git status --short | grep -v '^??'` → 출력 없음.

- [ ] **Step 4: PR 초안** — 위 경로에 스펙 §8 대로: 제목 `feat: 모바일 V2 하단 줄 버튼 순서 바꾸기·숨기기`, 본문 첫머리에 "칸을 고정한 이유 세 가지와 답"(스펙 §1), "손대지 않으면 화면 불변", "V1 툴바 코드 불변", 이어서 동작 요약·확인 목록(실기기 항목은 사용자가 확인한 것만 체크), 맨 끝 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. push·PR 생성은 하지 않는다.
- [ ] **Step 5: 실기기 확인 목록을 사용자에게 넘긴다** (스펙 §6.7): 평소 탭·위로 밀기 불변 / 편집 진입·끌기·밀림·숨김·복원·초기화·완료·뒤로 가기 / 앱 재시작 후 유지 / 일반 씬↔다른 씬의 `sample`, 인페인트 씬의 `copy-to-original`이 오갈 때 자리 유지 / 설명서 위치 보기·따라하기(특히 상세 다운로드를 옮기거나 숨긴 상태).
