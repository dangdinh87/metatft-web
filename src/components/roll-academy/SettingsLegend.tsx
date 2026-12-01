import { tx } from '../../lib/i18n/tx';
import { TACTICIANS } from '../../lib/roll-academy/tacticians';
import { CheckIcon } from '../common/ui-icons';
import { Section } from './SettingsControls';

export function SettingsLegend({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const current = TACTICIANS.find(item => item.id === value) ?? TACTICIANS[0];
  return <Section title={tx('Little Legend', 'Linh thú')}
    help={tx('Shown on your lobby row. Bots never share it.', 'Hiện ở hàng của bạn trong lobby. Bot không dùng trùng.')}>
    <div className="ras-legend-now" aria-live="polite">
      <span className="ras-avatar"><img src={current.src} alt="" draggable={false} /></span>
      <span><b>{tx('You', 'Bạn')}</b><small>{current.name}</small></span>
    </div>
    <div className="ras-legend-grid" role="radiogroup" aria-label={tx('Little Legend', 'Linh thú')}>
      {TACTICIANS.map(item => {
        const selected = item.id === current.id;
        return <button type="button" key={item.id} role="radio" aria-checked={selected} className="ras-legend"
          data-legend-option={item.id} onClick={() => onChange(item.id)}>
          <span className="ras-avatar">
            <img src={item.src} alt="" loading="lazy" decoding="async" draggable={false} />
            <span className="ras-pick" aria-hidden="true"><CheckIcon className="size-4" /></span>
          </span>
          <span className="ras-card-name"><span>{item.name}</span></span>
        </button>;
      })}
    </div>
  </Section>;
}
