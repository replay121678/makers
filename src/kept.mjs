// 한 번 공개한 질문은 주마다 적어 두고 다음에도 올립니다. 대답이 더 와서 고른 것이 바뀌어도 앞서 나간 주소가 남습니다.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readJson, writeJson } from './genrank.mjs';

const FILE = 'published.json';
export const readKept = data => readJson(join(data, FILE), {});

// 방금 만든 화면에 실린 질문을 더합니다. 공개한 뒤에만 부릅니다.
export async function keepShown(data) {
  const kept = await readKept(data);
  for (const f of await readdir(join(data, 'picked')).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    const { week, shown = [] } = await readJson(join(data, 'picked', f));
    kept[week] = [...new Set([...(kept[week] || []), ...shown])].sort();
  }
  await writeJson(join(data, FILE), kept);
  return kept;
}

// 앞 판에는 있고 새 판에는 없는 화면. 이름을 빼 달라고 한 사람의 화면은 세지 않습니다.
export function lostPages(before, after, hidden = new Set()) {
  const now = new Set(after);
  return before.filter(p => /(^|\/)index\.html$/.test(p) && !now.has(p) && !hidden.has(p.replace(/^p\//, '').replace(/\/index\.html$/, '').toLowerCase()));
}
