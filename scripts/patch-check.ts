/**
 * What is left to do on the site for a patch. Reads only: nothing is written here or anywhere else.
 *
 *   npm run patch:check                     the patch at hand in src/data/tft-schedule.json
 *   npm run patch:check -- 19.3             that patch
 *   npm run -s patch:check -- 19.3 --json   the same as JSON (the admin page reads it)
 *   … --offline                             without the steps that need Riot's files or the live site
 *
 * Exit code: 0 everything done, 1 something is missing or could not be told, 2 wrong use. Steps: docs/patch-day.md.
 */
import { NOTHING_OUTSIDE, defaultPatch, localDay, patchSteps, readOutside, readRepo, type PatchStep } from './patch-lib';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const offline = args.includes('--offline');
const asked = args.find((a) => !a.startsWith('--'));
const stray = args.find((a) => a.startsWith('--') && a !== '--json' && a !== '--offline');

const repo = readRepo(process.cwd());
const today = localDay();
const target = asked ? repo.schedule.find((p) => p.patch === asked) : defaultPatch(repo.schedule, today);
if (stray || !target) {
  console.error(stray ? `Không có tuỳ chọn ${stray}` : `Bản ${asked ?? 'kế tiếp'} chưa có trong src/data/tft-schedule.json: thêm số bản và ngày ra vào đó trước`);
  process.exit(2);
}

const steps = patchSteps(target, repo, offline ? NOTHING_OUTSIDE : await readOutside(target.patch), today);
const count = (status: PatchStep['status']) => steps.filter((s) => s.status === status).length;
const counts = { done: count('done'), todo: count('todo'), unknown: count('unknown') };
const ok = counts.done === steps.length;

if (asJson) {
  console.log(JSON.stringify({ patch: target.patch, date: target.date, sure: target.sure, noteVi: target.noteVi, checkedAt: new Date().toISOString(), offline, ok, counts, steps }, null, 2));
} else {
  const MARK = { done: '✓ xong     ', todo: '✗ chưa xong', unknown: '? không rõ ' };
  const GROUP = { gate: 'Đợi Riot', day: 'Trong ngày cập nhật', week: 'Sau khoảng 4 ngày, khi đã có trận mới' };
  const day = (iso: string) => iso.split('-').reverse().join('/');
  console.log(`Bản ${target.patch}, ra ngày ${day(target.date)}${target.sure ? '' : ' (dự kiến)'}`);
  let group = '';
  for (const s of steps) {
    if (s.group !== group) console.log(`\n${GROUP[s.group]}`);
    group = s.group;
    console.log(`  ${MARK[s.status]}  ${s.title}  [${s.id}]\n               ${s.detail}`);
    if (s.next) console.log(`               → ${s.next.replace(/\n/g, '\n                 ')}`);
    if (s.next && s.command) console.log(`               $ ${s.command}`);
    if (s.next && (s.file ?? s.url)) console.log(`               ở ${s.file ?? s.url}`);
  }
  console.log(`\n${counts.done}/${steps.length} xong, ${counts.todo} chưa xong, ${counts.unknown} không rõ`);
}
process.exit(ok ? 0 : 1);
