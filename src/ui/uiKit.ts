import type { DataSource, MetricSample, SourceTone } from './mockFeed';

/* ============================================================
 * 岗位 5 · 面板 DOM 小工具
 *
 * 只负责创建 DOM 与最小状态更新，不订阅事件、不碰总线。
 * 四个业务面板和两张 ECharts 图表共用，避免重复手写 innerHTML。
 * ============================================================ */

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ------------------------------------------------------------
 * 数据源徽章：模拟数据 / 实时联动 / 混合
 * ------------------------------------------------------------ */

export interface SourceBadgeHandle {
  el: HTMLElement;
  set(tone: SourceTone, detail?: string): void;
}

export function createSourceBadge(initial: SourceTone = 'mock'): SourceBadgeHandle {
  const el = h('span', 'ui-source-chip');
  el.dataset.source = initial;
  const dot = h('i');
  dot.setAttribute('aria-hidden', 'true');
  const text = h('span', 'ui-source-text', initial === 'mock' ? '模拟数据' : '实时联动');
  el.append(dot, text);

  return {
    el,
    set(tone, detail) {
      el.dataset.source = tone;
      text.textContent =
        tone === 'live' ? '实时联动' : tone === 'mixed' ? '模拟 + 实时' : '模拟数据';
      if (detail) el.title = detail;
      else el.removeAttribute('title');
    },
  };
}

/** 数据源徽章的说明文案：告诉演示者哪些 key 已经由真实模块接管 */
export function sourceDetail(
  keys: string[],
  metrics: Record<string, MetricSample>,
): string {
  const live = keys.filter((key) => metrics[key]?.source === 'live');
  if (live.length === 0) return `当前全部为 Mock 模拟数据（${keys.join(', ')}）`;
  if (live.length === keys.length) return `全部指标来自 metrics:update 实时联动（${live.join(', ')}）`;
  const mock = keys.filter((key) => metrics[key]?.source !== 'live');
  return `实时：${live.join(', ')}；仍为模拟：${mock.join(', ')}`;
}

/* ------------------------------------------------------------
 * 数值卡片
 * ------------------------------------------------------------ */

export type StatTone = 'accent' | 'ok' | 'warn' | 'danger' | 'idle';

export interface StatCardHandle {
  el: HTMLElement;
  set(value: string, tone?: StatTone, suffix?: string): void;
  setSource(source: DataSource): void;
  setHint(text: string): void;
}

export function createStatCard(
  label: string,
  unit: string,
  hint?: string,
): StatCardHandle {
  const el = h('div', 'ui-stat');
  const top = h('div', 'ui-stat-top');
  const labelEl = h('span', 'ui-stat-label', label);
  const sourceEl = h('span', 'ui-stat-src');
  sourceEl.dataset.source = 'mock';
  sourceEl.textContent = '模拟';
  top.append(labelEl, sourceEl);

  const valueRow = h('div', 'ui-stat-value');
  const valueEl = h('b', undefined, '--');
  const unitEl = h('em', undefined, unit);
  valueRow.append(valueEl, unitEl);

  const hintEl = h('div', 'ui-stat-hint', hint ?? '');
  hintEl.hidden = !hint;

  el.append(top, valueRow, hintEl);

  return {
    el,
    set(value, tone = 'accent', suffix) {
      valueEl.textContent = value;
      el.dataset.tone = tone;
      if (suffix !== undefined) unitEl.textContent = suffix;
    },
    setSource(source) {
      sourceEl.dataset.source = source;
      sourceEl.textContent = source === 'live' ? '实时' : '模拟';
    },
    setHint(text) {
      hintEl.textContent = text;
      hintEl.hidden = !text;
    },
  };
}

/* ------------------------------------------------------------
 * 开关行
 * ------------------------------------------------------------ */

export interface ToggleHandle {
  el: HTMLElement;
  set(on: boolean): void;
}

