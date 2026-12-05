import { fireEvent, render, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import StatisticsPage from './StatisticsPage';
import { basins, records } from './statistics/data';

it('四项专业筛选共同作用于可见项目，切换专业后独立保留', () => {
  const visible = records.filter(row => row.basin === basins[0] && row.archived);
  const interpretation = visible.filter(row => row.section === '解释');
  const example = interpretation.find(row => row.dimension === '二维+三维')!;
  const { container, getByRole } = render(<StatisticsPage role="ordinary" />);
  const nav = within(getByRole('navigation', { name: '统计分类' }));
  const combo = (name: string) => getByRole('combobox', { name }) as HTMLSelectElement;
  const count = () => Number(container.querySelector('.stat-kpi dd')!.firstChild!.textContent!.replaceAll(',', ''));
  const show = (name: string) => fireEvent.click(nav.getByRole('button', { name }));

  show('解释');
  expect(Array.from(combo('维数').options, option => option.text)).toEqual(['全部', '二维', '三维', '二维+三维']);
  for (const [field, value] of [['维数', '二维+三维'], ['甲方', example.client], ['承包商', example.contractor], ['归属单位', example.owner]]) {
    fireEvent.change(combo(field), { target: { value } });
  }
  const matching = interpretation.filter(row => row.dimension === example.dimension && row.client === example.client &&
    row.contractor === example.contractor && row.owner === example.owner);
  expect(count()).toBe(matching.length);
  const annualChart = within(getByRole('group', { name: '项目年度分布' }));
  fireEvent.mouseEnter(annualChart.getByRole('img', { name: /^2025/ }));
  const total = Array.from(container.querySelectorAll('.gb-comparison-tip tbody tr')).find(row => row.querySelector('th')?.textContent === '项目累积');
  expect(total?.querySelector('b')?.textContent).toBe(String(matching.length));

  show('处理');
  expect(Array.from(combo('维数').options, option => option.text)).toEqual(['全部', '二维', '三维', '四维']);
  expect(combo('甲方')).toHaveValue('');
  expect(count()).toBe(visible.filter(row => row.section === '处理').length);
  show('解释');
  expect(combo('甲方')).toHaveValue(example.client);
  fireEvent.click(getByRole('button', { name: '重置' }));
  expect(combo('维数')).toHaveValue('');
  expect(count()).toBe(interpretation.length);
});
