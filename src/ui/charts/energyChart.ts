import type { EChartsOption, SeriesOption } from 'echarts';
import type { FeedSnapshot } from '../mockFeed';
import { sourceToneFor } from '../mockFeed';
import { createSourceBadge, h, sourceDetail, type SourceBadgeHandle } from '../uiKit';
import {
  AXIS_LABEL_STYLE,
  AXIS_LINE_STYLE,
  CHART_BASE,
  SPLIT_LINE_STYLE,
  createChartController,
  type ChartController,
} from './chartBase';

/* ============================================================
 * 图表 2：绿色面板 —— 能耗 / 光伏
 *   上半区：实时光伏发电 vs 家庭负载（折线）
 *   下半区：普通住宅 vs 绿色好房子 日均用电 / 碳排（柱状）
 *   关闭「方案对比」后只保留实时曲线，图表自动放大。
 * ============================================================ */

const LIVE_KEYS = ['pv_power', 'home_load', 'battery_soc', 'grid_power'];

export interface EnergyChartHandle {
  el: HTMLElement;
  update(snapshot: FeedSnapshot): void;
  activate(): void;
  dispose(): void;
}

function buildOption(snapshot: FeedSnapshot): EChartsOption {
  const { labels, pv, load } = snapshot.history;
  const green = snapshot.green;
  const interval = Math.max(0, Math.floor(labels.length / 4) - 1);

  const lineSeries: SeriesOption[] = [
    {
      name: '光伏发电',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: pv,
      smooth: true,
      symbol: 'none',
      lineStyle: { width: 2, color: '#4ade80' },
      itemStyle: { color: '#4ade80' },
      areaStyle: { color: 'rgba(74, 222, 128, 0.12)' },
    },
    {
      name: '家庭负载',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 1,
      data: load,
      smooth: true,
      symbol: 'none',
      lineStyle: { width: 1.8, color: '#fbbf24' },
      itemStyle: { color: '#fbbf24' },
    },
  ];

  if (!green.compare) {
    return {
      ...CHART_BASE,
      legend: { ...CHART_BASE.legend, data: ['光伏发电', '家庭负载'] },
      grid: [{ left: 40, right: 16, top: 30, bottom: 26 }],
      xAxis: [
        {
          type: 'category',
          gridIndex: 0,
          boundaryGap: false,
          data: labels,
          axisLine: AXIS_LINE_STYLE,
          axisTick: { show: false },
          axisLabel: { ...AXIS_LABEL_STYLE, interval, hideOverlap: true },
        },
      ],
      yAxis: [
        {
          type: 'value',
          gridIndex: 0,
          name: '光伏 kW',
          nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
          min: 0,
          max: 7,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: AXIS_LABEL_STYLE,
          splitLine: SPLIT_LINE_STYLE,
        },
        {
          type: 'value',
          gridIndex: 0,
          name: '负载 kW',
          nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
          min: 0,
          max: 4,
          position: 'right',
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: AXIS_LABEL_STYLE,
          splitLine: { show: false },
        },
      ],
      series: lineSeries,
    };
  }

  return {
    ...CHART_BASE,
    legend: {
      ...CHART_BASE.legend,
      data: ['光伏发电', '家庭负载', '普通住宅', '绿色好房子'],
    },
    grid: [
      { left: 40, right: 44, top: 30, height: '36%' },
      { left: 40, right: 44, top: '61%', bottom: 18 },
    ],
    xAxis: [
      {
        type: 'category',
        gridIndex: 0,
        boundaryGap: false,
        data: labels,
        axisLine: AXIS_LINE_STYLE,
        axisTick: { show: false },
        axisLabel: { show: false },
      },
      {
        type: 'category',
        gridIndex: 1,
        data: ['日均用电 kWh', '日均碳排 kg'],
        axisLine: AXIS_LINE_STYLE,
        axisTick: { show: false },
        axisLabel: { ...AXIS_LABEL_STYLE, fontSize: 8.5 },
      },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        name: '光伏 kW',
        nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
        min: 0,
        max: 7,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: AXIS_LABEL_STYLE,
        splitLine: SPLIT_LINE_STYLE,
      },
      {
        type: 'value',
        gridIndex: 0,
        name: '负载 kW',
        nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
        min: 0,
        max: 4,
        position: 'right',
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: AXIS_LABEL_STYLE,
        splitLine: { show: false },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 20,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: AXIS_LABEL_STYLE,
        splitLine: SPLIT_LINE_STYLE,
      },
    ],
    series: [
      ...lineSeries,
      {
        name: '普通住宅',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 2,
        data: [green.normalDaily.energy, green.normalDaily.carbon],
        barWidth: 16,
        itemStyle: { color: 'rgba(148, 163, 184, 0.62)', borderRadius: [3, 3, 0, 0] },
        label: {
          show: true,
          position: 'top',
          color: 'rgba(203, 213, 225, 0.9)',
          fontSize: 9,
        },
      },
      {
        name: '绿色好房子',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 2,
        data: [green.greenDaily.energy, green.greenDaily.carbon],
        barWidth: 16,
        itemStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: '#4ade80' },
              { offset: 1, color: 'rgba(34, 197, 94, 0.35)' },
            ],
          },
          borderRadius: [3, 3, 0, 0],
        },
        label: {
          show: true,
          position: 'top',
          color: '#bbf7d0',
          fontSize: 9,
        },
      },
    ],
  };
}

export function createEnergyChart(): EnergyChartHandle {
  const el = h('div', 'ui-chart-card ui-chart-card--tall');
  const head = h('div', 'ui-chart-head');
  const copy = h('div', 'ui-chart-copy');
  const title = h('strong', undefined, '能耗与光伏');
  const hint = h('small', undefined, '实时光伏 / 负载 · 方案日均可比');
  copy.append(title, hint);
  const badge: SourceBadgeHandle = createSourceBadge();
  head.append(copy, badge.el);

  const body = h('div', 'ui-chart-body');
  el.append(head, body);

  const controller: ChartController = createChartController(body);
  let disposed = false;
  let lastCompare: boolean | null = null;

  return {
    el,
    update(snapshot) {
      if (disposed) return;
      const green = snapshot.green;
      badge.set(
        sourceToneFor(LIVE_KEYS, snapshot.metrics),
        sourceDetail(LIVE_KEYS, snapshot.metrics),
      );
      hint.textContent = `今日 ${green.todayEnergy.toFixed(1)} kWh · ${green.todayCarbon.toFixed(
        2,
      )} kg CO₂ · ${green.rainReuse ? '雨水回用' : '未启用雨水'}`;

      const notMerge = lastCompare !== green.compare;
      lastCompare = green.compare;
      controller.setOption(buildOption(snapshot), notMerge);
    },
    activate() {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => controller.resize());
      });
    },
    dispose() {
      disposed = true;
      controller.dispose();
      el.remove();
    },
  };
}