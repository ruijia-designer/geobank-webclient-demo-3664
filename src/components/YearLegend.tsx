import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { useYearLegend } from '../hooks/useYearLegend';
import { useTranslation } from '../i18n';
import './YearLegend.css';

type Props = { legend: ReturnType<typeof useYearLegend> };

export function YearLegend({ legend }: Props) {
  const { t } = useTranslation();
  const scale = useRef<HTMLDivElement>(null);
  const { items, preview, pinned, setPreview, toggle, clear } = legend;
  if (!items.length) return null;

  function yearAt(clientY: number) {
    const rect = scale.current!.getBoundingClientRect();
    const index = Math.floor((clientY - rect.top) / rect.height * items.length);
    return items[Math.max(0, Math.min(items.length - 1, index))].year;
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      clear();
      return;
    }
    const buttons = event.currentTarget.querySelectorAll('button');
    const index = Array.from(buttons).indexOf(event.target as HTMLButtonElement);
    const targets: Record<string, number> = {
      Home: 0, End: buttons.length - 1, ArrowUp: index - 1, ArrowDown: index + 1,
    };
    if (targets[event.key] === undefined) return;
    event.preventDefault();
    buttons[targets[event.key]]?.focus();
  }

  return <div className="year-legend">
    <div ref={scale} className="year-rows" style={{ height: Math.min(260, items.length * 26) }}
      role="toolbar" aria-label={t('年度图例')} aria-orientation="vertical"
      onKeyDown={moveFocus} onPointerLeave={() => setPreview(null)}>
      {items.map(({ year, color }, index) => {
        const label = year || t('年度未填');
        const selected = pinned === year;
        return <button type="button" key={year} className="year-row"
          aria-label={label} aria-pressed={selected} data-active={(preview ?? pinned) === year}
          aria-description={t(selected ? '清除高亮' : '点击高亮对应项目')}
          tabIndex={(pinned === null ? index === 0 : selected) ? 0 : -1}
          onPointerEnter={event => { if (event.pointerType === 'mouse') setPreview(year); }}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            setPreview(year);
          }}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) setPreview(yearAt(event.clientY));
          }}
          onPointerCancel={() => setPreview(null)}
          onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setPreview(year); }}
          onBlur={() => setPreview(null)}
          onClick={event => toggle(event.detail ? yearAt(event.clientY) : year)}>
          <span className="year-swatch" aria-hidden="true" style={{ backgroundColor: color }}/>
          {preview === year && <span className="year-readout" aria-hidden="true">
            <span style={{ backgroundColor: color }}/>{label}
          </span>}
        </button>;
      })}
    </div>
  </div>;
}
