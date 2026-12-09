import './ui.css';

import { bus } from '../core/EventBus';
import type {
  PerfStats,
  PresetView,
  QualityLevel,
  SceneManifest,
  SceneMode,
  SectionLevel,
} from '../core/types';
import { configureUiBridge, uiBridge, type UiModuleKey } from './uiBridge';

/* ============================================================
 * 岗位 5 · 阶段一 UI 骨架
 *
 * 设计约束（必须保持）：
 *   1. #ui-root 整体 pointer-events: none，只有按钮/卡片/面板单独开启
 *      pointer-events: auto，保证 3D 画布的拖拽旋转与射线拾取不被挡住。
 *   2. main.ts 的调用方式不变：
 *        setLoading(visible, text?)
 *        createHud(handlers, { fallback }) → { setFpvActive, setSectionActive, setModeActive }
 *   3. 只 import 'three'、'../core/types'、'../core/EventBus'（经 uiBridge 转发）。
 *      不碰 core / scene / interactions 的实现文件。
 *   4. 事件消费集中在本文件；UI 发出的指令集中在 uiBridge.ts。
 * ============================================================ */

export interface HudHandlers {
  onPreset: (name: string) => void;
  onSection: (level: SectionLevel) => void;
  onFpv: (on: boolean) => void;
  onMode: (mode: SceneMode) => void;
  onSunElevation: (deg: number) => void;
  onSunDrag: (active: boolean) => void;
  onQuality: (quality: QualityLevel) => void;
}

export interface Hud {
  setFpvActive(active: boolean): void;
  setSectionActive(level: SectionLevel): void;
  setModeActive(mode: SceneMode): void;
}

/* ------------------------------------------------------------
 * 文案与元数据（视点名称不写死，全部来自 manifest.presets）
 * ------------------------------------------------------------ */

const SECTION_OPTIONS: Array<{ level: SectionLevel; label: string; hint: string }> = [
  { level: 'full', label: '完整', hint: '显示屋顶与全部外墙' },
  { level: 'no-roof', label: '隐藏屋顶', hint: '切掉屋顶观察室内布局' },
  { level: 'no-wall', label: '隐藏南墙', hint: '同时隐藏屋顶与南墙' },
];

const MODE_OPTIONS: Array<{ mode: SceneMode; label: string }> = [
  { mode: 'home', label: '回家' },
  { mode: 'movie', label: '观影' },
  { mode: 'sleep', label: '睡眠' },
  { mode: 'away', label: '离家' },
];

interface TabMeta {
  key: UiModuleKey;
  label: string;
  title: string;
  desc: string;
  chart: string;
  kpis: string[];
  icon: string;
}

