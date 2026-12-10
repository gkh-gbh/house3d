import type { FeedSnapshot, SafetyLevel } from '../mockFeed';
import { sourceToneFor } from '../mockFeed';
import { uiBridge } from '../uiBridge';
import {
  createActionButton,
  createBlock,
  createPanelHead,
  createStatCard,
  createStatusRow,
  h,
  sourceDetail,
} from '../uiKit';
import type { PanelHandle } from './types';

/* ============================================================
 * 安全面板
 *   总体态势徽章 + 火灾 / 呼叫 / 解除三个动作
 *   烟雾、燃气、防火门、应急照明、疏散路线的实时状态列表
 * ============================================================ */

const LIVE_KEYS = ['smoke', 'gas', 'fire_alarm', 'evac_route'];

const LEVEL_TEXT: Record<SafetyLevel, string> = {
  ok: '绿 · 正常',
  warn: '黄 · 预警',
  danger: '红 · 故障报警',
};

export function createSafetyPanel(): PanelHandle {
  const root = h('div', 'ui-panel');
  root.dataset.panel = 'safety';

  const head = createPanelHead('安全设备态势', '烟雾 / 燃气 / 防火门 / 疏散路线');
  root.appendChild(head.el);

  const overall = h('div', 'ui-overall');
  overall.dataset.level = 'ok';
  const overallChip = h('span', 'ui-overall-chip');
  const overallDot = h('i');
  overallDot.setAttribute('aria-hidden', 'true');
  const overallText = h('b', undefined, LEVEL_TEXT.ok);
  overallChip.append(overallDot, overallText);
  const overallDesc = h('p', 'ui-overall-text', '正在读取安全设备状态……');
  overall.append(overallChip, overallDesc);
  root.appendChild(overall);

  const actions = h('div', 'ui-act-row');
  actions.append(
    createActionButton('火灾报警与疏散', 'danger', () => uiBridge.triggerModule('safety', 'fire')),
    createActionButton('一键呼叫', 'warn', () => uiBridge.triggerModule('safety', 'call')),
    createActionButton('解除警报', 'ghost', () => uiBridge.triggerModule('safety', 'reset')),
  );
  root.appendChild(actions);

  const stats = h('div', 'ui-stat-grid');
  const smokeCard = createStatCard('烟雾浓度', '%obs/m', '阈值 0.80');
  const gasCard = createStatCard('燃气浓度', '%LEL', '阈值 20');
  const alarmCard = createStatCard('火灾报警', '', '声光报警器');
  const evacCard = createStatCard('疏散路线', '', '西侧楼梯间');
  stats.append(smokeCard.el, gasCard.el, alarmCard.el, evacCard.el);
  root.appendChild(stats);

  const devices = createBlock('设备联动状态', '点击可拾取场景中的对应构件');
  const rows = [
    createStatusRow('烟雾探测器'),
    createStatusRow('燃气阀门'),
    createStatusRow('防火门'),
    createStatusRow('应急照明'),
    createStatusRow('疏散路线'),
  ];
  rows.forEach((row) => devices.body.appendChild(row.el));
  root.appendChild(devices.el);

  root.appendChild(
    h(
      'p',
      'ui-panel-note',
      '演示按钮通过 uiBridge.triggerModule 发出已登记的 interaction:trigger；3/4 号模块实现 onAction 后即可直接响应，未接入期间由本地 Mock 给出联动反馈。',
    ),
  );

  return {
    id: 'safety',
    el: root,
    update(feed: FeedSnapshot) {
      const safety = feed.safety;
      overall.dataset.level = safety.level;
      overallText.textContent = LEVEL_TEXT[safety.level];
      overallDesc.textContent = safety.summary;

      const smoke = feed.metrics.smoke;
      const gas = feed.metrics.gas;
      const alarm = feed.metrics.fire_alarm;
      const evac = feed.metrics.evac_route;

      smokeCard.set(smoke.value.toFixed(2), safety.level === 'danger' ? 'danger' : 'ok');
      smokeCard.setSource(smoke.source);
      gasCard.set(gas.value.toFixed(1), gas.value >= 10 ? 'warn' : 'ok');
      gasCard.setSource(gas.source);
      alarmCard.set(alarm.value > 0 ? '已触发' : '正常', alarm.value > 0 ? 'danger' : 'ok', alarm.unit);
      alarmCard.setSource(alarm.source);
      evacCard.set(evac.value > 0 ? '已点亮' : '未启用', evac.value > 0 ? 'warn' : 'idle', evac.unit);
      evacCard.setSource(evac.source);

      safety.devices.forEach((device, index) => {
        rows[index]?.set(device.status, device.level);
      });

      head.badge.set(sourceToneFor(LIVE_KEYS, feed.metrics), sourceDetail(LIVE_KEYS, feed.metrics));
    },
    activate() {
      /* 无图表，无需 resize */
    },
    deactivate() {
      /* no-op */
    },
    dispose() {
      root.remove();
    },
  };
}