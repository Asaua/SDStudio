import React, { useCallback, useEffect, useState } from 'react';
import { runInAction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { appState } from '../models/AppService';
import { v2BarMarkers } from '../models/v2BarLayout';
import {
  resolveV2BarDef,
  slotAsTierItem,
  V2_CELL_CLASS,
  V2MainRow,
  V2NodeCell,
  v2PerRow,
  V2Slot,
  V2TierRows,
  v2ItemMap,
  type V2BarDef,
  type V2BarItem,
  type V2TierItem,
} from './MobileV2Bars';
import { V2BarEditor } from './V2BarEditor';

// 모바일 V2 하단 줄(2026-12-30 사용자 결정) — 저장된 배치(appState.uiMobileV2Bars)대로 하단 줄·더보기를 그린다.
//  · 손대지 않은 줄은 화면이 넘긴 기본 순서 그대로(= 현행 모양).
//  · 더보기 안 맨 위 「편집」 → 편집 상태(V2BarEditor). 평소에는 길게 눌러 옮기지 않는다(위로 밀기와 겹치지 않게).
//  · 래퍼 표식(data-v2-bar·data-v2-more-ids·data-v2-hidden-ids)은 늘 평소 줄(bars[0]) 기준 — 사용 설명서가 DOM 만 보고 위치를 안다.

export type V2WrapperProps = { [attr: `data-${string}`]: string | undefined };

/** 더보기 둘째 줄에 놓을 모양 */
export function v2AsTierItem(it: V2BarItem): V2TierItem {
  return it.kind === 'slot'
    ? slotAsTierItem(it.def)
    : { id: it.id, label: it.label, node: it.node };
}

/** 하단 줄에 놓을 모양 */
export const V2MainCell: React.FC<{ item: V2BarItem }> = ({ item }) =>
  item.kind === 'slot' ? (
    <V2Slot def={item.def} />
  ) : (
    <V2NodeCell item={{ id: item.id, label: item.label, node: item.node }} />
  );

export const V2MainBlank: React.FC = () => (
  <div
    data-v2-main-blank=""
    aria-hidden="true"
    className={`invisible ${V2_CELL_CLASS}`}
  />
);

export const V2Bar: React.FC<{
  /** [평소 줄, 선택 중 줄?] — 둘째가 있으면 편집 머리줄에 「평소 줄 | 선택 중 줄」 전환 */
  bars: readonly [V2BarDef] | readonly [V2BarDef, V2BarDef];
  /** 지금 보이는 줄: 0 = 평소, 1 = 선택 중 */
  active: 0 | 1;
  /** 래퍼 div 에 그대로 다는 표식(data-v2-bottom, data-v2-detail-bar, data-guide-scene …) */
  wrapperProps?: V2WrapperProps;
  /** 씬 목록 전용: 래퍼에 data-guide-more-tools(평소 줄 더보기 id)도 단다 */
  guideMoreTools?: boolean;
}> = observer(({ bars, active, wrapperProps, guideMoreTools }) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState<0 | 1 | null>(null);
  useEffect(() => setMoreOpen(false), [active]);
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const doneEditing = useCallback(() => setEditing(null), []);
  // 편집 중인 줄을 알린다 — 씬 목록 줄이면 상단 작업 탭 줄(V2TabStrip)도 함께 편집 상태가 된다
  const editingId = editing === null ? null : (bars[editing] ?? bars[0]).id;
  useEffect(() => {
    if (editingId === null) return undefined;
    runInAction(() => {
      appState.v2BarEditing = editingId;
    });
    return () =>
      runInAction(() => {
        if (appState.v2BarEditing === editingId) appState.v2BarEditing = null;
      });
  }, [editingId]);

  const saved = appState.uiMobileV2Bars;
  const base = resolveV2BarDef(bars[0], saved);
  const def = bars[active] ?? bars[0];
  const r = def === bars[0] ? base : resolveV2BarDef(def, saved);
  const byId = v2ItemMap(def);
  const pick = (ids: string[]) =>
    ids.map((id) => byId.get(id)).filter((x): x is V2BarItem => !!x);
  const main = pick(r.main);

  return (
    <div
      className="relative flex-none"
      {...wrapperProps}
      data-v2-bar={bars[0].id}
      {...v2BarMarkers(base)}
      data-guide-more-tools={guideMoreTools ? base.more.join(' ') : undefined}
    >
      {editing !== null ? (
        <V2BarEditor
          bars={bars}
          editing={editing}
          onSwitch={setEditing}
          onDone={doneEditing}
        />
      ) : (
        <>
          {def.more && (
            <V2TierRows
              open={moreOpen}
              onClose={closeMore}
              perRow={v2PerRow(def)}
              items={pick(r.more).map(v2AsTierItem)}
              header={
                <button
                  type="button"
                  data-v2-edit-entry=""
                  className="w-full h-8 flex items-center justify-center gap-1 text-[12px] text-sub clickable select-none"
                  onClick={() => {
                    setMoreOpen(false);
                    setEditing(active);
                  }}
                >
                  편집
                </button>
              }
            />
          )}
          <V2MainRow selecting={def.selecting}>
            {main.map((it) => (
              <V2MainCell key={it.id} item={it} />
            ))}
            {Array.from(
              { length: Math.max(0, def.mainCount - main.length) },
              (_, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <V2MainBlank key={`blank-${i}`} />
              ),
            )}
            {def.more && (
              <V2Slot
                def={{
                  ...def.more,
                  onTap: () => setMoreOpen(true),
                  expanded: moreOpen,
                }}
              />
            )}
            {def.end?.map((s) => (
              <V2Slot key={s.key} def={s} />
            ))}
          </V2MainRow>
        </>
      )}
    </div>
  );
});
