import { fireEvent, render, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { CartesianChart } from './Charts';
import type { ChartSeries } from './Charts';

it('堆叠年度柱形时保留右轴刻度和累积折线的位置', () => {
  const props = {
    labels: ['2024', '2025'],
    unit: '个', axisTitle: '项目数', rightUnit: '个', rightAxisTitle: '累积项目数',
    series: [
      { label: '采集', values: [68, 55], color: '#277da8' },
      { label: '处理', values: [61, 44], color: '#2b8c82' },
      { label: '项目累积', values: [129, 228], type: 'line', axis: 'right' },
    ] satisfies ChartSeries[],
  };
  const { container, rerender } = render(<CartesianChart {...props} />);
  const lines = () => container.querySelector('polyline')!.getAttribute('points');
  const scale = () => Array.from(container.querySelectorAll('.gb-chart-axis-right .gb-chart-tick'), tick => tick.textContent);
  const firstBar = (color: string) => container.querySelector(`g[fill="${color}"] rect`)!;
  const originalLine = lines(), originalScale = scale();
  expect(firstBar('#277da8').getAttribute('x')).not.toBe(firstBar('#2b8c82').getAttribute('x'));

  rerender(<CartesianChart {...props} kind="stacked-bars" />);
  const lower = firstBar('#277da8'), upper = firstBar('#2b8c82');
  expect(lower.getAttribute('x')).toBe(upper.getAttribute('x'));
  expect(Number(lower.getAttribute('y'))).toBeCloseTo(Number(upper.getAttribute('y')) + Number(upper.getAttribute('height')));
  expect(lines()).toBe(originalLine);
  expect(scale()).toEqual(originalScale);
});

it('当年和累积按指标配对，项目累积只显示对应折线值', () => {
  const dimension: ChartSeries = { label: '二维', values: [2, 3] };
  const series: ChartSeries[] = [
    dimension,
    { label: '二维累积', type: 'line', axis: 'right', values: [2, 5], cumulativeOf: dimension },
    { label: '项目累积', type: 'line', axis: 'right', values: [5, 13], cumulativeTotal: true },
  ];
  const { container, getByRole } = render(<CartesianChart labels={['2024', '2025']} series={series} unit="个" rightUnit="个" />);
  const hit = getByRole('img', { name: /^2025/ });
  fireEvent.focus(hit);
  expect(container.querySelector('.gb-comparison-tip header')?.textContent).toBe('2025');
  const rows = container.querySelectorAll<HTMLElement>('.gb-comparison-tip tbody tr');
  expect(Array.from(rows, row => Array.from(row.querySelectorAll('th,b'), cell => cell.textContent))).toEqual([
    ['二维', '3', '5'], ['项目累积', '13'],
  ]);
  expect(rows[0].querySelectorAll('i')).toHaveLength(2);
  expect(rows[1].querySelectorAll('i')).toHaveLength(1);
  expect(hit).toHaveAccessibleName(/项目累积 13 个/);
});

it('两项不同单位的工作量继续分别显示数值和单位', () => {
  const { container, getByRole } = render(<CartesianChart labels={['2025']} unit="km²" rightUnit="km"
    series={[{ label: '施工面积', values: [49] }, { label: '测线长度', values: [7], type: 'line', axis: 'right' }]} />);
  fireEvent.mouseEnter(getByRole('img', { name: /^2025/ }));
  const tip = within(container.querySelector<HTMLElement>('.gb-chart-tip')!);
  expect(tip.getByText('49 km²')).toBeInTheDocument();
  expect(tip.getByText('7 km')).toBeInTheDocument();
  expect(container.querySelector('.gb-comparison-tip')).toBeNull();
});
