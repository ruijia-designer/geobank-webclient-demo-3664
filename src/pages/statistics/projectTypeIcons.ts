import { createLucideIcon, type LucideIcon } from 'lucide-react';
import type { Section } from './data';

// Small-size versions of the drawings in 项目类型图标.zip, on the home icon's 24-unit grid.
export const projectTypeIcons: Record<Section, LucideIcon> = {
  '采集': createLucideIcon('SeismicAcquisition', [
    ['path', { d: 'M2.5 6.5h19 M2.5 9.5a9.5 9.5 0 0 0 19 0 M7 9.5a5 5 0 0 0 10 0', key: 'wavefronts' }],
    ['circle', { cx: '12', cy: '6.5', r: '2', fill: 'currentColor', stroke: 'none', key: 'source' }],
  ]),
  '处理': createLucideIcon('SeismicProcessing', [
    ['path', { d: 'M3 12h4m10 0h4', key: 'reference' }],
    ['path', { d: 'm12 2.5 1.2 2.6-3.8 1.7 5.9 2.1-7.9 2.8 8.2 2.3-6.2 2.5 3.8 2.1-1.2 2.9', key: 'trace' }],
  ]),
  '解释': createLucideIcon('SeismicInterpretation', [
    ['path', { d: 'M3 6.5h4c2 0 3-2 5-2s3.5 2.5 5.5 2.5c1.5 0 2.5-1 3.5-1 M3 12c3-2 5 1.5 8-.5s5 2.5 7 1c1.2-.8 2-1 3-1 M3 18c3-2 5 1.5 8-.5s5 2.5 7 1c1.2-.8 2-1 3-1', key: 'horizons' }],
    ['path', { d: 'm7 3 6 18', key: 'fault' }],
  ]),
  '井筒': createLucideIcon('Wellbore', [
    ['path', { d: 'M3 4h17 M12 4v9c0 2 .8 3.3 2.5 4.5l3.2 2.2', key: 'well-path' }],
    ['path', { d: 'M8 4v2c0 1.3-2.5 1.4-2.5 2.8s2.5 1.4 2.5 2.8-2.5 1.5-2.5 2.8S8 16 8 17.5', key: 'log' }],
    ['circle', { cx: '19', cy: '20.5', r: '1.5', key: 'toe' }],
  ]),
  '非地震': createLucideIcon('MagneticField', [
    ['path', { d: 'M5.5 5a9.5 9.5 0 0 1 13 0 M5.5 19a9.5 9.5 0 0 0 13 0', key: 'field' }],
    ['rect', { x: '2', y: '7.2', width: '20', height: '9.6', rx: '1.6', key: 'magnet' }],
    ['path', { d: 'M12 7.2v9.6', strokeWidth: '1.6', key: 'poles' }],
    ['path', { d: 'M4.9 14.3V9.7l3.7 4.6V9.7 M18.8 10.1c-2.7-1.6-4.8.7-2 1.9s.7 3.5-1.7 1.9', strokeWidth: '1.35', key: 'north-south' }],
  ]),
};
