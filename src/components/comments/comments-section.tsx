/**
 * Reader comments under the tier list. Each comment carries the patch it was written on (the list opens
 * on the current patch, "Tất cả" shows older talk), an optional verified Riot ID with its rank, and the
 * owner's replies are marked "MetaTFT". Loads only when scrolled near (one D1 read per real reader).
 *
 * UI rules: flat fills, no borders/dividers, text >= 12px, no comment count (see hide-sample-size).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { tftData } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { TIER_LABEL_EN, TIER_LABEL_VI } from '../../lib/players/rank-score';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { TftSegmented } from '../primitives/TftSegmented';
import {
  fetchComments,
  hideCommentApi,
  ownerToken,
  postComment,
  savedName,
  savedProof,
  saveName,
  saveProof,
  type ApiError,
  type PublicComment,
  type StoredRiotProof,
} from './comments-api';
import { RiotIdVerify } from './riot-id-verify';

const INPUT =
  'rounded-[8px] bg-[#111318] px-3 text-[13px] text-[#F3F4F6] placeholder:text-[#6B7280] outline-none focus-visible:ring-1 focus-visible:ring-[#D4A853]/70';
const LINK_BTN = 'text-[12px] font-semibold text-[#8B919C] hover:text-white transition-colors';

function regaliaFor(tier: string): string | undefined {
  const key = Object.keys(tftData.regalia ?? {}).find((k) => k.toUpperCase() === tier.toUpperCase());
  return key ? tftData.regalia?.[key] : undefined;
}

function whenText(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60_000));
  if (min < 1) return tx('just now', 'vừa xong');
  if (min < 60) return tx('{min} min ago', '{min} phút trước', { min });
  const hours = Math.round(min / 60);
  if (hours < 24) return tx('{hours} h ago', '{hours} giờ trước', { hours });
  const days = Math.round(hours / 24);
  if (days < 7) return tx('{days} d ago', '{days} ngày trước', { days });
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function postError(e: ApiError): string {
  switch (e.error) {
    case 'body_too_short':
      return tx('Write a little more.', 'Viết thêm chút nữa nhé.');
    case 'name_too_short':
      return tx('Add a name (2+ characters).', 'Thêm tên hiển thị (từ 2 ký tự).');
    case 'name_reserved':
      return tx('Please pick another name.', 'Tên này đã được dùng cho trang, chọn tên khác nhé.');
    case 'too_many_links':
      return tx('At most one link per comment.', 'Mỗi bình luận chỉ được một đường link.');
    case 'duplicate':
      return tx('You already posted this.', 'Bạn đã gửi nội dung này rồi.');
    case 'rate_limited':
      return tx('You are commenting fast, try again a bit later.', 'Bạn bình luận hơi nhanh, chờ chút rồi gửi tiếp.');
    default:
      return tx('Could not send, try again.', 'Chưa gửi được, thử lại nhé.');
  }
}

const RankTag: React.FC<{ c: PublicComment }> = ({ c }) => {
  const { lang } = useLanguage();
  if (!c.riotId) return null;
  const icon = c.rank ? regaliaFor(c.rank.tier) : undefined;
  const label = c.rank ? `${(lang === 'vi' ? TIER_LABEL_VI : TIER_LABEL_EN)[c.rank.tier] ?? c.rank.tier}${c.rank.division ? ` ${c.rank.division}` : ''}` : null;
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[#9CA3AF] min-w-0">
      <span className="truncate">{c.riotId}</span>
      {c.region && <span className="font-mono-num text-[#6B7280]">{c.region}</span>}
      {label && (
        <span className="inline-flex items-center gap-1 text-[#E5E7EB]">
          {icon && <img src={icon} alt="" width={16} height={16} className="w-4 h-4 object-contain" />}
          {label}
          <span className="font-mono-num text-[#9CA3AF]">{c.rank!.lp} LP</span>
        </span>
      )}
    </span>
  );
};

interface FormProps {
  parentId?: number | null;
  autoFocus?: boolean;
  onPosted: (c: PublicComment) => void;
  onCancel?: () => void;
}

const CommentForm: React.FC<FormProps> = ({ parentId = null, autoFocus, onPosted, onCancel }) => {
  const owner = useMemo(() => Boolean(ownerToken()), []);
  const [name, setName] = useState(savedName);
  const [body, setBody] = useState('');
  const [website, setWebsite] = useState('');
  const [proof, setProof] = useState<StoredRiotProof | null>(savedProof);
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(Date.now());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const r = await postComment({
        thread: 'tier-list',
        parentId,
        name,
        body,
        riotProof: proof?.proof,
        website,
        elapsedMs: Date.now() - shownAt.current,
      });
      saveName(name);
      setBody('');
      if (r.comment) onPosted(r.comment);
    } catch (err) {
      setError(postError(err as ApiError));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        autoFocus={autoFocus}
        rows={parentId ? 2 : 3}
        maxLength={1000}
        placeholder={parentId ? tx('Your reply…', 'Trả lời…') : tx('Ideas, a comp we missed, something off?', 'Góp ý, đội hình còn thiếu, chỗ nào chưa đúng?')}
        aria-label={tx('Comment', 'Bình luận')}
        className={`${INPUT} block w-full py-2 leading-relaxed resize-none min-h-[64px]`}
      />
      {/* Honeypot: hidden from people, bots fill it */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] w-px h-px opacity-0"
      />
      <div className="flex flex-wrap items-center gap-2">
        {owner ? (
          <span className="text-[12px] font-semibold text-[#E9C86F]">{tx('Posting as MetaTFT', 'Đăng với tên MetaTFT')}</span>
        ) : (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tx('Display name', 'Tên hiển thị')}
            aria-label={tx('Display name', 'Tên hiển thị')}
            maxLength={32}
            className={`${INPUT} h-9 w-[170px]`}
          />
        )}
        {!owner &&
          (proof ? (
            <span className="inline-flex items-center gap-2 text-[12px] text-[#9CA3AF]">
              <span className="text-[#86EFAC]">{tx('Verified', 'Đã xác minh')}</span>
              <span className="text-[#E5E7EB]">{proof.riotId}</span>
              <button
                type="button"
                className={LINK_BTN}
                onClick={() => {
                  saveProof(null);
                  setProof(null);
                }}
              >
                {tx('Remove', 'Bỏ')}
              </button>
            </span>
          ) : (
            !verifying && (
              <button type="button" className={LINK_BTN} onClick={() => setVerifying(true)}>
                {tx('Add Riot ID + rank', 'Gắn Riot ID + rank')}
              </button>
            )
          ))}
        <div className="ml-auto flex items-center gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="h-9 px-2 text-[13px] text-[#8B919C] hover:text-white">
              {tx('Cancel', 'Huỷ')}
            </button>
          )}
          <button type="submit" disabled={sending || body.trim().length < 2} className="btn-primary h-9 px-4 text-[13px] disabled:opacity-50">
            {sending ? tx('Sending…', 'Đang gửi…') : parentId ? tx('Reply', 'Trả lời') : tx('Post', 'Gửi bình luận')}
          </button>
        </div>
      </div>
      {verifying && !proof && (
        <RiotIdVerify
          onVerified={(p) => {
            setProof(p);
            setVerifying(false);
          }}
          onCancel={() => setVerifying(false)}
        />
      )}
      {error && <p className="text-[12px] text-[#FCA5A5]">{error}</p>}
    </form>
  );
};

