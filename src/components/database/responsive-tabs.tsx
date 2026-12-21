import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect } from '../primitives/TftSelect';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** Segmented pills from md up, a select on phones so long tab lists never overflow. */
export function ResponsiveTabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  options: ReadonlyArray<TabOption<T>>;
  onChange: (v: T) => void;
  ariaLabel: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  return (
    <>
      <div className="hidden md:block">
        <TftSegmented<T>
          value={value}
          onChange={onChange}
          size={size}
          ariaLabel={ariaLabel}
          options={options.map((o) => ({
            value: o.value,
            label:
              o.count === undefined ? (
                o.label
              ) : (
                <>
                  {o.label}
                  <span className="font-mono-num text-[#9CA3AF] ml-1.5">{o.count}</span>
                </>
              ),
          }))}
        />
      </div>
      <div className="md:hidden">
        <TftSelect<T>
          value={value}
          onChange={onChange}
          size="sm"
          ariaLabel={ariaLabel}
          className="w-full justify-between min-w-[180px]"
          options={options.map((o) => {
            const text = o.count === undefined ? o.label : `${o.label} (${o.count})`;
            return { value: o.value, label: text, textLabel: text };
          })}
        />
      </div>
    </>
  );
}
