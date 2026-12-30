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
  it('이미지 그리드·상세 보기: grid·grid-select·detail, 플러그인 안정 id, 옛 조합 없음', () => {
    const src = read('ResultViewer.tsx');
    for (const s of ["id: 'grid'", "id: 'grid-select'", "id: 'detail'", '`plugin:${', "'data-v2-detail-bar': ''", "'data-v2-gallery-bar': ''", "guideTarget: 'result-more'"]) expect(src).toContain(s);
    for (const s of ['<V2TierRows', '<V2MainRow', 'setV2More', 'plugin-${i}']) expect(src).not.toContain(s);
  });
});
