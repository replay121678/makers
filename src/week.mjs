// 측정이 끝난 가장 최근 주를 받습니다. 새 답이 없는 물건만 다음에 다시 묻습니다.
import { createHash } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuotaSpent, createClient, readJson, writeJson } from './genrank.mjs';
import { asked, loadReal } from './build.mjs';

export async function readWeek({ client, data, log = console.log }) {
  const weeks = await client.weeks().catch(e => { if (!(e instanceof QuotaSpent)) throw e; log(e.message); });
  const week = weeks?.[0];
  if (!week) {
    if (weeks) log('측정이 끝난 주가 없습니다');
    return { week:null, changed:false, ready:false };
  }
  const path = join(data, 'raw', week, 'selection.json');
  const slugs = asked;
  const before = await readJson(path);
  // 전원이 끊겨도 답이 다 오기 전에는 빌드할 수 없습니다.
  await writeJson(path, slugs);
  const {saved, left, failed} = await client.results(week, slugs);
  // 전부 시도한 뒤 하나만 실패한 경우에만, 앞서 측정한 답을 허용합니다.
  const fallback = failed?.length === 1 ? failed[0] : undefined;
  if (fallback) await writeJson(path, {slugs, fallback});
  const real = await loadReal(data);
  const ready = !real.pending && real.weeks[0]?.week === week;
  if (left) log(`${week} 주: 남은 질문 ${left}개는 다음에 받습니다`);
  if (ready && fallback) log(`${fallback} 질문은 이전 측정일로 표시합니다`);
  log(`${week} 주: 새로 받은 대답 ${saved}개, ${ready ? '발행 가능' : '미완성'}`);
  return {week, saved, left, ready, changed:saved > 0 || (ready && before?.fallback !== fallback)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = join(dirname(fileURLToPath(import.meta.url)), '../data');
  const { changed, ready } = await readWeek({ client: createClient({ dir: data, log: console.log }), data });
  if (process.env.GITHUB_OUTPUT) {
    // 받은 직후에 시험이나 게시가 끊겨도 같은 자료를 다시 식별합니다.
    const version = ready ? createHash('sha256').update(JSON.stringify(await loadReal(data))).digest('hex') : '';
    await appendFile(process.env.GITHUB_OUTPUT, `changed=${!!ready && changed}\nversion=${version}\n`);
  }
}
