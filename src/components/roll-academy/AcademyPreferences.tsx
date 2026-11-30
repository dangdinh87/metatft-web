import { useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { SettingsIcon } from '../common/ui-icons';
import { Keycap } from '../primitives/TftSearchInput';
import { canAssignKey, DEFAULT_SETTINGS, keyLabel, type AcademySettings, type Shortcut } from './academy-storage';

export function AcademyPreferences({ value, onChange, expanded }: {
  value: AcademySettings;
  onChange: (settings: AcademySettings) => void;
  expanded?: boolean;
}) {
  const [pending, setPending] = useState<Shortcut | null>(null);
  const [error, setError] = useState('');
  const labels: Record<Shortcut, string> = {
    refresh: tx('Refresh shop', 'Roll cửa hàng'),
    sell: tx('Sell champion', 'Bán tướng'),
    buyXp: tx('Buy XP', 'Mua XP'),
    assign: tx('Deploy or recall', 'Đưa lên sân hoặc thu về'),
  };

  return (
    <details className="ra-preferences" open={expanded}>
      <summary>
        <SettingsIcon className="size-4" />
        {tx('Display, controls and sound', 'Hiển thị, phím tắt và âm thanh')}
      </summary>
      <div className="ra-preferences-body" data-academy-controls>
        <div className="ra-hotkeys">
          {(Object.keys(labels) as Shortcut[]).map((action) => (
            <button
              type="button"
              key={action}
              aria-pressed={pending === action}
              className="ra-button"
              onClick={() => {
                setPending(pending === action ? null : action);
                setError('');
              }}
              onKeyDown={(event) => {
                if (pending !== action) return;
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setPending(null);
                  setError('');
                  return;
                }
                if (event.altKey || event.ctrlKey || event.metaKey || !canAssignKey(event.code)) return;
                event.preventDefault();
                event.stopPropagation();
                if (Object.entries(value.shortcuts).some(([other, code]) => other !== action && code === event.code)) {
                  setError(tx('That key is already assigned.', 'Phím này đã được dùng.'));
                  return;
                }
                onChange({ ...value, shortcuts: { ...value.shortcuts, [action]: event.code } });
                setPending(null);
                setError('');
              }}
            >
              <span>{labels[action]}</span>
              <Keycap>{pending === action ? '…' : keyLabel(value.shortcuts[action])}</Keycap>
            </button>
          ))}
        </div>
        {pending && <p className="ra-setting-help" role="status">{tx('Press a letter or number key. Esc cancels.', 'Bấm một phím chữ hoặc số. Esc để hủy.')}</p>}
        {error && <p className="ra-error" role="alert">{error}</p>}
        <div className="ra-preferences-footer">
          <label className="ra-checkbox">
            <input type="checkbox" checked={value.sound} onChange={(event) => onChange({ ...value, sound: event.currentTarget.checked })} />
            {tx('Enable sound', 'Bật âm thanh')}
          </label>
          <button type="button" className="ra-button" onClick={() => {
            onChange({ ...value, shortcuts: DEFAULT_SETTINGS.shortcuts });
            setPending(null);
            setError('');
          }}>{tx('Reset keys', 'Đặt lại phím')}</button>
        </div>
        <div className="ra2-options">
          <label>{tx('Arena', 'Sân đấu')}
            <select value={value.arena} onChange={(event) => onChange({ ...value, arena: event.currentTarget.value as AcademySettings['arena'] })}>
              <option value="dusk">{tx('Night observatory', 'Đài quan sát đêm')}</option>
              <option value="ember">{tx('Ember court', 'Sân hổ phách')}</option>
              <option value="glacier">{tx('Glacier court', 'Sân băng lam')}</option>
            </select>
          </label>
          <label>{tx('Quality', 'Chất lượng')}
            <select value={value.quality} onChange={(event) => onChange({ ...value, quality: event.currentTarget.value as AcademySettings['quality'] })}>
              <option value="low">{tx('Low', 'Thấp')}</option>
              <option value="medium">{tx('Medium', 'Vừa')}</option>
              <option value="high">{tx('High', 'Cao')}</option>
            </select>
          </label>
          <label>{tx('Master volume', 'Âm lượng tổng')}
            <input type="range" min="0" max="1" step="0.05" value={value.masterVolume} onChange={(event) => onChange({ ...value, masterVolume: event.currentTarget.valueAsNumber })} />
          </label>
          <label>{tx('Effect volume', 'Âm lượng hiệu ứng')}
            <input type="range" min="0" max="1" step="0.05" value={value.sfxVolume} onChange={(event) => onChange({ ...value, sfxVolume: event.currentTarget.valueAsNumber })} />
          </label>
          <label className="ra-checkbox">
            <input type="checkbox" checked={value.effects} onChange={(event) => onChange({ ...value, effects: event.currentTarget.checked })} />
            {tx('Visual effects', 'Hiệu ứng hình ảnh')}
          </label>
        </div>
      </div>
    </details>
  );
}
