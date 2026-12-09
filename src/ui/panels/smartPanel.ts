import type { FeedSnapshot } from '../mockFeed';
import { sourceToneFor } from '../mockFeed';
import type { SceneMode } from '../../core/types';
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
 * 智慧面板
 *   回家 / 观影 / 睡眠 / 离家 场景模式（mode:set）
 *   智能灯光 / 电动窗帘 / 空调 / 新风快捷开关
 *   设备状态卡 + 在线设备 / 规则 / 响应时延
 * ============================================================ */

const LIVE_KEYS = ['device_online', 'response_latency'];

const MODE_ITEMS = [
  { value: 'home', label: '回家' },
  { value: 'movie', label: '观影' },
  { value: 'sleep', label: '睡眠' },
  { value: 'away', label: '离家' },
];

const MODE_LABEL: Record<SceneMode, string> = {
  home: '回家',
  movie: '观影',
  sleep: '睡眠',
  away: '离家',
};

interface DeviceRow {
  el: HTMLElement;
  status: HTMLElement;
  value: HTMLElement;
}

function deviceRow(label: string): DeviceRow {
  const el = h('div', 'ui-device');
  el.dataset.on = 'false';
  const dot = h('i', 'ui-device-dot');
  dot.setAttribute('aria-hidden', 'true');
  const main = h('div', 'ui-device-main');
  const status = h('small', undefined, '--');
  main.append(h('b', undefined, label), status);
  const value = h('span', 'ui-device-value', '--');
  el.append(dot, main, value);
  return { el, status, value };
}

export function createSmartPanel(): PanelHandle {
  const root = h('div', 'ui-panel');
  root.dataset.panel = 'smart';

  const head = createPanelHead('智慧联动', '场景模式 / 设备状态 / 自动化');
  root.appendChild(head.el);

  const modeBlock = createBlock('场景模式', '与顶部“模式”分段控件、3 号模块同步');
  const modeSeg = createSegment('场景模式', MODE_ITEMS, 'home', (value) => {
    uiBridge.setMode(value as SceneMode);
  });
  modeBlock.body.appendChild(modeSeg.el);
  root.appendChild(modeBlock.el);

  const quickBlock = createBlock('快捷控制', '开关状态与设备卡片同步');
  const toggles = h('div', 'ui-toggle-grid');
  const lightToggle = createToggle('智能灯光', '亮度 / 色温随场景变化', true, (on) => {
    uiBridge.triggerModule('smart', 'toggleLights', { on });
  });
  const curtainToggle = createToggle('电动窗帘', '开合联动采光与遮光', true, (on) => {
    uiBridge.triggerModule('smart', 'toggleCurtain', { on });
  });
  const hvacToggle = createToggle('空调', '制冷 / 睡眠 / 待机', false, (on) => {
    uiBridge.triggerModule('smart', 'toggleHvac', { on });
  });
  const freshToggle = createToggle('新风系统', '按档位送风', false, (on) => {
    uiBridge.triggerModule('smart', 'toggleFreshAir', { on });
  });
  toggles.append(lightToggle.el, curtainToggle.el, hvacToggle.el, freshToggle.el);
  quickBlock.body.appendChild(toggles);
  root.appendChild(quickBlock.el);

  const stats = h('div', 'ui-stat-grid');
  const onlineCard = createStatCard('在线设备', '台', '全屋智能终端');
  const modeCard = createStatCard('当前场景', '', '联动规则生效');
  const rulesCard = createStatCard('自动化规则', '条', '灯光 / 窗帘 / 空调');
  const latencyCard = createStatCard('响应时延', 'ms', '端到端');
  stats.append(onlineCard.el, modeCard.el, rulesCard.el, latencyCard.el);
  root.appendChild(stats);

  const devicesBlock = createBlock('设备状态卡', '跟随场景模式自动刷新');
  const lightRow = deviceRow('智能灯光');
  const curtainRow = deviceRow('电动窗帘');
  const hvacRow = deviceRow('空调');
  const freshRow = deviceRow('新风系统');
  const deviceRows = [lightRow, curtainRow, hvacRow, freshRow];
  deviceRows.forEach((row) => devicesBlock.body.appendChild(row.el));
  root.appendChild(devicesBlock.el);

  root.appendChild(
    h(
      'p',
      'ui-panel-note',
      '模式按钮走已登记的 mode:set；Hud 监听 bus.on(mode:set) 同步高亮，mockFeed 也监听同一事件，保证 3 号模块触发时数据与 UI 一致。',
    ),
  );

  return {
    id: 'smart',
    el: root,
    update(feed: FeedSnapshot) {
      const smart = feed.smart;
      modeSeg.set(smart.mode);
      modeCard.set(MODE_LABEL[smart.mode], 'accent', '');
      modeCard.setHint(`${MODE_LABEL[smart.mode]}模式运行中`);

      lightToggle.set(smart.lightsOn);
      curtainToggle.set(smart.curtainOpen > 5);
      hvacToggle.set(smart.hvacOn);
      freshToggle.set(smart.freshAir);

      const online = feed.metrics.device_online;
      const latency = feed.metrics.response_latency;
      onlineCard.set(String(smart.online), 'ok');
      onlineCard.setSource(online.source);
      rulesCard.set(String(smart.rules), 'accent');
      latencyCard.set(String(smart.latency), smart.latency > 60 ? 'warn' : 'ok');
      latencyCard.setSource(latency.source);
      modeCard.setSource('mock');

      smart.devices.forEach((device, index) => {
        const row = deviceRows[index];
        if (!row) return;
        row.el.dataset.on = String(device.on);
        row.status.textContent = device.status;
        row.value.textContent = device.value;
      });

      head.badge.set(sourceToneFor(LIVE_KEYS, feed.metrics), sourceDetail(LIVE_KEYS, feed.metrics));
    },
    activate() {
      /* 无图表 */
    },
    deactivate() {
      /* no-op */
    },
    dispose() {
      root.remove();
    },
  };
}