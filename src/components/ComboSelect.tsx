import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { SearchIcon } from './ui/Icons';

export interface ComboOption {
  value: string;
  label?: string;
  meta?: ReactNode;
  disabled?: boolean;
  reason?: string;
}

interface ComboSelectProps {
  id?: string;
  label: string;
  value: string;
  options: Array<string | ComboOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  itemNoun?: string;
  clearable?: boolean;
  className?: string;
  style?: CSSProperties;
}

/* Searchable single-select used by every dropdown in the app. Disabled entries stay visible in red and
 * show their reason as a hover tooltip (title) and are skipped by mouse selection and keyboard navigation. */
export function ComboSelect({ id, label, value, options, onChange, placeholder = 'Search…', itemNoun = 'options', clearable = true, className, style }: ComboSelectProps) {
  const opts: ComboOption[] = options.map((o) => typeof o === 'string' ? { value: o, label: o } : { label: o.value, ...o });
  const selected = opts.find((o) => o.value === value);
  const display = selected ? (selected.label || selected.value) : '';
  const [text, setText] = useState(display);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();

  useEffect(() => { setText(display); }, [display, value]);

  const q = query.trim().toLowerCase();
  const items = q ? opts.filter((o) => `${o.label} ${o.value}`.toLowerCase().includes(q)) : opts;
  const showList = open;
  const activeId = showList && active >= 0 && items[active] ? `${listId}-o${active}` : undefined;

  function firstEnabled(list: ComboOption[], from = 0) {
    for (let i = from; i < list.length; i++) if (!list[i].disabled) return i;
    return -1;
  }

  function openAll() {
    setOpen(true);
    setQuery('');
    setActive(-1);
  }

  function update(next: string) {
    setText(next);
    setQuery(next);
    setOpen(true);
    const nq = next.trim().toLowerCase();
    const res = nq ? opts.filter((o) => `${o.label} ${o.value}`.toLowerCase().includes(nq)) : opts;
    setActive(firstEnabled(res));
  }

  function pick(opt: ComboOption | undefined) {
    if (!opt || opt.disabled) return;
    const nextLabel = opt.label || opt.value;
    setText(nextLabel);
    setQuery('');
    setOpen(false);
    setActive(-1);
    onChange(opt.value);
  }

  function clear() {
    setText('');
    setQuery('');
    setOpen(false);
    setActive(-1);
    onChange('');
  }

  function move(dir: 1 | -1) {
    if (!items.length) { setActive(-1); return; }
    const start = active >= 0 ? active : (dir > 0 ? -1 : items.length);
    for (let step = 1; step <= items.length; step++) {
      const idx = (((start + dir * step) % items.length) + items.length) % items.length;
      if (!items[idx].disabled) { setActive(idx); return; }
    }
    setActive(-1);
  }

  function onKeyDown(ev: KeyboardEvent<HTMLInputElement>) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (!open) { openAll(); return; }
      move(1);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!open) { openAll(); return; }
      move(-1);
    } else if (ev.key === 'Enter') {
      if (open && active >= 0 && items[active]) { ev.preventDefault(); pick(items[active]); }
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      setText(display);
      setQuery('');
      setOpen(false);
      setActive(-1);
    }
  }

  const disabledSelected = !!selected?.disabled;
  const rootClass = ['combo', 'field', 'search-field', 'select-combo', disabledSelected ? 'combo-disabled' : '', className || ''].filter(Boolean).join(' ');

  return (
    <div className={rootClass} style={style}>
      <SearchIcon width={20} height={20} />
      <input
        className="input"
        id={id}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        title={disabledSelected ? (selected?.reason || 'Disabled') : undefined}
        onChange={(ev) => update(ev.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(ev) => { ev.target.select(); openAll(); }}
        onMouseDown={() => { if (!open) openAll(); }}
        onBlur={() => { setOpen(false); setQuery(''); setText(display); setActive(-1); }}
      />
      {clearable && value ? (
        <button
          type="button"
          className="clear-btn"
          aria-label={`Clear ${label}`}
          title="Clear selection"
          onMouseDown={(ev) => ev.preventDefault()}
          onClick={clear}
        >
          ×
        </button>
      ) : null}
      <ul className="listbox" id={listId} role="listbox" aria-label={label} hidden={!showList}>
        {items.length === 0 ? (
          <li className="no-results" role="option" aria-disabled="true">No {itemNoun} match “{query.trim()}”</li>
        ) : (
          items.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-o${i}`}
              role="option"
              aria-selected={i === active}
              aria-disabled={o.disabled ? 'true' : undefined}
              className={o.disabled ? 'opt-disabled' : undefined}
              data-opt-value={o.value}
              title={o.disabled ? (o.reason || 'Disabled') : undefined}
              onMouseEnter={() => { if (!o.disabled) setActive(i); }}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(o)}
            >
              <span>{o.label || o.value}</span>
              {o.meta ?? (o.disabled
                ? <span className="opt-meta opt-meta-disabled">Disabled</span>
                : o.value === value ? <span className="opt-meta">Selected</span> : null)}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
