import { createComfortChart, type ComfortChartHandle } from '../charts/comfortChart';
import type { FeedSnapshot } from '../mockFeed';
import { sourceToneFor } from '../mockFeed';
import { uiBridge } from '../uiBridge';
import {
  createBlock,
  createPanelHead,
  createStatCard,
  createToggle,
  h,
  sourceDetail,
} from '../uiKit';
import type { PanelHandle } from './types';

/* ============================================================
 * 舒适面板
 *   时间滑块（6:00–19:00 → 太阳高度角 3°–85°）
 *   自然通风 / 新风 / 温湿度热力图 / PM2.5 热力图
 *   温度 / 湿度 / PM2.5 / 综合舒适度 + 图表 1
 * ============================================================ */

const LIVE_KEYS = ['indoor_temp', 'indoor_humidity', 'pm25', 'comfort_index'];

export function createComfortPanel(): PanelHandle {
  const root = h('div', 'ui-panel');
  root.dataset.panel = 'comfort';

  const head = createPanelHead('室内环境', '温度 / 湿度 / PM2.5 / 舒适度');
  root.appendChild(head.el);

  /* ---------- 时间与太阳高度角 ---------- */
  const timeBlock = createBlock('时间与太阳高度角', '6:00 – 19:00');
  const timeHead = h('div', 'ui-time-head');
  const timeLeft = h('div', 'ui-time-cell');
  const timeValue = h('b', undefined, '--:--');
  timeLeft.append(h('span', undefined, '室内时间'), timeValue);
  const angleRight = h('div', 'ui-time-cell ui-time-cell--right');
  const angleValue = h('b', undefined, '--°');
  angleRight.append(h('span', undefined, '太阳高度角'), angleValue);
  timeHead.append(timeLeft, angleRight);

  const slider = h('input', 'ui-range');
  slider.type = 'range';
  slider.min = '6';
  slider.max = '19';
  slider.step = '0.01';
  slider.value = '8.84';
  slider.setAttribute('aria-label', '室内时间（6:00 到 19:00）');

  const scale = h('div', 'ui-time-scale');
  scale.append(
    h('span', undefined, '6:00 日出'),
    h('span', undefined, '12:30 正午'),
    h('span', undefined, '19:00 日落'),
  );

  const timeHint = h(
    'p',
    'ui-time-hint',
    '拖动时阴影降到 1024² 但实时跟手，松手恢复 2048²；高度角与拖动状态通过 env:sun-elevation / env:interaction 联动。',
  );

  timeBlock.body.append(timeHead, slider, scale, timeHint);
  root.appendChild(timeBlock.el);

  /* ---------- 通风 / 热力图开关 ---------- */
  const controlBlock = createBlock('通风与可视化', '操作会写入 interaction:trigger');
  const toggles = h('div', 'ui-toggle-grid');
  const ventilation = createToggle('自然通风', '开窗形成穿堂风', false, (on) => {
    uiBridge.triggerModule('comfort', 'toggleVentilation', { on });
  });
  const freshAir = createToggle('新风系统', '机械送风过滤 PM2.5', false, (on) => {
    uiBridge.triggerModule('comfort', 'toggleFreshAir', { on });
  });
  const heatmapTemp = createToggle('温湿度热力图', '场景内叠加温湿度色块', false, (on) => {
    uiBridge.triggerModule('comfort', 'toggleHeatmapTemp', { on });
  });
  const heatmapPm = createToggle('PM2.5 热力图', '按颗粒物浓度着色', false, (on) => {
    uiBridge.triggerModule('comfort', 'toggleHeatmapPm', { on });
  });
  toggles.append(ventilation.el, freshAir.el, heatmapTemp.el, heatmapPm.el);
  controlBlock.body.appendChild(toggles);
  root.appendChild(controlBlock.el);

  /* ---------- 数值卡片 ---------- */
  const stats = h('div', 'ui-stat-grid');
  const tempCard = createStatCard('室内温度', '℃', '目标 24–26');
  const humidityCard = createStatCard('相对湿度', '%', '目标 40–60');
  const pmCard = createStatCard('PM2.5', 'μg/m³', '优 < 35');
  const comfortCard = createStatCard('综合舒适度', '', '评分 0–100');
  stats.append(tempCard.el, humidityCard.el, pmCard.el, comfortCard.el);
  root.appendChild(stats);

  /* ---------- 图表 1 ---------- */
  const chart: ComfortChartHandle = createComfortChart();
  root.appendChild(chart.el);

  root.appendChild(
    h(
      'p',
      'ui-panel-note',
      '时间滑块只发出 interaction:trigger，由 mockFeed 换算太阳高度角；Hud 检测到高度角变化后再调用 uiBridge.setSunElevation，避免两处滑块互相覆盖。',
    ),
  );

  /* ---------- 交互 ---------- */
  let dragging = false;

  const beginDrag = (): void => {
    if (dragging) return;
    dragging = true;
    uiBridge.setSunInteraction(true);
  };
  const endDrag = (): void => {
    if (!dragging) return;
    dragging = false;
    uiBridge.setSunInteraction(false);
  };

  slider.addEventListener('pointerdown', beginDrag);
  slider.addEventListener('input', () => {
    uiBridge.triggerModule('comfort', 'setTime', { hour: Number(slider.value) });
  });
  slider.addEventListener('change', endDrag);
  slider.addEventListener('blur', endDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  return {
    id: 'comfort',
    el: root,
    update(feed: FeedSnapshot) {
      const comfort = feed.comfort;
      if (!dragging && document.activeElement !== slider) {
        slider.value = String(comfort.hour);
      }
      timeValue.textContent = comfort.timeLabel;
      angleValue.textContent = `${comfort.sunElevation.toFixed(1)}°`;

      ventilation.set(comfort.ventilation);
      freshAir.set(comfort.freshAir);
      heatmapTemp.set(comfort.heatmapTemp);
      heatmapPm.set(comfort.heatmapPm);

      const temp = feed.metrics.indoor_temp;
      const humidity = feed.metrics.indoor_humidity;
      const pm = feed.metrics.pm25;
      const score = feed.metrics.comfort_index;

      tempCard.set(temp.value.toFixed(1), temp.value > 28 ? 'warn' : 'accent');
      tempCard.setSource(temp.source);
      humidityCard.set(humidity.value.toFixed(0), humidity.value > 70 ? 'warn' : 'accent');
      humidityCard.setSource(humidity.source);
      pmCard.set(pm.value.toFixed(0), pm.value > 75 ? 'danger' : pm.value > 35 ? 'warn' : 'ok');
      pmCard.setSource(pm.source);
      comfortCard.set(
        comfort.comfortLevel,
        comfort.comfortScore >= 85 ? 'ok' : comfort.comfortScore >= 70 ? 'accent' : 'warn',
      );
      comfortCard.setHint(`评分 ${comfort.comfortScore} / 100`);
      comfortCard.setSource(score.source);

      head.badge.set(sourceToneFor(LIVE_KEYS, feed.metrics), sourceDetail(LIVE_KEYS, feed.metrics));
      chart.update(feed);
    },
    activate() {
      chart.activate();
    },
    deactivate() {
      endDrag();
    },
    dispose() {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      chart.dispose();
      root.remove();
    },
  };
}