const CommentItem: React.FC<{
  c: PublicComment;
  now: number;
  reply?: boolean;
  onReply?: () => void;
  onHide?: () => void;
}> = ({ c, now, reply = false, onReply, onHide }) => (
  <article id={`comment-${c.id}`} className={`scroll-mt-24 ${reply ? 'pl-4 sm:pl-10' : ''}`}>
    <div className={`rounded-[8px] px-3.5 py-3 ${c.owner ? 'bg-[#E9C86F]/[0.07]' : reply ? 'bg-[#15181F]' : 'bg-[#181B22]'}`}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="text-[13px] font-semibold text-[#F3F4F6]">{c.name}</span>
        {c.owner && (
          <span className="inline-flex items-center h-[18px] px-1.5 rounded-[4px] bg-[#E9C86F] text-[12px] font-bold leading-none text-[#191409]">
            {tx('Site owner', 'Chủ trang')}
          </span>
        )}
        <RankTag c={c} />
        <span className="ml-auto text-[12px] text-[#6B7280] whitespace-nowrap">
          <span className="font-mono-num">{c.patch}</span> · {whenText(c.createdAt, now)}
        </span>
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#D1D5DB] whitespace-pre-line break-words">{c.body}</p>
      {(onReply || onHide) && (
        <div className="mt-2 flex items-center gap-4">
          {onReply && (
            <button type="button" onClick={onReply} className={LINK_BTN}>
              {tx('Reply', 'Trả lời')}
            </button>
          )}
          {onHide && (
            <button type="button" onClick={onHide} className={`${LINK_BTN} hover:text-[#FCA5A5]`}>
              {tx('Hide', 'Ẩn')}
            </button>
          )}
        </div>
      )}
    </div>
  </article>
);

