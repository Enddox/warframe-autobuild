import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { SearchIcon } from './ui/Icons';

interface ModSelectProps {
  id?: string;
  label: string;
  value: string;
  options: string[];
  onChange: (name: string) => void;
  placeholder?: string;
}

/* Searchable single-select used by the forced-mod pickers. */
export function ModSelect({ id, label, value, options, onChange, placeholder = 'Search mods…' }: ModSelectProps) {
  const [text, setText] = useState(value);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();

  useEffect(() => { setText(value); }, [value]);

  const q = query.trim().toLowerCase();
  const items = q ? options.filter((name) => name.toLowerCase().includes(q)) : options;
  const showList = open;
  const activeId = showList && active >= 0 && items[active] ? `${listId}-o${active}` : undefined;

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
    const res = nq ? options.filter((name) => name.toLowerCase().includes(nq)) : options;
    setActive(res.length ? 0 : -1);
  }

  function pick(name: string) {
    if (!name) return;
    setText(name);
    setQuery('');
    setOpen(false);
    setActive(-1);
    onChange(name);
  }

  function clear() {
    setText('');
    setQuery('');
    setOpen(false);
    setActive(-1);
    onChange('');
  }

  function onKeyDown(ev: KeyboardEvent<HTMLInputElement>) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (!open) { openAll(); return; }
      setActive((a) => (items.length ? (a + 1) % items.length : -1));
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!open) { openAll(); return; }
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : -1));
    } else if (ev.key === 'Enter') {
      if (open && active >= 0 && items[active]) { ev.preventDefault(); pick(items[active]); }
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      setText(value);
      setQuery('');
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="combo field search-field mod-select">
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
        onChange={(ev) => update(ev.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(ev) => { ev.target.select(); openAll(); }}
        onMouseDown={() => { if (!open) openAll(); }}
        onBlur={() => { setOpen(false); setQuery(''); setText(value); setActive(-1); }}
      />
      {value || text ? (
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
          <li className="no-results" role="option" aria-disabled="true">No mods match “{query.trim()}”</li>
        ) : (
          items.map((name, i) => (
            <li
              key={name}
              id={`${listId}-o${i}`}
              role="option"
              aria-selected={i === active}
              data-mod={name}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(name)}
            >
              <span>{name}</span>
              {name === value ? <span className="opt-meta">Selected</span> : null}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
