import { createEnergyChart, type EnergyChartHandle } from '../charts/energyChart';
import type { FeedSnapshot, Weather } from '../mockFeed';
import { sourceToneFor } from '../mockFeed';
import { uiBridge } from '../uiBridge';
import {
  createBlock,
  createPanelHead,
  createSegment,
  createStatCard,
  createToggle,
  h,
  sourceDetail,
} from '../uiKit';
import type { PanelHandle } from './types';

/* ============================================================
 * 绿色面板
 *   天气（晴 / 多云 / 雨）→ 光伏与储能
 *   雨水回用、普通 vs 绿色方案对比
 *   光伏功率 / 家庭负载 / 储能电量 / 电网交互 + 图表 2
 * ============================================================ */

const LIVE_KEYS = ['pv_power', 'home_load', 'battery_soc', 'grid_power'];

const WEATHER_ITEMS = [
  { value: 'sunny', label: '晴天' },
  { value: 'cloudy', label: '多云' },
  { value: 'rainy', label: '雨天' },
];

export function createGreenPanel(): PanelHandle {
  const root = h('div', 'ui-panel');
  root.dataset.panel = 'green';

  const head = createPanelHead('绿色低碳', '光伏 / 负载 / 储能 / 电网');
  root.appendChild(head.el);

  const control = createBlock('天气与方案', '天气与时间共同决定光伏出力');
  const weatherSeg = createSegment('天气', WEATHER_ITEMS, 'sunny', (value) => {
    uiBridge.triggerModule('green', 'setWeather', { weather: value as Weather });
  });
  control.body.appendChild(weatherSeg.el);

  const toggles = h('div', 'ui-toggle-grid');
  const rainToggle = createToggle('雨水回用', '收集屋面雨水用于冲厕 / 绿化', false, (on) => {
    uiBridge.triggerModule('green', 'toggleRainReuse', { on });
  });
  const compareToggle = createToggle('方案对比', '图表 2 显示普通 / 绿色日均对比', true, (on) => {
    uiBridge.triggerModule('green', 'toggleCompare', { on });
  });
  toggles.append(rainToggle.el, compareToggle.el);
  control.body.appendChild(toggles);
  root.appendChild(control.el);

  const stats = h('div', 'ui-stat-grid');
  const pvCard = createStatCard('光伏发电', 'kW', '实时出力');
  const loadCard = createStatCard('家庭负载', 'kW', '实时用电');
  const batteryCard = createStatCard('储能电量', '%', '容量 20 kWh');
  const gridCard = createStatCard('电网交互', 'kW', '负值 = 余电上网');
  stats.append(pvCard.el, loadCard.el, batteryCard.el, gridCard.el);
  root.appendChild(stats);

  const strip = h('div', 'ui-green-strip');
  const energyCell = h('div', 'ui-green-cell');
  const energyValue = h('b', undefined, '--');
  energyCell.append(h('span', undefined, '今日用电 kWh'), energyValue);
  const carbonCell = h('div', 'ui-green-cell');
  const carbonValue = h('b', undefined, '--');
  carbonCell.append(h('span', undefined, '今日碳排 kg'), carbonValue);
  const gridCell = h('div', 'ui-green-cell ui-green-cell--wide');
  const gridValue = h('b', undefined, '--');
  gridCell.append(h('span', undefined, '电网状态'), gridValue);
  strip.append(energyCell, carbonCell, gridCell);
  root.appendChild(strip);

  const chart: EnergyChartHandle = createEnergyChart();
  root.appendChild(chart.el);

  root.appendChild(
    h(
      'p',
      'ui-panel-note',
      '模拟数据每秒推进；一旦 4 号通过 metrics:update 推送同名 key，对应指标会永久切换为「实时联动」，不再被 Mock 覆盖。',
    ),
  );

  return {
    id: 'green',
    el: root,
    update(feed: FeedSnapshot) {
      const green = feed.green;

      weatherSeg.set(green.weather);
      rainToggle.set(green.rainReuse);
      compareToggle.set(green.compare);

      const pv = feed.metrics.pv_power;
      const load = feed.metrics.home_load;
      const battery = feed.metrics.battery_soc;
      const grid = feed.metrics.grid_power;

      pvCard.set(green.pv.toFixed(2), green.pv < 1 ? 'warn' : 'ok');
      pvCard.setSource(pv.source);
      loadCard.set(green.load.toFixed(2), 'accent');
      loadCard.setSource(load.source);
      batteryCard.set(String(green.battery), green.battery < 30 ? 'warn' : 'ok');
      batteryCard.setSource(battery.source);
      gridCard.set(
        `${green.grid > 0 ? '+' : ''}${green.grid.toFixed(2)}`,
        green.grid > 0 ? 'warn' : 'ok',
      );
      gridCard.setHint(green.gridState);
      gridCard.setSource(grid.source);

      energyValue.textContent = green.todayEnergy.toFixed(1);
      carbonValue.textContent = green.todayCarbon.toFixed(2);
      gridValue.textContent = green.gridState;
      gridValue.dataset.tone = green.grid > 0 ? 'warn' : 'ok';

      head.badge.set(sourceToneFor(LIVE_KEYS, feed.metrics), sourceDetail(LIVE_KEYS, feed.metrics));
      chart.update(feed);
    },
    activate() {
      chart.activate();
    },
    deactivate() {
      /* no-op */
    },
    dispose() {
      chart.dispose();
      root.remove();
    },
  };
}