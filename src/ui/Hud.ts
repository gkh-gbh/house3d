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
import {
  dispatchModuleAction,
  getFeed,
  startMockFeed,
  subscribeFeed,
  type FeedSnapshot,
} from './mockFeed';
import { createComfortPanel } from './panels/comfortPanel';
import { createGreenPanel } from './panels/greenPanel';
import { createSafetyPanel } from './panels/safetyPanel';
import { createSmartPanel } from './panels/smartPanel';
import type { PanelHandle } from './panels/types';
import { configureUiBridge, uiBridge, type UiModuleKey } from './uiBridge';

/* ============================================================
 * 岗位 5 · 阶段二 UI
 *
 * 设计约束（必须保持）：
 *   1. #ui-root 整体 pointer-events: none，只有按钮/卡片/面板单独开启
 *      pointer-events: auto，保证 3D 画布的拖拽旋转与射线拾取不被挡住。
 *   2. main.ts 的调用方式不变：
 *        setLoading(visible, text?)
 *        createHud(handlers, { fallback }) → { setFpvActive, setSectionActive, setModeActive }
 *   3. 只 import 'three'、'../core/types'、'../core/EventBus'（经 uiBridge 转发）
 *      以及 ui 内部模块；不碰 core / scene / interactions 的实现文件。
 *   4. core → UI 的事件消费集中在 Hud；UI → 外部的指令集中在 uiBridge。
 * ============================================================ */

export interface HudHandlers {
  onPreset: (name: string) => void;
  onSection: (level: SectionLevel) => void;
  onFpv: (on: boolean) => void;
  onMode: (mode: SceneMode) => void;
  onSunElevation: (deg: number) => void;
  onSunDrag: (active: boolean) => void;
  onQuality: (quality: QualityLevel) => void;
  /** 可选：main.ts 若接管 interaction:trigger，可在这里补充自己的处理 */
  onModuleAction?: (
    module: UiModuleKey,
    action: string,
    payload?: Record<string, unknown>,
  ) => void;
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
  demo: string;
  icon: string;
}

