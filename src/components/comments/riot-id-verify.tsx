/**
 * "Gắn Riot ID" under the comment form: proves the reader owns the Riot ID (switch the profile icon to
 * the one shown, then confirm), so their comments carry a real rank. Optional; comments work without it.
 */
import React, { useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { RegionCode } from '../../types/tft';
import { TftSelect } from '../primitives/TftSelect';
import { finishRiotCheck, saveProof, startRiotCheck, type ApiError, type StoredRiotProof } from './comments-api';

const REGIONS: readonly RegionCode[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];
const INPUT =
  'h-9 rounded-[8px] bg-[#111318] px-3 text-[13px] text-[#F3F4F6] placeholder:text-[#6B7280] outline-none focus-visible:ring-1 focus-visible:ring-[#D4A853]/70';
const QUIET_BTN = 'h-9 px-3 rounded-[8px] text-[13px] font-semibold text-[#C9CDD4] bg-white/[0.06] hover:bg-white/[0.1] transition-colors';

function errorText(e: ApiError): string {
  switch (e.error) {
    case 'bad_riot_id':
      return tx('Type it as Name#TAG.', 'Nhập dạng Tên#TAG.');
    case 'riot_id_not_found':
      return tx('No player with this Riot ID on that server.', 'Không thấy Riot ID này ở máy chủ đã chọn.');
    case 'icon_mismatch':
      return tx('Riot still shows your old icon. Change it, wait a few seconds, then try again.', 'Riot vẫn thấy biểu tượng cũ. Đổi xong chờ vài giây rồi bấm lại.');
    case 'challenge_expired':
      return tx('This check expired, start again.', 'Lượt xác minh đã hết hạn, làm lại nhé.');
    case 'riot_busy':
      return tx('Riot is busy, try again in a minute.', 'Riot đang bận, thử lại sau một phút.');
    default:
      return tx('Riot cannot be reached right now, try later.', 'Chưa kết nối được Riot, thử lại sau.');
  }
}

export const RiotIdVerify: React.FC<{ onVerified: (p: StoredRiotProof) => void; onCancel: () => void }> = ({ onVerified, onCancel }) => {
  const [riotId, setRiotId] = useState('');
  const [region, setRegion] = useState<RegionCode>('VN2');
  const [challenge, setChallenge] = useState<{ token: string; icon: number; riotId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await startRiotCheck(riotId, region);
      setChallenge({ token: r.challenge, icon: r.icon, riotId: r.riotId });
    } catch (e) {
      setError(errorText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!challenge) return;
    setBusy(true);
    setError(null);
    try {
      const r = await finishRiotCheck(challenge.token);
      const proof: StoredRiotProof = { proof: r.proof, riotId: r.riotId, region: r.region, exp: r.exp };
      saveProof(proof);
      onVerified(proof);
    } catch (e) {
      setError(errorText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[8px] bg-[#111318]/70 p-3 space-y-2.5">
      {!challenge ? (
        <>
          <p className="text-[12px] text-[#9CA3AF]">
            {tx('Comment under your Riot name with your real rank. One-time check: switch your profile icon once.', 'Bình luận bằng tên Riot kèm rank thật. Xác minh một lần: đổi biểu tượng hồ sơ là xong.')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={riotId}
              onChange={(e) => setRiotId(e.target.value)}
              placeholder={tx('Name#TAG', 'Tên#TAG')}
              aria-label="Riot ID"
              maxLength={24}
              className={`${INPUT} w-[180px]`}
            />
            <TftSelect<RegionCode>
              ariaLabel={tx('Server', 'Máy chủ')}
              value={region}
              onChange={setRegion}
              size="md"
              options={REGIONS.map((r) => ({ value: r, label: r, textLabel: r }))}
            />
            <button type="button" disabled={busy || !riotId.includes('#')} onClick={start} className={`${QUIET_BTN} disabled:opacity-50`}>
              {busy ? tx('Checking…', 'Đang tìm…') : tx('Continue', 'Tiếp tục')}
            </button>
            <button type="button" onClick={onCancel} className="h-9 px-2 text-[13px] text-[#8B919C] hover:text-white">
              {tx('Cancel', 'Huỷ')}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <img
            src={`/api/img/profile-icon/${challenge.icon}.jpg`}
            alt=""
            width={56}
            height={56}
            className="w-14 h-14 rounded-[10px] bg-[#0B0C10] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-[#F3F4F6]">
              {tx('In the game client, set the profile icon of {id} to this one.', 'Trong client game, đổi biểu tượng hồ sơ của {id} sang hình này.', { id: challenge.riotId })}
            </p>
            <p className="mt-0.5 text-[12px] text-[#8B919C]">{tx('You can switch back right after.', 'Xác minh xong có thể đổi lại ngay.')}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={finish} className="btn-primary h-9 px-3.5 text-[13px] disabled:opacity-60">
              {busy ? tx('Checking…', 'Đang kiểm tra…') : tx('Done', 'Đã đổi xong')}
            </button>
            <button type="button" onClick={onCancel} className="h-9 px-2 text-[13px] text-[#8B919C] hover:text-white">
              {tx('Cancel', 'Huỷ')}
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-[12px] text-[#FCA5A5]">{error}</p>}
    </div>
  );
};
