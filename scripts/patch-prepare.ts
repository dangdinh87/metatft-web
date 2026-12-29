/**
 * The part of patch day a script can do, in order. It edits files in this working copy only: it commits, deploys and
 * writes to production nothing.
 *
 *   npm run patch:prepare                   the patch at hand in src/data/tft-schedule.json
 *   npm run patch:prepare -- 19.3           that patch
 *
 * It refuses to start before the game runs the patch: games carry no patch number, the site files them under its own
 * label, so a label that ships early files the old patch's games as the new one's. Safe to run again: every step
 * leaves alone what is already done.
 *
 * It stops where somebody has to read Riot's notes or look at the result: balance numbers, icons, the cheat sheet and
 * its pictures, articles, and everything that needs a few days of games (docs/patch-day.md).
 */
import { execFileSync } from 'node:child_process';
import { NOTES_URL, bumpLabels, comparePatch, defaultPatch, freshFor, localDay, readOutside, readRepo, startCorrections } from './patch-lib';

const root = process.cwd();
const stop = (message: string, code = 1): never => {
  console.error(`\nDừng: ${message}`);
  process.exit(code);
};
const run = (script: string, ...args: string[]) => {
  console.log(`$ node ${[script, ...args].join(' ')}`);
  try {
    execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: 'inherit' });
  } catch {
    stop(`${script} báo lỗi ở trên. Sửa rồi chạy lại lệnh này, phần đã xong sẽ được bỏ qua.`);
  }
};

const args = process.argv.slice(2);
const repo = readRepo(root);
const today = localDay();
const target = (args[0] ? repo.schedule.find((p) => p.patch === args[0]) : defaultPatch(repo.schedule, today))
  ?? stop(`bản ${args[0] ?? 'kế tiếp'} chưa có trong src/data/tft-schedule.json`, 2);
const { patch } = target;
const current = repo.labels['src/data/set-registry.ts']!;
if (Number(patch.split('.')[0]) !== repo.setNumber) stop(`bản ${patch} thuộc mùa khác, làm theo docs/set-cutover-runbook.md`, 2);
if (comparePatch(patch, current) < 0) stop(`web đã ở bản ${current}, không lùi về ${patch}`, 2);

const outside = await readOutside(patch);
if (!outside.livePatch) stop('không đọc được số phiên bản game đang chạy. Có mạng thì chạy lại.');
if (comparePatch(outside.livePatch!, patch) < 0) stop(`game vẫn đang chạy ${outside.livePatch}. Đợi game lên ${patch} rồi chạy lại. Chưa sửa tệp nào.`);

console.log(`1. Số phiên bản ${patch}`);
const bumped = bumpLabels(root, repo.setNumber, patch);
console.log(bumped.length ? `   đã đổi: ${bumped.join(', ')}` : '   đã đúng từ trước');

console.log('2. Tệp ghi số cân bằng');
const made = startCorrections(root, repo.setNumber, patch, today);
console.log(made ? `   đã tạo tệp trống ${made}` : '   đã có từ trước');

console.log('3. Trang bị gợi ý theo vai trò');
run('scripts/sync-riot-role-items.mjs', '--apply');

console.log('4. Tên và mô tả Lõi');
if (!outside.riotData) stop('không đọc được dữ liệu của Riot. Có mạng thì chạy lại.');
if (!freshFor(target, outside.riotData!)) {
  stop(`dữ liệu mới nhất của Riot (${outside.riotData!.version}) vẫn là của bản trước. Vài giờ nữa chạy lại, phần đã xong sẽ được bỏ qua.`);
}
run('scripts/fix-set19-from-riot.mjs', '--refresh');

console.log(`
Phần máy làm được đã xong. Từ đây cần người đọc ghi chú của Riot:
  ${NOTES_URL(patch, 'vi-vn')}
Xem còn gì: npm run patch:check -- ${patch}`);
