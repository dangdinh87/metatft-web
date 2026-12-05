import { tx } from '../../lib/i18n/tx';
import { ARENAS, DEFAULT_ARENA_ART, DEFAULT_ARENA_ID } from '../../lib/roll-academy/arenas';
import { CheckIcon } from '../common/ui-icons';
import { Section } from './SettingsControls';

export function SettingsArena({ value, onChange }: { value: string; onChange: (arena: string) => void }) {
  const options = [
    { id: DEFAULT_ARENA_ID, name: tx('Basalt Foundry', 'Xưởng đúc đá'), src: DEFAULT_ARENA_ART },
    ...ARENAS,
  ];
  return <Section title={tx('Arena', 'Sân đấu')} help={tx('Backdrop behind the round.', 'Hình nền phía sau khi luyện.')}>
    <div className="ras-grid" role="radiogroup" aria-label={tx('Arena', 'Sân đấu')}>
      {options.map(option => {
        const selected = option.id === value;
        return <button type="button" key={option.id} role="radio" aria-checked={selected} className="ras-card"
          data-arena-option={option.id} onClick={() => onChange(option.id)}>
          <span className="ras-thumb">
            <img src={option.src} alt="" loading="lazy" decoding="async" draggable={false} />
            <span className="ras-pick" aria-hidden="true"><CheckIcon className="size-5" /></span>
          </span>
          <span className="ras-card-name"><span>{option.name}</span></span>
        </button>;
      })}
    </div>
  </Section>;
}
