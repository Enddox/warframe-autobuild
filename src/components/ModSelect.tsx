import { ComboSelect, type ComboOption } from './ComboSelect';

interface ModSelectProps {
  id?: string;
  label: string;
  value: string;
  options: Array<string | ComboOption>;
  onChange: (name: string) => void;
  placeholder?: string;
}

/* Searchable single-select used by the forced-mod pickers (same combobox as every other dropdown). */
export function ModSelect({ id, label, value, options, onChange, placeholder = 'Search mods…' }: ModSelectProps) {
  return (
    <ComboSelect
      id={id}
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      placeholder={placeholder}
      itemNoun="mods"
      className="mod-select"
    />
  );
}
