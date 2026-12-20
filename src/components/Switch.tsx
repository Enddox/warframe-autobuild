import type { ReactNode } from 'react';

interface SwitchProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

export function Switch({ id, checked, onChange, children }: SwitchProps) {
  return (
    <label className="switch" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(ev) => onChange(ev.target.checked)} />
      <span className="track" aria-hidden="true" />
      {children}
    </label>
  );
}