const TAB_META: TabMeta[] = [
  {
    key: 'safety',
    label: '安全',
    title: '安全监测',
    desc: '烟雾、燃气、报警与疏散路径的实时态势。',
    chart: '安全告警趋势',
    kpis: ['烟雾浓度', '燃气泄漏', '报警状态', '疏散路径'],
    icon:
      '<path d="M12 3 5 6v5c0 4.4 3 8.1 7 9 4-.9 7-4.6 7-9V6l-7-3Z"/>' +
      '<path d="m9 12 2 2 4-4"/>',
  },
  {
    key: 'comfort',
    label: '舒适',
    title: '舒适度',
    desc: '温度、湿度、CO₂ 与采光的居住体验曲线。',
    chart: '室内环境曲线',
    kpis: ['室内温度', '相对湿度', 'CO₂ 浓度', '采光指数'],
    icon:
      '<path d="M4 8h11a3 3 0 1 0-3-3"/>' +
      '<path d="M4 12h15a3 3 0 1 1-3 3"/>' +
      '<path d="M4 16h8"/>',
  },
  {
    key: 'green',
    label: '绿色',
    title: '绿色低碳',
    desc: '实时功率、能耗、光伏发电与碳排放核算。',
    chart: '能耗与光伏曲线',
    kpis: ['实时功率', '今日能耗', '光伏发电', '碳排放'],
    icon:
      '<path d="M20 4C11 4 4 9 4 17c0 1 .1 2 .3 3 8-1 15-6 15.7-16Z"/>' +
      '<path d="M4.5 20C8 15 12 11 18 7"/>',
  },
  {
    key: 'smart',
    label: '智慧',
    title: '智慧联动',
    desc: '回家 / 观影 / 睡眠 / 离家的设备联动与自动化。',
    chart: '设备联动时序',
    kpis: ['在线设备', '当前场景', '自动化规则', '响应时延'],
    icon:
      '<rect x="7" y="7" width="10" height="10" rx="2"/>' +
      '<rect x="4" y="4" width="16" height="16" rx="4"/>' +
      '<path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2"/>',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  furniture: '家具',
  structure: '结构',
  equipment: '设备',
  appliance: '电器',
  lighting: '照明',
  material: '材质',
  decor: '软装',
  character: '角色',
  environment: '环境',
  safety: '安全',
};

const PICK_META_SKIP = new Set([
  'label',
  'category',
  'pickable',
  'status',
  'castshadow',
  'receiveshadow',
]);

const SVG_NS = 'http://www.w3.org/2000/svg';

/* ------------------------------------------------------------
 * 模块级 UI 状态：在 createHud 之前到达的事件先缓存
 * ------------------------------------------------------------ */

interface UiState {
  loadingVisible: boolean;
  hasProgress: boolean;
  progress: number;
  manifest: SceneManifest | null;
  presets: PresetView[];
  activePreset: string | null;
  section: SectionLevel;
  mode: SceneMode;
  fpv: boolean;
  perf: PerfStats | null;
  pick: { name: string; userData: Record<string, unknown> } | null;
  activeTab: UiModuleKey;
  drawerOpen: boolean;
  perfExpanded: boolean;
  quality: QualityLevel;
  pointer: { x: number; y: number; seen: boolean };
}

const state: UiState = {
  loadingVisible: true,
  hasProgress: false,
  progress: 0,
  manifest: null,
  presets: [],
  activePreset: null,
  section: 'full',
  mode: 'home',
  fpv: false,
  perf: null,
  pick: null,
  activeTab: 'safety',
  drawerOpen: false,
  perfExpanded: true,
  quality:
    new URLSearchParams(location.search).get('quality') === 'low' ? 'low' : 'high',
  pointer: { x: 0, y: 0, seen: false },
};

let uiRoot: HTMLElement | null = null;
let refs: HudRefs | null = null;
let loadingRefs: LoadingRefs | null = null;
let hideTimer: number | undefined;
let pointerBound = false;

interface LoadingRefs {
  el: HTMLElement;
  text: HTMLElement;
  bar: HTMLElement;
  percent: HTMLElement;
  file: HTMLElement;
}

interface HudRefs {
  sectionGroup: HTMLElement;
  sectionButtons: HTMLButtonElement[];
  sectionBadge: HTMLElement;
  sectionBadgeText: HTMLElement;
  modeGroup: HTMLElement;
  modeButtons: HTMLButtonElement[];
  fpvButton: HTMLButtonElement;
  fpvLabel: HTMLElement;
  fallbackBadge: HTMLElement;
  perf: HTMLElement;
  perfToggle: HTMLButtonElement;
  perfFps: HTMLElement;
  perfLow: HTMLElement;
  perfCalls: HTMLElement;
  perfTris: HTMLElement;
  presetList: HTMLElement;
  drawer: HTMLElement;
  drawerToggle: HTMLButtonElement;
  drawerClose: HTMLButtonElement;
  tabBody: HTMLElement;
  tabButtons: HTMLButtonElement[];
  tabIcon: HTMLElement;
  tabTitle: HTMLElement;
  tabDesc: HTMLElement;
  kpiGrid: HTMLElement;
  chartTitle: HTMLElement;
  sun: HTMLInputElement;
  sunVal: HTMLElement;
  qualityGroup: HTMLElement;
  qualityButtons: HTMLButtonElement[];
  pick: HTMLElement;
  pickCat: HTMLElement;
  pickBadge: HTMLElement;
  pickTitle: HTMLElement;
  pickName: HTMLElement;
  pickMeta: HTMLElement;
  pickClose: HTMLButtonElement;
}

/* ------------------------------------------------------------
 * 基础工具
 * ------------------------------------------------------------ */

function ensureRoot(): HTMLElement {
  if (uiRoot?.isConnected) return uiRoot;
  const found = document.getElementById('ui-root');
  if (found) {
    uiRoot = found;
    return found;
  }
  const el = document.createElement('div');
  el.id = 'ui-root';
  el.className = 'ui-root';
  (document.getElementById('app') ?? document.body).appendChild(el);
  uiRoot = el;
  return el;
}

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`[ui] 缺少节点 #${id}`);
  return el as T;
}

function setText(el: HTMLElement, text: string): void {
  el.textContent = text;
}

