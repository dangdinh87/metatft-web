import { useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { Section } from './SettingsControls';
import { canAssignKey, DEFAULT_SETTINGS, keyLabel, type AcademySettings, type Shortcut } from './academy-storage';

export function SettingsKeys({ value, onChange }: { value: AcademySettings; onChange: (next: AcademySettings) => void }) {
  const [pending, setPending] = useState<Shortcut | null>(null);
  const [error, setError] = useState('');
  const labels: Record<Shortcut, string> = {
    refresh: tx('Roll shop', 'Roll shop'),
    buyXp: tx('Buy XP', 'Mua XP'),
    sell: tx('Sell champion', 'Bán tướng'),
    assign: tx('Deploy or recall', 'Đưa lên sân / về hàng chờ'),
  };
  const atDefaults = (Object.keys(labels) as Shortcut[]).every(action => value.shortcuts[action] === DEFAULT_SETTINGS.shortcuts[action]);

  return <Section title={tx('Shortcuts', 'Phím tắt')} help={tx('Pick an action, then press a letter or number.', 'Chọn thao tác, rồi nhấn phím chữ hoặc số muốn gán.')}>
    <div className="ras-rows">
      {(Object.keys(labels) as Shortcut[]).map(action => {
        const capturing = pending === action;
        return <button type="button" key={action} className="ras-row ras-key-row" aria-pressed={capturing}
          data-capturing={capturing || undefined} data-shortcut-action={action}
          aria-label={`${labels[action]}, ${keyLabel(value.shortcuts[action])}`}
          onClick={() => { setPending(capturing ? null : action); setError(''); }}
          onBlur={() => { if (capturing) { setPending(null); setError(''); } }}
          onKeyDown={event => {
            if (!capturing) return;
            if (event.key === 'Escape') {
              event.stopPropagation();
              event.preventDefault();
              setPending(null);
              setError('');
              return;
            }
            if (event.key === 'Tab' || event.altKey || event.ctrlKey || event.metaKey || !canAssignKey(event.code)) return;
            event.preventDefault();
            event.stopPropagation();
            if (Object.entries(value.shortcuts).some(([other, code]) => other !== action && code === event.code)) {
              setError(tx('That key is already assigned.', 'Phím này đang gán cho thao tác khác.'));
              return;
            }
            onChange({ ...value, shortcuts: { ...value.shortcuts, [action]: event.code } });
            setPending(null);
            setError('');
          }}>
          <span className="ras-row-text"><span>{labels[action]}</span></span>
          <kbd className="ras-keycap">{capturing ? '…' : keyLabel(value.shortcuts[action])}</kbd>
        </button>;
      })}
      <div className="ras-row" data-fixed-key>
        <span className="ras-row-text"><span>{tx('Menu and pause', 'Menu và tạm dừng')}</span></span>
        <kbd className="ras-keycap">Esc</kbd>
      </div>
    </div>
    <p className="ras-status" role={error ? 'alert' : 'status'} data-error={Boolean(error) || undefined}>
      {error || (pending ? tx('Press a letter or number · Esc cancels', 'Nhấn phím chữ hoặc số · Esc để hủy') : '')}
    </p>
    <button type="button" className="ras-button" disabled={atDefaults} data-shortcuts-reset onClick={() => {
      onChange({ ...value, shortcuts: { ...DEFAULT_SETTINGS.shortcuts } });
      setPending(null);
      setError('');
    }}>{tx('Restore defaults', 'Về mặc định')}</button>
  </Section>;
}
