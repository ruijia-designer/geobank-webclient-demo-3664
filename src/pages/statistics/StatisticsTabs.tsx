import { useRef } from 'react';

interface Props {
  id: string;
  label: string;
  items: string[];
  active: number;
  onChange: (index: number) => void;
  className: string;
}

export function StatisticsTabs({ id, label, items, active, onChange, className }: Props) {
  const list = useRef<HTMLDivElement>(null);
  return <div ref={list} className={className} role="tablist" aria-label={label}>
    {items.map((text, i) => <button key={text} type="button" id={id + '-tab-' + i}
      data-label={text}
      role="tab" aria-selected={active === i} tabIndex={active === i ? 0 : -1}
      aria-controls={id + '-panel'} onClick={() => onChange(i)}
      onKeyDown={event => {
        let next: number;
        switch (event.key) {
          case 'ArrowLeft': next = (i + items.length - 1) % items.length; break;
          case 'ArrowRight': next = (i + 1) % items.length; break;
          case 'Home': next = 0; break;
          case 'End': next = items.length - 1; break;
          default: return;
        }
        event.preventDefault();
        onChange(next);
        list.current?.querySelectorAll('button')[next]?.focus();
      }}>{text}</button>)}
  </div>;
}