export const CommentsSection: React.FC = () => {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [data, setData] = useState<{ patch: string; comments: PublicComment[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [scope, setScope] = useState<'patch' | 'all'>('patch');
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const isOwner = useMemo(() => Boolean(ownerToken()), []);
  const [now] = useState(() => Date.now());

  // Load when the section is about to scroll into view (or straight away for a #comment-N link)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#comment')) {
      setNear(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let alive = true;
    fetchComments('tier-list')
      .then((d) => {
        if (!alive) return;
        setData(d);
        // Nothing on this patch yet: open on everything rather than an empty list
        if (!d.comments.some((c) => c.parentId === null && c.patch === d.patch)) setScope('all');
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [near]);

  // Scroll to a linked comment once the list is in
  useEffect(() => {
    if (!data || typeof window === 'undefined' || !window.location.hash.startsWith('#comment-')) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [data]);

  const patch = data?.patch ?? '';
  const roots = useMemo(
    () => (data?.comments ?? []).filter((c) => c.parentId === null && (scope === 'all' || c.patch === patch)),
    [data, scope, patch]
  );
  const repliesOf = useMemo(() => {
    const m = new Map<number, PublicComment[]>();
    for (const c of data?.comments ?? []) if (c.parentId !== null) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]);
    return m;
  }, [data]);

  const add = (c: PublicComment) => {
    setData((d) => (d ? { ...d, comments: c.parentId === null ? [c, ...d.comments] : [...d.comments, c] } : d));
    setReplyTo(null);
    if (c.parentId === null) setScope('patch');
  };
  const hide = async (id: number) => {
    try {
      await hideCommentApi(id);
      setData((d) => (d ? { ...d, comments: d.comments.filter((c) => c.id !== id && c.parentId !== id) } : d));
    } catch {
      // stays listed; the owner can retry
    }
  };

  return (
    <section ref={ref} aria-labelledby="comments-title" className="pt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="comments-title" className="font-tft-display text-[22px] leading-tight text-[#F3F4F6]">
            {tx('Comments', 'Bình luận')}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#8B919C]">
            {tx('Tell us what the tier list gets wrong. We read every one.', 'Góp ý cho tier list, MetaTFT đọc hết từng bình luận.')}
          </p>
        </div>
        {patch && (
          <TftSegmented<'patch' | 'all'>
            ariaLabel={tx('Show', 'Hiện')}
            value={scope}
            onChange={setScope}
            size="sm"
            options={[
              { value: 'patch', label: tx('Patch {p}', 'Bản {p}', { p: patch }) },
              { value: 'all', label: tx('All', 'Tất cả') },
            ]}
          />
        )}
      </div>

      <div className="mt-3 rounded-[10px] bg-[#181B22] p-3.5">
        <CommentForm onPosted={add} />
      </div>

      <div className="mt-3 space-y-2">
        {!data && !failed && near && (
          <>
            {[0, 1].map((i) => (
              <div key={i} className="h-[76px] rounded-[8px] bg-[#181B22] animate-pulse" />
            ))}
          </>
        )}
        {failed && <p className="text-[12px] text-[#8B919C]">{tx('Comments could not load.', 'Chưa tải được bình luận.')}</p>}
        {data && roots.length === 0 && (
          <p className="py-2 text-[13px] text-[#8B919C]">
            {tx('No comments on this patch yet. Be the first.', 'Chưa có bình luận ở bản này. Mở màn đi bạn.')}
          </p>
        )}
        {roots.map((c) => (
          <div key={c.id} className="space-y-1.5">
            <CommentItem c={c} now={now} onReply={() => setReplyTo(replyTo === c.id ? null : c.id)} onHide={isOwner ? () => hide(c.id) : undefined} />
            {(repliesOf.get(c.id) ?? []).map((r) => (
              <CommentItem key={r.id} c={r} now={now} reply onHide={isOwner ? () => hide(r.id) : undefined} />
            ))}
            {replyTo === c.id && (
              <div className="pl-4 sm:pl-10">
                <div className="rounded-[8px] bg-[#15181F] p-3">
                  <CommentForm parentId={c.id} autoFocus onPosted={add} onCancel={() => setReplyTo(null)} />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

export default CommentsSection;
