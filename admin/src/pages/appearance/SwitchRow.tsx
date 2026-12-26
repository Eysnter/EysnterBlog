import type { ReactNode } from 'react';

export default function SwitchRow({
  title,
  desc,
  detail,
  checked,
  onChange,
}: {
  title: string;
  desc?: string;
  detail?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="appearance-switch-row">
      <div className="appearance-switch-info">
        <strong>{title}</strong>
        {desc && <span>{desc}</span>}
        {detail}
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={checked}
        className={`appearance-toggle ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}