function basename(url: string): string {
  try {
    const path = new URL(url, location.href).pathname;
    return decodeURIComponent(path.split('/').pop() || url);
  } catch {
    return url;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/* ------------------------------------------------------------
 * 加载遮罩：必须在 createHud 之前就能工作
 * ------------------------------------------------------------ */

function ensureLoading(): LoadingRefs {
  if (loadingRefs) return loadingRefs;
  const root = ensureRoot();
  const el = document.createElement('div');
  el.id = 'ui-loading';
  el.className = 'ui-loading';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `
    <div class="ui-loading-card">
      <div class="ui-loading-logo" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 10.5 12 3l9 7.5"/>
          <path d="M5.5 9.5V21h13V9.5"/>
          <path d="M9.5 21v-6h5v6"/>
        </svg>
      </div>
      <h1>好房子<span>三维可视化系统</span></h1>
      <p class="ui-loading-text" id="ui-loading-text">正在初始化……</p>
      <div class="ui-loading-track">
        <div class="ui-loading-bar" id="ui-loading-bar"></div>
      </div>
      <div class="ui-loading-meta">
        <span id="ui-loading-percent">0%</span>
        <span id="ui-loading-file">等待资源……</span>
      </div>
    </div>
    <p class="ui-loading-tip">拖拽旋转 · 滚轮缩放 · 点击构件查看信息 · 空格进入第一人称</p>
  `;
  root.appendChild(el);

  const bar = requireElement<HTMLElement>('ui-loading-bar');
  bar.classList.add('is-indeterminate');

  loadingRefs = {
    el,
    text: requireElement<HTMLElement>('ui-loading-text'),
    bar,
    percent: requireElement<HTMLElement>('ui-loading-percent'),
    file: requireElement<HTMLElement>('ui-loading-file'),
  };
  return loadingRefs;
}

function paintProgress(): void {
  if (!loadingRefs) return;
  const pct = Math.round(clamp(state.progress, 0, 1) * 100);
  loadingRefs.bar.style.width = `${pct}%`;
  loadingRefs.percent.textContent = `${pct}%`;
}

/** 对外 API，保持 main.ts 的调用方式不变 */
export function setLoading(visible: boolean, text?: string): void {
  const l = ensureLoading();
  state.loadingVisible = visible;
  if (text) setText(l.text, text);

  if (visible) {
    if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    hideTimer = undefined;
    l.el.classList.remove('is-hidden', 'is-done');
    l.el.setAttribute('aria-hidden', 'false');
    l.el.setAttribute('aria-busy', 'true');
    if (!state.hasProgress) {
      l.bar.classList.add('is-indeterminate');
      l.percent.textContent = '—';
      l.file.textContent = '准备资源……';
    }
    return;
  }

  l.el.setAttribute('aria-busy', 'false');
  l.bar.classList.remove('is-indeterminate');
  state.progress = 1;
  paintProgress();
  l.file.textContent = '场景已就绪';
  setText(l.text, text ?? '场景已就绪，正在进入……');
  l.el.classList.add('is-done');

  if (hideTimer !== undefined) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    l.el.classList.add('is-hidden');
    l.el.setAttribute('aria-hidden', 'true');
    hideTimer = undefined;
  }, 480);
}

function onAssetProgress(url: string, loaded: number, total: number): void {
  state.hasProgress = true;
  if (total > 0) state.progress = clamp(loaded / total, 0, 1);

  const l = ensureLoading();
  l.bar.classList.remove('is-indeterminate');
  paintProgress();
  l.file.textContent = total > 0
    ? `${basename(url)} · ${Math.min(loaded, total)}/${total} 项`
    : basename(url);
}

/* ------------------------------------------------------------
 * 事件总线订阅（core → UI）
 * ------------------------------------------------------------ */

bus.on('asset:progress', ({ url, loaded, total }) => {
  onAssetProgress(url, loaded, total);
});

bus.on('scene:ready', ({ manifest }) => {
  state.manifest = manifest;
  state.presets = manifest.presets ?? [];
  renderPresets();
  if (state.loadingVisible) setLoading(false);
});

bus.on('section:set', ({ level }) => {
  setSectionActive(level);
});

bus.on('perf:stats', (stats) => {
  state.perf = stats;
  renderPerf();
});

bus.on('pick:object', ({ name, userData }) => {
  if (name) {
    state.pick = { name, userData };
    showPick(name, userData);
  } else {
    state.pick = null;
    hidePick();
  }
});

bus.on('mode:set', ({ mode }) => {
  setModeActive(mode);
});

bus.on('camera:preset', ({ name }) => {
  setPresetActive(name);
});

/* 记录最后一次指针位置：pick:object 的 payload 不带坐标，用它把浮窗放到点击处 */
function bindPointerTracking(): void {
  if (pointerBound) return;
  pointerBound = true;
  const track = (e: PointerEvent): void => {
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.seen = true;
  };
  window.addEventListener('pointermove', track, { passive: true });
  window.addEventListener('pointerdown', track, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    hidePick();
    if (state.drawerOpen) setDrawerOpen(false);
  });
}

