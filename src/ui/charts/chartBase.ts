import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';

/* ============================================================
 * 岗位 5 · ECharts 公共容器
 *
 * 关键健壮性：
 *   1. 抽屉收起 / Tab 隐藏时容器尺寸为 0，不能直接 echarts.init，
 *      否则会得到一张空白画布。这里等 ResizeObserver 报告有效尺寸后再初始化。
 *   2. Tab 切回、抽屉展开后主动 resize()，让图表重新测量。
 *   3. dispose() 断开 ResizeObserver 并释放 ECharts 实例。
 * ============================================================ */

export interface ChartController {
  /** 更新配置；图表尚未初始化时只缓存，等容器可见后补上 */
  setOption(option: EChartsOption, notMerge?: boolean): void;
  /** 抽屉 / Tab 重新可见后调用 */
  resize(): void;
  dispose(): void;
}

export function createChartController(host: HTMLElement): ChartController {
  let chart: ReturnType<typeof echarts.init> | null = null;
  let lastOption: EChartsOption | null = null;
  let disposed = false;

  const hasSize = (): boolean => host.clientWidth > 4 && host.clientHeight > 4;

  const ensure = (): void => {
    if (disposed || !hasSize()) return;
    if (!chart) {
      chart = echarts.init(host, undefined, { renderer: 'canvas' });
      if (lastOption) chart.setOption(lastOption);
    } else {
      chart.resize();
    }
  };

  const observer = new ResizeObserver(() => ensure());
  observer.observe(host);

  return {
    setOption(option, notMerge = false) {
      lastOption = option;
      if (!chart) {
        ensure();
        return;
      }
      chart.setOption(option, { notMerge });
    },
    resize() {
      if (disposed) return;
      if (!chart) ensure();
      else chart.resize();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      if (chart) {
        chart.dispose();
        chart = null;
      }
      lastOption = null;
    },
  };
}

/** 图表统一的暗色玻璃风格基础配置 */
export const CHART_BASE: EChartsOption = {
  backgroundColor: 'transparent',
  animationDuration: 500,
  animationDurationUpdate: 280,
  textStyle: {
    color: '#9aa9bb',
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: 10,
  },
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(9, 13, 19, 0.94)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    padding: [7, 9],
    textStyle: { color: '#eef4fb', fontSize: 11 },
    axisPointer: {
      type: 'line',
      lineStyle: { color: 'rgba(255, 255, 255, 0.22)' },
    },
  },
  legend: {
    top: 0,
    left: 4,
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 9,
    icon: 'roundRect',
    textStyle: { color: '#9aa9bb', fontSize: 9 },
  },
};

export const AXIS_LINE_STYLE = {
  lineStyle: { color: 'rgba(255, 255, 255, 0.13)' },
} as const;

export const SPLIT_LINE_STYLE = {
  lineStyle: { color: 'rgba(255, 255, 255, 0.055)' },
} as const;

export const AXIS_LABEL_STYLE = {
  color: 'rgba(154, 169, 187, 0.85)',
  fontSize: 9,
} as const;