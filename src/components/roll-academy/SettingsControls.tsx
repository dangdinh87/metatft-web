import { useId, type CSSProperties, type ReactNode } from 'react';

/** Flat building blocks for the settings sheet. Fills and gold text only: no borders, rings or shadows. */

export function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return <section className="ras-section">
    <h3>{title}</h3>
    {help && <p>{help}</p>}
    {children}
  </section>;
}

export function ToggleRow({ title, help, checked, disabled, onChange, hook }: {
  title: string;
  help?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  hook?: string;
}) {
  const id = useId();
  return <div className="ras-row" data-settings-row={hook}>
    <div className="ras-row-text">
      <span id={id}>{title}</span>
      {help && <small>{help}</small>}
    </div>
    <button type="button" role="switch" className="ras-switch" aria-checked={checked} aria-labelledby={id}
      disabled={disabled} data-settings-switch={hook} onClick={() => onChange(!checked)} />
  </div>;
}

export function SegmentedRow<T extends string>({ title, help, value, options, onChange, hook }: {
  title: string;
  help?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  hook?: string;
}) {
  const id = useId();
  return <div className="ras-row" data-settings-row={hook}>
    <div className="ras-row-text">
      <span id={id}>{title}</span>
      {help && <small>{help}</small>}
    </div>
    <div className="ras-segmented" role="radiogroup" aria-labelledby={id}>
      {options.map(option => <button type="button" key={option.value} role="radio" aria-checked={option.value === value}
        data-settings-option={option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
    </div>
  </div>;
}

export function RangeRow({ title, value, disabled, onChange, onCommit, hook }: {
  title: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Fires once when a drag or key press ends, so the page can play a sample at the new level. */
  onCommit?: () => void;
  hook?: string;
}) {
  const pct = Math.round(value * 100);
  return <label className="ras-row ras-range-row" data-settings-row={hook} data-disabled={disabled || undefined}>
    <span className="ras-row-text"><span>{title}</span></span>
    <output className="ras-range-value">{pct}%</output>
    <input type="range" className="ras-range" min={0} max={1} step={0.05} value={value} disabled={disabled}
      data-settings-range={hook} style={{ '--fill': `${pct}%` } as CSSProperties}
      aria-valuetext={`${pct}%`}
      onChange={event => onChange(event.currentTarget.valueAsNumber)}
      onPointerUp={onCommit} onKeyUp={onCommit && (event => { if (event.key.startsWith('Arrow') || event.key.startsWith('Page') || event.key === 'Home' || event.key === 'End') onCommit(); })} />
  </label>;
}
