// 새로 잰 주가 있으면 받아서 화면을 만들고 gh-pages 가지에 올립니다. 날마다 한 번 돌립니다.
// node tools/deploy.mjs [--force]  새로 받은 것이 없어도 다시 만들어 올립니다. 이름을 뺀 뒤에 씁니다
//                       [--allow-lost]  앞서 공개한 주소가 사라져도 올립니다. 까닭을 확인했을 때만 씁니다
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hiddenSet } from '../src/films.mjs';
import { readJson, writeJson } from '../src/genrank.mjs';
import { keepShown, lostPages } from '../src/kept.mjs';
import { measureSite } from '../src/size.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), store = join(root, 'data', 'pages.git');
const run = (cmd, args, env = {}) => { const r = spawnSync(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 64 << 20, windowsHide: true, env: { ...process.env, ...env } }); if (r.status !== 0) throw new Error(`${cmd} ${args[0]}: 끝난 값 ${r.status}`); return r.stdout.trim(); };
for (const name of ['SITE_URL', 'CONTACT']) if (!process.env[name]) throw new Error(`${name}이 없습니다`);

const receipt = join(root, 'data', 'deployed.json');
async function collect() {
  if (!process.env.GENRANK_API_KEY) return;
  const temp = await mkdtemp(join(tmpdir(), 'makers-')), note = join(temp, 'out');
  try {
    await writeFile(note, '');
    console.log(run(process.execPath, ['src/week.mjs'], { GITHUB_OUTPUT: note }));
    return /^version=(.+)$/m.exec(await readFile(note, 'utf8'))?.[1];
  } finally { await rm(temp, {recursive:true, force:true}); }
}
const version = await collect();
if (!process.argv.includes('--force') && (!version || version === (await readJson(receipt))?.version)) {
  console.log('발행할 새 자료가 없어 그대로 둡니다');
  process.exit(0);
}

console.log(run(process.execPath, ['--test','--test-timeout=300000','test/*.test.mjs']).split('\n').filter(l => /^# (tests|fail)|^ℹ (tests|fail)/.test(l)).join(' '));
const manifest = join(root, 'data', 'dist.json');
await rm(manifest, {force:true});
console.log(run(process.execPath, ['src/build.mjs', '--real']));
const expected = await readJson(manifest);
if (!expected?.['index.html'] || !Object.keys(expected).some(p => /^q\/.+\/index\.html$/.test(p))) throw Error('발행할 화면이 없습니다');
expected['.nojekyll'] = 0;
await appendFile(join(dist, '.nojekyll'), '');
// 빌드 뒤에 더해진 파일까지 포함해 Git에 넘기기 직전에 다시 확인합니다.
const size = await measureSite(dist);
if (size.files !== Object.keys(expected).length || size.bytes !== Object.values(expected).reduce((a,b)=>a+b,0))
  throw Error('빌드 목록과 발행 폴더가 다릅니다');
// 올린 화면은 늘 커밋 하나입니다. 그림이 많아 옛 판을 쌓지 않습니다.
const git = (...args) => run('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', `--git-dir=${store}`, `--work-tree=${dist}`, ...args]);
if (!existsSync(store)) run('git', ['init', '-q', '--bare', store]);
git('add', '-f', '-A', '.');
const tree = git('write-tree'), pages = at => git('ls-tree', '-r', '-z', '--name-only', at).split('\0');
// 제외 규칙, 파일 이름 충돌, 쓰기 중단 등으로 Git에 빠지거나 잘린 파일이 없는지 봅니다.
const staged = new Set();
for (const entry of git('ls-tree','-r','-l','-z',tree).split('\0').filter(Boolean)) {
  const [info, path] = entry.split('\t');
  const [mode, type, , bytes] = info.split(/\s+/);
  if (type !== 'blob' || !/^100/.test(mode) || expected[path] !== Number(bytes)) throw Error('발행 파일이 다릅니다 '+path);
  staged.add(path);
}
if (staged.size !== size.files) throw Error('Git에 발행 파일이 빠졌습니다');
// 한 번 공개한 주소가 사라지면 올리지 않습니다. 공개된 화면은 앞 판 그대로 남습니다.
const helper = run('git', ['config', '--default', '', '--get', 'credential.helper']);
const auth = helper ? ['-c', 'credential.helper=', '-c', `credential.helper=${helper}`] : [];
const origin = run('git', ['remote', 'get-url', 'origin']), branch = 'refs/heads/gh-pages';
const published = git(...auth, 'ls-remote', '--refs', origin, branch).split(/\s/)[0];
// 로컬에 비교할 판이 없으면 ls-tree가 실패해 덮어쓰기를 막습니다.
const lost = published ? lostPages(pages(published), staged, hiddenSet(await readJson(join(root, 'data/hidden.json'), []))) : [];
if (lost.length && !process.argv.includes('--allow-lost')) throw new Error(`앞서 공개한 화면 ${lost.length}개가 새 판에 없어 올리지 않았습니다: ${lost.slice(0, 5).join(', ')}`);
const who = ['-c', `user.name=${run('git', ['config', 'user.name'])}`, '-c', `user.email=${run('git', ['config', 'user.email'])}`];
const commit = git(...who, 'commit-tree', tree, '-m', `화면 ${new Date().toISOString().slice(0, 10)}`);
git(...auth, 'push', '-q', `--force-with-lease=${branch}:${published}`, origin, `${commit}:${branch}`);
git('update-ref', 'refs/heads/gh-pages', commit);
await keepShown(join(root, 'data'));
if (version) await writeJson(receipt, {version});
console.log(`올렸습니다: ${process.env.SITE_URL}`);
