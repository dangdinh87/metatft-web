import { tx } from '../../lib/i18n/tx';
import { Section, SegmentedRow, ToggleRow } from './SettingsControls';
import type { AcademySettings, Quality } from './academy-storage';

export function SettingsDisplay({ value, onChange }: { value: AcademySettings; onChange: (next: AcademySettings) => void }) {
  const set = (patch: Partial<AcademySettings>) => onChange({ ...value, ...patch });
  return <Section title={tx('Display', 'Hiển thị')}>
    <div className="ras-rows">
      <ToggleRow hook="effects" title={tx('Effects', 'Hiệu ứng')}
        help={tx('Motion on buy, merge and roll.', 'Chuyển động khi mua, ghép sao và roll.')}
        checked={value.effects} onChange={effects => set({ effects })} />
      <SegmentedRow<Quality> hook="quality" title={tx('Quality', 'Chất lượng')}
        help={tx('Low turns off backdrop and motion, for slow machines.', 'Thấp: tắt hình nền và chuyển động, cho máy yếu.')}
        value={value.quality} onChange={quality => set({ quality })}
        options={[
          { value: 'low', label: tx('Low', 'Thấp') },
          { value: 'medium', label: tx('Medium', 'Vừa') },
          { value: 'high', label: tx('High', 'Cao') },
        ]} />
      <ToggleRow hook="odds" title={tx('Shop odds', 'Tỉ lệ shop')}
        help={tx('Chance of each cost at your level.', 'Hiện tỉ lệ ra tướng theo cấp.')}
        checked={value.showOdds} onChange={showOdds => set({ showOdds })} />
      <ToggleRow hook="sell-value" title={tx('Sell value', 'Giá bán')}
        help={tx('Gold you will get when you sell.', 'Hiện số vàng sẽ nhận khi bán.')}
        checked={value.showSellValue} onChange={showSellValue => set({ showSellValue })} />
      <ToggleRow hook="highlight" title={tx('Highlight targets', 'Tô vàng mục tiêu')}
        help={tx('Gold name on target champions in the shop.', 'Tên tướng mục tiêu trong shop chuyển sang màu vàng.')}
        checked={value.highlightTargets} onChange={highlightTargets => set({ highlightTargets })} />
    </div>
  </Section>;
}
