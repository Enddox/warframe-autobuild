import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { search, type Weapon } from '../lib/catalog';
import { SearchIcon } from './ui/Icons';
import { WeaponBadges } from './WeaponBadges';

interface WeaponSearchProps {
  value: string;
  onSelect: (weapon: Weapon) => void;
  onClear: () => void;
  inputId: string;
  label: string;
  placeholder: string;
  slot?: Weapon['slot'] | null;
  autoFocus?: boolean;
}

export function WeaponSearch({ value, onSelect, onClear, inputId, label, placeholder, slot = null, autoFocus }: WeaponSearchProps) {
  const [text, setText] = useState(value);
  const [items, setItems] = useState<Weapon[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();

  useEffect(() => { setText(value); }, [value]);

  function update(next: string) {
    setText(next);
    const res = search(next, 12, slot);
    setItems(res);
    setOpen(true);
    setActive(res.length ? 0 : -1);
  }

  function pick(i: number) {
    const w = items[i];
    if (!w) return;
    setText(w.name);
    setOpen(false);
    setItems([]);
    setActive(-1);
    onSelect(w);
  }

  function onKeyDown(ev: KeyboardEvent<HTMLInputElement>) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (!open) { update(text); }
      setActive((a) => (items.length ? (a + 1) % items.length : -1));
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : -1));
    } else if (ev.key === 'Enter') {
      if (open && active >= 0) { ev.preventDefault(); pick(active); }
    } else if (ev.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && (text.trim().length > 0 || items.length > 0);
  const activeId = showList && active >= 0 && items[active] ? `${listId}-o${active}` : undefined;

  return (
    <div className="combo field search-field">
      <SearchIcon width={20} height={20} />
      <label className="sr-only" htmlFor={inputId}>{label}</label>
      <input
        className="input"
        id={inputId}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        autoFocus={autoFocus}
        onChange={(ev) => update(ev.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(ev) => { if (ev.target.value) ev.target.select(); }}
        onBlur={() => setOpen(false)}
      />
      {text ? (
        <button
          type="button"
          className="clear-btn"
          aria-label="Clear weapon"
          onMouseDown={(ev) => ev.preventDefault()}
          onClick={() => { setText(''); setItems([]); setOpen(false); setActive(-1); onClear(); }}
        >
          ×
        </button>
      ) : null}
      <ul className="listbox" id={listId} role="listbox" hidden={!showList}>
        {text.trim() && items.length === 0 ? (
          <li className="no-results" role="option" aria-disabled="true">No weapons match “{text.trim()}”</li>
        ) : (
          items.map((w, i) => (
            <li
              key={w.key}
              id={`${listId}-o${i}`}
              role="option"
              aria-selected={i === active}
              data-i={i}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(i)}
            >
              <span>{w.name}</span>
              <span className="opt-meta"><WeaponBadges weapon={w} /></span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