const TAB_META: TabMeta[] = [
  {
    key: 'safety',
    label: '安全',
    title: '安全监测',
    desc: '烟雾、燃气、防火门、应急照明与疏散路线的实时态势。',
    demo: '模拟厨房火灾并疏散',
    icon:
      '<path d="M12 3 5 6v5c0 4.4 3 8.1 7 9 4-.9 7-4.6 7-9V6l-7-3Z"/>' +
      '<path d="m9 12 2 2 4-4"/>',
  },
  {
    key: 'comfort',
    label: '舒适',
    title: '舒适度',
    desc: '时间、通风与热力图联动，观察温湿度与 PM2.5 曲线。',
    demo: '开启通风与温湿度热力图',
    icon:
      '<path d="M4 8h11a3 3 0 1 0-3-3"/>' +
      '<path d="M4 12h15a3 3 0 1 1-3 3"/>' +
      '<path d="M4 16h8"/>',
  },
  {
    key: 'green',
    label: '绿色',
    title: '绿色低碳',
    desc: '天气驱动的光伏、储能与负载，对比普通 / 绿色方案。',
    demo: '切换晴天并启用绿色方案',
    icon:
      '<path d="M20 4C11 4 4 9 4 17c0 1 .1 2 .3 3 8-1 15-6 15.7-16Z"/>' +
      '<path d="M4.5 20C8 15 12 11 18 7"/>',
  },
  {
    key: 'smart',
    label: '智慧',
    title: '智慧联动',
    desc: '回家 / 观影 / 睡眠 / 离家的设备联动与自动化。',
    demo: '切换观影模式联动设备',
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

/* 阶段二：四大面板 + Mock 数据订阅 */
let panels: Record<UiModuleKey, PanelHandle> | null = null;
let feedUnsub: (() => void) | null = null;
let lastFeedSun: number | null = null;
let footerSunActive = false;
let drawerResizeTimer: number | undefined;
let panelBusBound = false;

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
  panelStack: HTMLElement;
  demoButton: HTMLButtonElement;
  demoLabel: HTMLElement;
  resetButton: HTMLButtonElement;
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
    <p class="ui-loading-tip">拖拽旋转 · 滚轮缩放 · 点击构件查看信息 · Esc 切换第一人称</p>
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

/* ------------------------------------------------------------
 * 预设视点的中文显示名
 *
 * manifest.json 由 2 号维护，目前只有英文 name；show 层不直接写死，
 * 而是「字典优先 + 词根兜底」：
 *   - 认识的 name 显示约定好的中文（overview → 整体鸟瞰）；
 *   - 将来房屋结构大改、2 号新增 bedroom3 / kitchen 等，
 *     仍能自动拼出「卧室 3」这类可读名称；
 *   - 完全未知的 name 原样显示，不会把视点弄丢。
 * ------------------------------------------------------------ */

const PRESET_LABELS: Record<string, string> = {
  overview: '整体鸟瞰',
  living: '客厅',
  bedroom1: '主卧',
  bedroom2: '次卧',
  roof: '屋顶',
};

const PRESET_WORDS: Record<string, string> = {
  overview: '整体鸟瞰',
  living: '客厅',
  dining: '餐厅',
  kitchen: '厨房',
  bedroom: '卧室',
  bathroom: '卫生间',
  study: '书房',
  roof: '屋顶',
  balcony: '阳台',
  garden: '庭院',
  entry: '玄关',
  garage: '车库',
};

/** 把 manifest 的英文 name 转成中文展示名（未知时原样返回） */
function presetLabel(name: string): string {
  const direct = PRESET_LABELS[name];
  if (direct) return direct;

  const match = /^([a-zA-Z]+?)(\d*)$/.exec(name);
  if (!match) return name;
  const word = PRESET_WORDS[match[1].toLowerCase()] ?? match[1];
  return match[2] ? `${word} ${match[2]}` : word;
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
    const labelText = presetLabel(preset.name);
    btn.title = `${labelText}（${preset.name}） · 相机 [${preset.pos.join(', ')}] → 目标 [${preset.target.join(', ')}]`;
    btn.setAttribute('aria-label', `${labelText}（${preset.name}）`);
    btn.setAttribute('aria-pressed', String(preset.name === state.activePreset));

    const num = document.createElement('span');
    num.className = 'ui-preset-num';
    num.textContent = String(index + 1).padStart(2, '0');

    const label = document.createElement('span');
    label.className = 'ui-preset-name';
    label.textContent = labelText;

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
  setText(refs.demoLabel, meta.demo);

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

  if (panels) {
    (Object.keys(panels) as UiModuleKey[]).forEach((key) => {
      const panel = panels?.[key];
      if (!panel) return;
      const active = key === meta.key;
      panel.el.hidden = !active;
      panel.el.classList.toggle('is-active', active);
      if (active) {
        panel.update(getFeed());
        panel.activate();
      } else {
        panel.deactivate();
      }
    });
  }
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

  // 抽屉展开后图表容器才真正出现在视口内，等一帧 + 等过渡结束各补一次 resize
  if (open) {
    window.requestAnimationFrame(() => panels?.[state.activeTab]?.activate());
    if (drawerResizeTimer !== undefined) window.clearTimeout(drawerResizeTimer);
    drawerResizeTimer = window.setTimeout(() => {
      if (state.drawerOpen) panels?.[state.activeTab]?.activate();
    }, 380);
  }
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

      <button type="button" class="ui-top-action" id="ui-fpv" aria-pressed="false"
        title="进入 / 退出第一人称（Esc）；第一人称内按 V 切换参观模式">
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
            <p id="ui-tab-desc">烟雾、燃气、防火门、应急照明与疏散路线的实时态势。</p>
          </div>
          <span class="ui-phase-chip">实时演示</span>
        </div>

        <div class="ui-tab-actions">
          <button type="button" class="ui-demo-btn" id="ui-demo-btn"
            title="触发当前面板的一键演示">
            <span class="ui-demo-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="M8 5v14l11-7Z" fill="currentColor" stroke="none"/>
              </svg>
            </span>
            <span class="ui-demo-copy">
              <strong>一键演示</strong>
              <small id="ui-demo-label">模拟厨房火灾并疏散</small>
            </span>
          </button>
          <button type="button" class="ui-reset-btn" id="ui-reset-btn"
            title="恢复当前面板默认状态">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 10a8 8 0 1 1 2.3 5.6"/>
              <path d="M4 4v6h6"/>
            </svg>
            <span>重置</span>
          </button>
        </div>

        <div class="ui-panel-stack" id="ui-panel-stack"></div>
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
  const panelStack = requireElement<HTMLElement>('ui-panel-stack');
  const demoButton = requireElement<HTMLButtonElement>('ui-demo-btn');
  const demoLabel = requireElement<HTMLElement>('ui-demo-label');
  const resetButton = requireElement<HTMLButtonElement>('ui-reset-btn');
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
    panelStack,
    demoButton,
    demoLabel,
    resetButton,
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

  /* ---- 阶段二：创建四个业务面板，默认只显示当前 Tab ---- */
  panels = {
    safety: createSafetyPanel(),
    comfort: createComfortPanel(),
    green: createGreenPanel(),
    smart: createSmartPanel(),
  };
  (Object.keys(panels) as UiModuleKey[]).forEach((key) => {
    const panel = panels?.[key];
    if (!panel) return;
    const active = key === state.activeTab;
    panel.el.hidden = !active;
    panel.el.classList.toggle('is-active', active);
    panelStack.appendChild(panel.el);
  });

  /* ---- 一键演示 / 重置：统一走 interaction:trigger ---- */
  demoButton.addEventListener('click', () => {
    uiBridge.triggerModule(state.activeTab, 'demo');
  });
  resetButton.addEventListener('click', () => {
    uiBridge.triggerModule(state.activeTab, 'reset');
  });

  /* ---- 剖面切换：section:request 已登记，uiBridge 负责总线转发 ---- */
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

  /* ---- 太阳高度角 / 画质 ---- */
  const endFooterSun = (): void => {
    if (!footerSunActive) return;
    footerSunActive = false;
    uiBridge.setSunInteraction(false);
  };
  sun.addEventListener('pointerdown', () => {
    if (footerSunActive) return;
    footerSunActive = true;
    uiBridge.setSunInteraction(true);
  });
  sun.addEventListener('change', endFooterSun);
  sun.addEventListener('blur', endFooterSun);
  window.addEventListener('pointerup', endFooterSun);
  window.addEventListener('pointercancel', endFooterSun);
  sun.addEventListener('input', () => {
    const deg = Number(sun.value);
    sunVal.textContent = `${deg}°`;
    // 统一进入 mockFeed，再经 Hud 的 feed 订阅调用 uiBridge.setSunElevation，
    // 避免底部滑块与舒适面板时间滑块各自维护一份太阳角。
    uiBridge.triggerModule('comfort', 'setSunElevation', { deg });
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
 * Mock 数据 → 面板 / 太阳高度角
 * ------------------------------------------------------------ */

function renderFeed(feed: FeedSnapshot): void {
  if (panels) {
    (Object.keys(panels) as UiModuleKey[]).forEach((key) => {
      panels?.[key]?.update(feed);
    });
  }

  const deg = feed.comfort.sunElevation;
  if (!footerSunActive && document.activeElement !== refs?.sun && refs) {
    const rounded = Math.round(deg);
    refs.sun.value = String(rounded);
    refs.sunVal.textContent = `${rounded}°`;
  }

  // 第一次快照只记录，不覆盖 core 的初始太阳角（55°）
  if (lastFeedSun === null) {
    lastFeedSun = deg;
    return;
  }
  if (Math.abs(deg - lastFeedSun) < 0.05) return;
  lastFeedSun = deg;
  uiBridge.setSunElevation(deg);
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
    onModuleAction: (module, action, data) => {
      // 3/4 号暂未实现 onAction：先由 mockFeed 给出联动反馈。
      // 事件已登记，模块接上后同一 trigger 会同时被 ModuleHost 路由。
      dispatchModuleAction(module, action, data);
      handlers.onModuleAction?.(module, action, data);
    },
    onOpenPanel: (tab) => {
      renderTab(tab);
      setDrawerOpen(true);
    },
  });

  /* ---- ui:panel（3/4 号 → UI）：外部模块要求打开某个业务 Tab ---- */
  if (!panelBusBound) {
    panelBusBound = true;
    bus.on('ui:panel', ({ tab, open }) => {
      if (!open) {
        setDrawerOpen(false);
        return;
      }
      renderTab(tab);
      setDrawerOpen(true);
    });
  }

  r.fallbackBadge.hidden = opts.fallback !== true;

  /* ---- 启动 Mock 数据并订阅（幂等，HMR/重复调用安全）---- */
  startMockFeed();
  if (!feedUnsub) feedUnsub = subscribeFeed(renderFeed);
  renderFeed(getFeed());

  return {
    setFpvActive,
    setSectionActive,
    setModeActive,
  };
}