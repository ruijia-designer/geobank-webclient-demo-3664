import { createLucideIcon, type LucideIcon } from 'lucide-react';
import type { Section } from './data';

// The five client drawings share the navigation's 24-unit grid and inherit its state colors.
const processingTrace = 'v7.6c2.65 .72 2.65 1.02 0 1.73s-2.65 1.01 0 1.73v7.6';

export const projectTypeIcons: Record<Section, LucideIcon> = {
  '采集': createLucideIcon('SeismicAcquisition', [
    ['path', { d: 'M2 6.2h20 M8.25 8.5a4.4 4.4 0 0 0 7.5 0 M5.15 10.5a8.1 8.1 0 0 0 13.7 0 M2 12.45a11.8 11.8 0 0 0 20 0', strokeWidth: '1.5', key: 'wavefronts' }],
    ['circle', { cx: '12', cy: '6.2', r: '1.1', fill: 'currentColor', stroke: 'none', key: 'source' }],
  ]),
  '处理': createLucideIcon('SeismicProcessing', [
    ['path', { d: [6, 12, 18].map(x => `M${x} 2.7${processingTrace}`).join(' '), strokeWidth: '1.5', key: 'traces' }],
  ]),
  '解释': createLucideIcon('SeismicInterpretation', [
    ['path', { d: [
      'M2 6.8c1.1-.4 1.7-.8 2.6-.8 1.8 0 2.9 1.5 5 1 M10.3 8.5c1.2-.4 2-1 3-1 1.5 0 2.7 1.1 4 1.1 1.9 0 3.1-1.5 4.7-1',
      'M2 9.4c.7-.3 1.2-.4 1.7-.4 1.5 0 2.7 1.1 4 1.1 1 0 1.9-.4 2.8-.8 M11.1 10.8c1.9-.9 3.3.8 5.3.8 2 0 3.2-1.9 5.6-.7',
      'M2 12.1c2-.5 3.1 1 4.8 1 1.5 0 2.8-1.4 4.7-1 M12.1 13.6c1.2.3 2 .9 3.3.9 2.2 0 3.2-2.1 6.6-.3',
      'M2 15c1.4.1 2.5 1 3.8 1 1.6 0 2.8-1 4.1-1 1.1 0 2.1.6 3 1 M13.4 17.4c2.2.6 3.4-.9 5.1-.9 1.3 0 2.3.7 3.5 1',
    ].join(' '), strokeWidth: '1.3', key: 'offset-horizons' }],
    ['path', { d: 'M8.35 3.2 14.7 20.8', strokeWidth: '1.4', key: 'fault' }],
  ]),
  '井筒': createLucideIcon('Wellbore', [
    ['path', { d: 'M10.4 2.3h3.2 M10.85 2.3 7.8 17.1 M13.15 2.3l3.05 14.8 M10 7h4 M8.6 13.4h6.8 M9.7 7.9l5.7 5.5 M14.3 7.9l-5.7 5.5 M4.7 17.1h14.6 M12 17.1v4.6', strokeWidth: '1.4', key: 'derrick' }],
  ]),
  '非地震': createLucideIcon('GeophysicalContours', [
    ['path', { d: [
      'M21.1 11.4 C23 14.7 21.6 18.4 18.1 19.8 C15.1 21 11.6 20.4 8.7 19.4 C5.1 18.2 1.7 15.6 2 11.4 C2.3 7.7 5.2 4.4 8.8 3.7 C11.6 3.1 14.3 4.1 16.4 5.9 C18.2 7.5 20 9.4 21.1 11.4Z',
      'M19.6 11.4 C21.4 15.5 16.4 17.4 13.3 17.5 C9.4 17.7 5.2 15.9 5.2 11.4 C5.2 7.1 9.6 5 13.3 6.6 C15.5 7.5 18.6 9.2 19.6 11.4Z',
      'M17.5 11.4 C17.8 13.7 15.1 14.9 13.3 15.2 C10.8 15.6 8.5 14 8.3 11.4 C8.2 8.6 11.1 8 13.3 8.5 C14.9 8.9 17.1 9.5 17.5 11.4Z',
      'M15.3 11.4 C15.2 12.4 14.2 13.2 13.3 13.2 C12.3 13.2 11.2 12.4 11.2 11.4 C11.2 10.3 12.4 10.1 13.3 10 C14.2 10 15.5 10.2 15.3 11.4Z',
    ].join(' '), strokeWidth: '1.15', key: 'contours' }],
  ]),
};
