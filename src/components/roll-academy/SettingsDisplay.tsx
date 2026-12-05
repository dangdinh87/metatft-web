import { tx } from '../../lib/i18n/tx';
import { Section, SegmentedRow, ToggleRow } from './SettingsControls';
import type { AcademySettings, Quality } from './academy-storage';

export function SettingsDisplay({ value, onChange }: { value: AcademySettings; onChange: (next: AcademySettings) => void }) {
  const set = (patch: Partial<AcademySettings>) => onChange({ ...value, ...patch });
  return <Section title={tx('Display', 'Hiển thị')}>
    <div className="ras-rows">
      <ToggleRow hook="effects" title={tx('Effects', 'Hiệu ứng')}
        help={tx('Motion for shop, tactician and loot.', 'Chuyển động của shop, linh thú và chiến lợi phẩm.')}
        checked={value.effects} onChange={effects => set({ effects })} />
      <SegmentedRow<Quality> hook="quality" title={tx('Graphics', 'Đồ họa')}
        help={tx('Performance uses a simple floor and fewer effects. Quality adds softer shadows and more lighting.',
          'Hiệu năng dùng nền đơn giản và giảm hiệu ứng. Chất lượng thêm bóng mềm và ánh sáng.')}
        value={value.quality} onChange={quality => set({ quality })}
        options={[
          { value: 'low', label: tx('Performance', 'Hiệu năng') },
          { value: 'medium', label: tx('Balanced', 'Cân bằng') },
          { value: 'high', label: tx('Quality', 'Chất lượng') },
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