/* ------------------------------------------------------------
 * 状态渲染（refs 为空时只更新 state，等 createHud 后补渲染）
 * ------------------------------------------------------------ */

function setSectionActive(level: SectionLevel): void {
  state.section = level;
  const meta = SECTION_OPTIONS.find((item) => item.level === level);
  const label = meta?.label ?? '完整';
  if (!refs) return;
  refs.sectionButtons.forEach((btn) => {
    const active = btn.dataset.level === level;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  refs.sectionBadge.dataset.level = level;
  setText(refs.sectionBadgeText, label);
}

function setModeActive(mode: SceneMode): void {
  state.mode = mode;
  if (!refs) return;
  refs.modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setFpvActive(active: boolean): void {
  state.fpv = active;
  if (!refs) return;
  refs.fpvButton.classList.toggle('is-active', active);
  refs.fpvButton.setAttribute('aria-pressed', String(active));
  setText(refs.fpvLabel, active ? '退出漫游' : '第一人称');
}

function setQualityActive(quality: QualityLevel): void {
  state.quality = quality;
  if (!refs) return;
  refs.qualityButtons.forEach((btn) => {
    const active = btn.dataset.quality === quality;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setPresetActive(name: string): void {
  state.activePreset = name;
  if (!refs) return;
  refs.presetList.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
    const active = btn.dataset.preset === name;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function renderPresets(): void {
  if (!refs) return;
  const list = refs.presetList;
  list.innerHTML = '';

  if (state.presets.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'ui-preset-empty';
    empty.textContent = '等待 manifest.presets……';
    list.appendChild(empty);
    return;
  }

  const names = new Set(state.presets.map((p) => p.name));
  if (!state.activePreset || !names.has(state.activePreset)) {
    state.activePreset = state.presets[0].name;
  }

  state.presets.forEach((preset, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ui-preset-btn';
    btn.dataset.preset = preset.name;
    btn.title = `${preset.name} · 相机 [${preset.pos.join(', ')}] → 目标 [${preset.target.join(', ')}]`;
    btn.setAttribute('aria-pressed', String(preset.name === state.activePreset));

    const num = document.createElement('span');
    num.className = 'ui-preset-num';
    num.textContent = String(index + 1).padStart(2, '0');

    const label = document.createElement('span');
    label.className = 'ui-preset-name';
    label.textContent = preset.name;

    btn.append(num, label);
    if (preset.name === state.activePreset) btn.classList.add('is-active');
    list.appendChild(btn);
  });
}

function renderPerf(): void {
  if (!refs) return;
  const perf = state.perf;
  if (!perf) return;

  const fpsText = perf.fps > 0 ? perf.fps.toFixed(1) : '--';
  const lowText = perf.low1 > 0 ? perf.low1.toFixed(1) : '--';
  const tone = perf.fps <= 0 ? 'idle' : perf.fps < 25 ? 'bad' : perf.fps < 50 ? 'warn' : 'ok';

  refs.perf.dataset.tone = tone;
  setText(refs.perfFps, fpsText);
  setText(refs.perfLow, lowText);
  setText(refs.perfCalls, perf.calls.toLocaleString('en-US'));
  setText(refs.perfTris, perf.triangles.toLocaleString('en-US'));
}

function renderTab(tab: UiModuleKey): void {
  const meta = TAB_META.find((item) => item.key === tab) ?? TAB_META[0];
  state.activeTab = meta.key;
  if (!refs) return;

  refs.tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === meta.key;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
  });

  refs.tabBody.dataset.tab = meta.key;
  setText(refs.tabTitle, meta.title);
  setText(refs.tabDesc, meta.desc);
  setText(refs.chartTitle, meta.chart);

  const icon = document.createElementNS(SVG_NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.6');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.innerHTML = meta.icon;
  refs.tabIcon.innerHTML = '';
  refs.tabIcon.appendChild(icon);

  refs.kpiGrid.innerHTML = '';
  meta.kpis.forEach((name) => {
    const card = document.createElement('div');
    card.className = 'ui-kpi';
    const label = document.createElement('div');
    label.className = 'ui-kpi-label';
    label.textContent = name;
    const skeleton = document.createElement('div');
    skeleton.className = 'ui-kpi-skeleton';
    card.append(label, skeleton);
    refs?.kpiGrid.appendChild(card);
  });
}

/* ------------------------------------------------------------
 * 构件信息浮窗
 * ------------------------------------------------------------ */

function categoryLabel(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0) return '构件';
  return CATEGORY_LABELS[raw.toLowerCase()] ?? raw;
}

function statusInfo(userData: Record<string, unknown>): { text: string; tone: string } {
  const raw = userData.status;
  if (typeof raw === 'string' && raw.trim()) {
    const tone = /报警|异常|危险|故障|error|danger/i.test(raw)
      ? 'danger'
      : /正常|在线|良好|ok|good/i.test(raw)
        ? 'ok'
        : 'info';
    return { text: raw, tone };
  }
  if (userData.pickable === true) return { text: '可交互', tone: 'info' };
  return { text: '展示构件', tone: 'idle' };
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
      : String(value);
  }
  if (Array.isArray(value)) return value.map((item) => formatValue(item)).join(' · ');
  if (typeof value === 'object') return '';
  return String(value);
}

function positionPick(): void {
  if (!refs) return;
  const card = refs.pick;
  const rect = card.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 16;
  const gap = 18;

  const origin = state.pointer.seen
    ? state.pointer
    : { x: vw * 0.5, y: vh * 0.5, seen: true };

  let left = origin.x + gap;
  let top = origin.y + gap;
  if (left + rect.width + pad > vw) left = origin.x - rect.width - gap;
  if (top + rect.height + pad > vh) top = origin.y - rect.height - gap;

  card.style.left = `${clamp(left, pad, Math.max(pad, vw - rect.width - pad))}px`;
  card.style.top = `${clamp(top, pad, Math.max(pad, vh - rect.height - pad))}px`;
}

function showPick(name: string, userData: Record<string, unknown>): void {
  if (!refs) return;
  const label = typeof userData.label === 'string' && userData.label ? userData.label : name;
  const status = statusInfo(userData);

  setText(refs.pickCat, categoryLabel(userData.category));
  setText(refs.pickBadge, status.text);
  refs.pickBadge.dataset.tone = status.tone;
  setText(refs.pickTitle, label);
  setText(refs.pickName, name);

  refs.pickMeta.innerHTML = '';
  const rows = Object.entries(userData)
    .filter(([key, value]) => !PICK_META_SKIP.has(key.toLowerCase()) && formatValue(value))
    .slice(0, 4);

  rows.forEach(([key, value]) => {
    const row = document.createElement('div');
    row.className = 'ui-pick-meta-row';
    const k = document.createElement('span');
    k.textContent = key;
    const v = document.createElement('span');
    v.textContent = formatValue(value);
    row.append(k, v);
    refs?.pickMeta.appendChild(row);
  });
  refs.pickMeta.hidden = rows.length === 0;

  refs.pick.classList.add('is-visible');
  refs.pick.setAttribute('aria-hidden', 'false');
  positionPick();
}

function hidePick(): void {
  if (!refs) return;
  refs.pick.classList.remove('is-visible');
  refs.pick.setAttribute('aria-hidden', 'true');
}

/* ------------------------------------------------------------
 * 右侧抽屉
 * ------------------------------------------------------------ */

function setDrawerOpen(open: boolean): void {
  state.drawerOpen = open;
  ensureRoot().classList.toggle('is-drawer-open', open);
  if (!refs) return;
  refs.drawer.classList.toggle('is-open', open);
  refs.drawer.setAttribute('aria-hidden', String(!open));
  refs.drawerToggle.setAttribute('aria-expanded', String(open));
}

/* ------------------------------------------------------------
 * 外壳 HTML
 * ------------------------------------------------------------ */

function buildSectionButtons(): string {
  return SECTION_OPTIONS.map(
    (item) =>
      `<button type="button" data-level="${item.level}" title="${item.hint}" ` +
      `aria-pressed="false">${item.label}</button>`,
  ).join('');
}

function buildModeButtons(): string {
  return MODE_OPTIONS.map(
    (item) =>
      `<button type="button" data-mode="${item.mode}" ` +
      `aria-pressed="false">${item.label}</button>`,
  ).join('');
}

function buildTabs(): string {
  return TAB_META.map(
    (tab) =>
      `<button type="button" class="ui-tab" data-tab="${tab.key}" role="tab" ` +
      `aria-selected="false" tabindex="-1">` +
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ` +
      `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tab.icon}</svg>` +
      `<span>${tab.label}</span></button>`,
  ).join('');
}

function buildChartBars(): string {
  return '<i></i>'.repeat(11);
}

function buildShellHtml(): string {
  return `
    <header class="ui-topbar ui-glass" id="ui-topbar">
      <div class="ui-brand" aria-label="好房子三维可视化">
        <span class="ui-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 10.5 12 3l9 7.5"/>
            <path d="M5.5 9.5V21h13V9.5"/>
            <path d="M9.5 21v-6h5v6"/>
          </svg>
        </span>
        <span class="ui-brand-text"><strong>好房子</strong><span>三维可视化</span></span>
      </div>
      <span class="ui-fallback" id="ui-fallback" hidden>占位场景</span>

      <div class="ui-status-group">
        <span class="ui-group-label">剖面</span>
        <div class="ui-seg" id="ui-section-group" role="group" aria-label="剖面层级">
          ${buildSectionButtons()}
        </div>
        <span class="ui-section-badge" id="ui-section-badge" data-level="full">
          <i aria-hidden="true"></i><span id="ui-section-badge-text">完整</span>
        </span>
      </div>

      <div class="ui-status-group ui-mode-group">
        <span class="ui-group-label">模式</span>
        <div class="ui-seg" id="ui-mode-group" role="group" aria-label="场景模式">
          ${buildModeButtons()}
        </div>
      </div>

      <button type="button" class="ui-top-action" id="ui-fpv" aria-pressed="false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
          stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/>
          <circle cx="12" cy="12" r="2.5"/>
        </svg>
        <span class="ui-action-label" id="ui-fpv-label">第一人称</span>
      </button>
    </header>

    <section class="ui-perf ui-glass" id="ui-perf" data-tone="idle" aria-label="性能监控">
      <button type="button" class="ui-perf-head" id="ui-perf-toggle" aria-expanded="true"
        aria-controls="ui-perf-body">
        <span class="ui-perf-dot" aria-hidden="true"></span>
        <span class="ui-perf-fps" id="ui-perf-fps">--</span>
        <span class="ui-perf-unit">FPS</span>
        <svg class="ui-perf-chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor"
            stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <div class="ui-perf-body" id="ui-perf-body">
        <div class="ui-perf-row"><span>1% low</span><b id="ui-perf-low">--</b></div>
        <div class="ui-perf-row"><span>draw calls</span><b id="ui-perf-calls">--</b></div>
        <div class="ui-perf-row"><span>triangles</span><b id="ui-perf-tris">--</b></div>
      </div>
    </section>

    <button type="button" class="ui-drawer-toggle ui-glass" id="ui-drawer-toggle"
      aria-expanded="false" aria-controls="ui-drawer">
      <span class="ui-drawer-toggle-dot" aria-hidden="true"></span>
      <span>数据面板</span>
    </button>

    <aside class="ui-drawer ui-glass" id="ui-drawer" aria-label="数据面板"
      aria-hidden="true">
      <header class="ui-drawer-head">
        <div>
          <span class="ui-drawer-eyebrow">DATA LAYER</span>
          <h2>好房子 · 数据面板</h2>
        </div>
        <button type="button" class="ui-icon-btn" id="ui-drawer-close" aria-label="关闭数据面板">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"
            fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
        </button>
      </header>

      <nav class="ui-tabs" role="tablist" aria-label="数据分类" id="ui-tabs">
        ${buildTabs()}
      </nav>

      <div class="ui-tab-body" id="ui-tab-body" data-tab="safety" role="tabpanel">
        <div class="ui-tab-hero">
          <div class="ui-tab-icon" id="ui-tab-icon" aria-hidden="true"></div>
          <div class="ui-tab-copy">
            <h3 id="ui-tab-title">安全监测</h3>
            <p id="ui-tab-desc">烟雾、燃气、报警与疏散路径的实时态势。</p>
          </div>
          <span class="ui-phase-chip">阶段二</span>
        </div>

        <div class="ui-kpi-grid" id="ui-kpi-grid"></div>

        <div class="ui-chart-placeholder" aria-hidden="true">
          <div class="ui-chart-bars">${buildChartBars()}</div>
          <strong>ECharts 图表位</strong>
          <span id="ui-chart-title">安全告警趋势</span>
          <span class="ui-chart-note">阶段二订阅 metrics:update 后填充真实数据</span>
        </div>

        <p class="ui-tab-note">
          当前为阶段一骨架：四个 Tab 与抽屉开合已可用，指标卡和图表将在阶段二接入
          <code>metrics:update</code> 与 ECharts。
        </p>
      </div>

      <footer class="ui-drawer-foot">
        <div class="ui-foot-row">
          <span class="ui-foot-label">太阳高度角 <em id="ui-sun-val">55°</em></span>
          <input id="ui-sun" type="range" min="5" max="85" step="1" value="55"
            aria-label="太阳高度角" />
        </div>
        <div class="ui-foot-row">
          <span class="ui-foot-label">画质</span>
          <div class="ui-seg ui-foot-seg" id="ui-quality-group" role="group" aria-label="画质档位">
            <button type="button" data-quality="high" aria-pressed="false">高清</button>
            <button type="button" data-quality="low" aria-pressed="false">流畅</button>
          </div>
          <span class="ui-foot-hint">演示掉帧时切「流畅」</span>
        </div>
      </footer>
    </aside>

    <nav class="ui-presets ui-glass" id="ui-presets" aria-label="预设视点">
      <span class="ui-presets-label">预设视点</span>
      <div class="ui-preset-list" id="ui-preset-list">
        <span class="ui-preset-empty">等待场景加载……</span>
      </div>
    </nav>

    <div class="ui-pick ui-glass" id="ui-pick" role="dialog" aria-label="构件信息"
      aria-hidden="true">
      <button type="button" class="ui-icon-btn ui-pick-close" id="ui-pick-close"
        aria-label="关闭构件信息">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"
          fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
      </button>
      <div class="ui-pick-top">
        <span class="ui-pick-cat" id="ui-pick-cat">构件</span>
        <span class="ui-pick-badge" id="ui-pick-badge" data-tone="info">可交互</span>
      </div>
      <h3 class="ui-pick-title" id="ui-pick-title">--</h3>
      <p class="ui-pick-name" id="ui-pick-name">--</p>
      <div class="ui-pick-meta" id="ui-pick-meta"></div>
      <p class="ui-pick-hint">点击场景空白处或按 Esc 取消拾取</p>
    </div>
  `;
}

function ensureShell(): HTMLElement {
  const root = ensureRoot();
  let shell = document.getElementById('ui-shell');
  if (!shell) {
    shell = document.createElement('div');
    shell.id = 'ui-shell';
    shell.className = 'ui-shell';
    root.appendChild(shell);
  }
  if (shell.dataset.ready !== '1') {
    shell.innerHTML = buildShellHtml();
    shell.dataset.ready = '1';
  }
  return shell;
}

/* ------------------------------------------------------------
 * 绑定 DOM 事件（只绑定一次）
 * ------------------------------------------------------------ */

function bindShell(): HudRefs {
  ensureShell();
  bindPointerTracking();

  if (refs) return refs;

  const sectionGroup = requireElement<HTMLElement>('ui-section-group');
  const sectionButtons = Array.from(
    sectionGroup.querySelectorAll<HTMLButtonElement>('[data-level]'),
  );
  const sectionBadge = requireElement<HTMLElement>('ui-section-badge');
  const sectionBadgeText = requireElement<HTMLElement>('ui-section-badge-text');
  const modeGroup = requireElement<HTMLElement>('ui-mode-group');
  const modeButtons = Array.from(modeGroup.querySelectorAll<HTMLButtonElement>('[data-mode]'));
  const fpvButton = requireElement<HTMLButtonElement>('ui-fpv');
  const fpvLabel = requireElement<HTMLElement>('ui-fpv-label');
  const fallbackBadge = requireElement<HTMLElement>('ui-fallback');

  const perf = requireElement<HTMLElement>('ui-perf');
  const perfToggle = requireElement<HTMLButtonElement>('ui-perf-toggle');
  const perfFps = requireElement<HTMLElement>('ui-perf-fps');
  const perfLow = requireElement<HTMLElement>('ui-perf-low');
  const perfCalls = requireElement<HTMLElement>('ui-perf-calls');
  const perfTris = requireElement<HTMLElement>('ui-perf-tris');

  const presetList = requireElement<HTMLElement>('ui-preset-list');
  const drawer = requireElement<HTMLElement>('ui-drawer');
  const drawerToggle = requireElement<HTMLButtonElement>('ui-drawer-toggle');
  const drawerClose = requireElement<HTMLButtonElement>('ui-drawer-close');
  const tabBody = requireElement<HTMLElement>('ui-tab-body');
  const tabButtons = Array.from(
    requireElement<HTMLElement>('ui-tabs').querySelectorAll<HTMLButtonElement>('[data-tab]'),
  );
  const tabIcon = requireElement<HTMLElement>('ui-tab-icon');
  const tabTitle = requireElement<HTMLElement>('ui-tab-title');
  const tabDesc = requireElement<HTMLElement>('ui-tab-desc');
  const kpiGrid = requireElement<HTMLElement>('ui-kpi-grid');
  const chartTitle = requireElement<HTMLElement>('ui-chart-title');
  const sun = requireElement<HTMLInputElement>('ui-sun');
  const sunVal = requireElement<HTMLElement>('ui-sun-val');
  const qualityGroup = requireElement<HTMLElement>('ui-quality-group');
  const qualityButtons = Array.from(
    qualityGroup.querySelectorAll<HTMLButtonElement>('[data-quality]'),
  );

  const pick = requireElement<HTMLElement>('ui-pick');
  const pickCat = requireElement<HTMLElement>('ui-pick-cat');
  const pickBadge = requireElement<HTMLElement>('ui-pick-badge');
  const pickTitle = requireElement<HTMLElement>('ui-pick-title');
  const pickName = requireElement<HTMLElement>('ui-pick-name');
  const pickMeta = requireElement<HTMLElement>('ui-pick-meta');
  const pickClose = requireElement<HTMLButtonElement>('ui-pick-close');

  refs = {
    sectionGroup,
    sectionButtons,
    sectionBadge,
    sectionBadgeText,
    modeGroup,
    modeButtons,
    fpvButton,
    fpvLabel,
    fallbackBadge,
    perf,
    perfToggle,
    perfFps,
    perfLow,
    perfCalls,
    perfTris,
    presetList,
    drawer,
    drawerToggle,
    drawerClose,
    tabBody,
    tabButtons,
    tabIcon,
    tabTitle,
    tabDesc,
    kpiGrid,
    chartTitle,
    sun,
    sunVal,
    qualityGroup,
    qualityButtons,
    pick,
    pickCat,
    pickBadge,
    pickTitle,
    pickName,
    pickMeta,
    pickClose,
  };

  /* ---- 剖面切换：本地回调（contract 缺 section:request） ---- */
  sectionGroup.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-level]');
    if (!btn) return;
    const level = btn.dataset.level as SectionLevel | undefined;
    if (!level) return;
    setSectionActive(level);
    uiBridge.requestSection(level);
  });

  /* ---- 场景模式：已登记 mode:set，直接走总线 ---- */
  modeGroup.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]');
    if (!btn) return;
    const mode = btn.dataset.mode as SceneMode | undefined;
    if (!mode) return;
    setModeActive(mode);
    uiBridge.setMode(mode);
  });

  fpvButton.addEventListener('click', () => {
    uiBridge.setFpv(!state.fpv);
  });

  /* ---- 性能 HUD 折叠 ---- */
  perfToggle.addEventListener('click', () => {
    state.perfExpanded = !state.perfExpanded;
    perf.classList.toggle('is-collapsed', !state.perfExpanded);
    perfToggle.setAttribute('aria-expanded', String(state.perfExpanded));
  });

  /* ---- 预设视点：已登记 camera:preset ---- */
  presetList.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset]');
    if (!btn) return;
    const name = btn.dataset.preset;
    if (!name) return;
    setPresetActive(name);
    uiBridge.requestPreset(name);
  });

  /* ---- 抽屉开关与 Tab ---- */
  drawerToggle.addEventListener('click', () => setDrawerOpen(true));
  drawerClose.addEventListener('click', () => setDrawerOpen(false));

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as UiModuleKey | undefined;
      if (tab) renderTab(tab);
    });
  });

  /* ---- 太阳高度角 / 画质：本地回调 ---- */
  sun.addEventListener('pointerdown', () => uiBridge.setSunInteraction(true));
  sun.addEventListener('pointerup', () => uiBridge.setSunInteraction(false));
  sun.addEventListener('pointercancel', () => uiBridge.setSunInteraction(false));
  sun.addEventListener('change', () => uiBridge.setSunInteraction(false));
  sun.addEventListener('blur', () => uiBridge.setSunInteraction(false));
  sun.addEventListener('input', () => {
    const deg = Number(sun.value);
    sunVal.textContent = `${deg}°`;
    uiBridge.setSunElevation(deg);
  });

  qualityGroup.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-quality]');
    if (!btn) return;
    const quality = btn.dataset.quality as QualityLevel | undefined;
    if (!quality) return;
    setQualityActive(quality);
    uiBridge.setQuality(quality);
  });

  pickClose.addEventListener('click', () => {
    state.pick = null;
    hidePick();
  });

  /* ---- 初始状态回填 ---- */
  setSectionActive(state.section);
  setModeActive(state.mode);
  setFpvActive(state.fpv);
  setQualityActive(state.quality);
  renderTab(state.activeTab);
  renderPresets();
  renderPerf();

  if (state.pick) showPick(state.pick.name, state.pick.userData);

  return refs;
}

/* ------------------------------------------------------------
 * 对外工厂：保持 main.ts 的调用签名
 * ------------------------------------------------------------ */

export function createHud(handlers: HudHandlers, opts: { fallback?: boolean } = {}): Hud {
  const r = bindShell();

  configureUiBridge({
    onSection: handlers.onSection,
    onFpv: handlers.onFpv,
    onSunElevation: handlers.onSunElevation,
    onSunDrag: handlers.onSunDrag,
    onQuality: handlers.onQuality,
    onOpenPanel: (tab) => {
      renderTab(tab);
      setDrawerOpen(true);
    },
  });

  r.fallbackBadge.hidden = opts.fallback !== true;

  return {
    setFpvActive,
    setSectionActive,
    setModeActive,
  };
}