export function createToggle(
  label: string,
  hint: string,
  initial: boolean,
  onChange: (on: boolean) => void,
): ToggleHandle {
  const el = h('label', 'ui-toggle');
  const copy = h('span', 'ui-toggle-copy');
  copy.append(h('b', undefined, label), h('small', undefined, hint));

  const input = h('input', 'ui-switch');
  input.type = 'checkbox';
  input.checked = initial;
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-label', label);

  el.append(copy, input);
  input.addEventListener('change', () => onChange(input.checked));

  return {
    el,
    set(on) {
      input.checked = on;
    },
  };
}

/* ------------------------------------------------------------
 * 分段选择（天气 / 场景模式）
 * ------------------------------------------------------------ */

export interface SegmentItem {
  value: string;
  label: string;
}

export interface SegmentHandle {
  el: HTMLElement;
  set(value: string): void;
}

export function createSegment(
  ariaLabel: string,
  items: SegmentItem[],
  active: string,
  onSelect: (value: string) => void,
): SegmentHandle {
  const el = h('div', 'ui-seg ui-panel-seg');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', ariaLabel);

  const buttons = items.map((item) => {
    const btn = h('button', undefined, item.label);
    btn.type = 'button';
    btn.dataset.value = item.value;
    btn.setAttribute('aria-pressed', String(item.value === active));
    if (item.value === active) btn.classList.add('is-active');
    btn.addEventListener('click', () => onSelect(item.value));
    el.appendChild(btn);
    return btn;
  });

  return {
    el,
    set(value) {
      buttons.forEach((btn) => {
        const on = btn.dataset.value === value;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    },
  };
}

/* ------------------------------------------------------------
 * 分块与状态行
 * ------------------------------------------------------------ */

export interface BlockHandle {
  el: HTMLElement;
  body: HTMLElement;
}

export function createBlock(title: string, hint?: string): BlockHandle {
  const el = h('section', 'ui-block');
  const head = h('div', 'ui-block-head');
  head.appendChild(h('span', undefined, title));
  if (hint) head.appendChild(h('small', undefined, hint));
  const body = h('div', 'ui-block-body');
  el.append(head, body);
  return { el, body };
}

export interface StatusRowHandle {
  el: HTMLElement;
  set(status: string, level?: 'ok' | 'warn' | 'danger'): void;
}

export function createStatusRow(label: string): StatusRowHandle {
  const el = h('div', 'ui-status-row');
  el.dataset.level = 'ok';
  const dot = h('i', 'ui-status-dot');
  dot.setAttribute('aria-hidden', 'true');
  const name = h('span', 'ui-status-name', label);
  const value = h('span', 'ui-status-value', '--');
  el.append(dot, name, value);

  return {
    el,
    set(status, level = 'ok') {
      value.textContent = status;
      el.dataset.level = level;
    },
  };
}

/* ------------------------------------------------------------
 * 动作按钮
 * ------------------------------------------------------------ */

export type ActionKind = 'primary' | 'danger' | 'warn' | 'ghost';

export function createActionButton(
  label: string,
  kind: ActionKind,
  onClick: () => void,
): HTMLButtonElement {
  const btn = h('button', 'ui-act', label);
  btn.type = 'button';
  btn.dataset.kind = kind;
  btn.addEventListener('click', onClick);
  return btn;
}

/* ------------------------------------------------------------
 * 面板头部（标题 + 数据源徽章）
 * ------------------------------------------------------------ */

export interface PanelHeadHandle {
  el: HTMLElement;
  badge: SourceBadgeHandle;
}

export function createPanelHead(title: string, hint: string): PanelHeadHandle {
  const el = h('div', 'ui-panel-head');
  const copy = h('div', 'ui-panel-title');
  copy.append(h('strong', undefined, title), h('small', undefined, hint));
  const badge = createSourceBadge();
  el.append(copy, badge.el);
  return { el, badge };
}