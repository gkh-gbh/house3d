import type { EChartsOption } from 'echarts';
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
 * 图表 1：舒适面板 —— 室内环境滚动趋势
 *   温度 / 湿度 / PM2.5 三条曲线，双 Y 轴 + 一条隐藏轴
 *   （温度用左轴 ℃，湿度用右轴 %，PM2.5 自动量程只参与 tooltip）
 * ============================================================ */

const LIVE_KEYS = ['indoor_temp', 'indoor_humidity', 'pm25'];

export interface ComfortChartHandle {
  el: HTMLElement;
  update(snapshot: FeedSnapshot): void;
  activate(): void;
  dispose(): void;
}

function buildOption(snapshot: FeedSnapshot): EChartsOption {
  const { labels, temp, humidity, pm25 } = snapshot.history;
  const pmMax = Math.max(120, Math.ceil(Math.max(...pm25, 1) / 40) * 40);
  const interval = Math.max(0, Math.floor(labels.length / 4) - 1);

  return {
    ...CHART_BASE,
    legend: {
      ...CHART_BASE.legend,
      data: ['温度 ℃', '湿度 %', 'PM2.5 μg/m³'],
    },
    grid: { left: 38, right: 38, top: 32, bottom: 24 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLine: AXIS_LINE_STYLE,
      axisTick: { show: false },
      axisLabel: { ...AXIS_LABEL_STYLE, interval, hideOverlap: true },
    },
    yAxis: [
      {
        type: 'value',
        name: '℃',
        nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
        min: 15,
        max: 36,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: AXIS_LABEL_STYLE,
        splitLine: SPLIT_LINE_STYLE,
      },
      {
        type: 'value',
        name: '%',
        nameTextStyle: { color: 'rgba(154,169,187,0.8)', fontSize: 9 },
        min: 20,
        max: 90,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: AXIS_LABEL_STYLE,
        splitLine: { show: false },
      },
      {
        type: 'value',
        min: 0,
        max: pmMax,
        show: false,
      },
    ],
    series: [
      {
        name: '温度 ℃',
        type: 'line',
        yAxisIndex: 0,
        data: temp,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2, color: '#fb923c' },
        itemStyle: { color: '#fb923c' },
        areaStyle: { color: 'rgba(251, 146, 60, 0.1)' },
      },
      {
        name: '湿度 %',
        type: 'line',
        yAxisIndex: 1,
        data: humidity,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 1.8, color: '#22d3ee' },
        itemStyle: { color: '#22d3ee' },
      },
      {
        name: 'PM2.5 μg/m³',
        type: 'line',
        yAxisIndex: 2,
        data: pm25,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 1.6, color: '#a78bfa', type: 'dashed' },
        itemStyle: { color: '#a78bfa' },
      },
    ],
  };
}

export function createComfortChart(): ComfortChartHandle {
  const el = h('div', 'ui-chart-card');
  const head = h('div', 'ui-chart-head');
  const copy = h('div', 'ui-chart-copy');
  copy.append(
    h('strong', undefined, '室内环境趋势'),
    h('small', undefined, '温度 / 湿度 / PM2.5 · 滚动 48 点'),
  );
  const badge: SourceBadgeHandle = createSourceBadge();
  head.append(copy, badge.el);

  const body = h('div', 'ui-chart-body');
  el.append(head, body);

  const controller: ChartController = createChartController(body);
  let disposed = false;

  return {
    el,
    update(snapshot) {
      if (disposed) return;
      badge.set(
        sourceToneFor(LIVE_KEYS, snapshot.metrics),
        sourceDetail(LIVE_KEYS, snapshot.metrics),
      );
      controller.setOption(buildOption(snapshot));
    },
    activate() {
      // Tab 刚从 display:none 切回时容器尺寸可能还没稳定，等一帧再量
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