import { bus } from '../core/EventBus';
import type { PerfStats, QualityLevel, SectionLevel, SceneMode } from '../core/types';

/* ============================================================
 * 极简 HUD + 控制面板（纯 DOM，无框架）
 *
 * 这一层最终会由岗位 5 用 Vue/React + ECharts 重写。
 * 这里只需要保证：所有交互都走 EventBus / handlers，
 * 将来换 UI 不用动 core 一行代码。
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

const PRESETS: Array<[string, string]> = [
  ['overview', '全景'],
  ['living', '客厅'],
  ['bedroom1', '主卧'],
  ['bedroom2', '次卧'],
  ['roof', '鸟瞰'],
];

const SECTIONS: Array<[SectionLevel, string]> = [
  ['full', '整体'],
  ['no-roof', '去屋顶'],
  ['no-wall', '去屋顶+南墙'],
];

const MODES: Array<[SceneMode, string]> = [
  ['home', '回家'],
  ['movie', '观影'],
  ['sleep', '睡眠'],
  ['away', '离家'],
];

export interface Hud {
  setFpvActive(active: boolean): void;
  setSectionActive(level: SectionLevel): void;
  setModeActive(mode: SceneMode): void;
}

export function createHud(handlers: HudHandlers, opts: { fallback?: boolean } = {}): Hud {
  const hudEl = document.getElementById('hud')!;
  const panelEl = document.getElementById('panel')!;

  hudEl.innerHTML = `
    <div class="hud-title">性能</div>
    <div class="hud-row"><span class="k">FPS</span><span class="v" id="st-fps">--</span></div>
    <div class="hud-row"><span class="k">1% low</span><span class="v" id="st-low">--</span></div>
    <div class="hud-row"><span class="k">draw calls</span><span class="v" id="st-calls">--</span></div>
    <div class="hud-row"><span class="k">triangles</span><span class="v" id="st-tris">--</span></div>
    <div class="hud-sep"></div>
    <div class="hud-row"><span class="k">selected</span><span class="v" id="st-pick">--</span></div>
  `;

  const presetBtns = PRESETS.map(
    ([name, label]) => `<button class="btn" data-preset="${name}">${label}</button>`,
  ).join('');
  const sectionBtns = SECTIONS.map(
    ([lv, label]) => `<button class="btn" data-section="${lv}">${label}</button>`,
  ).join('');
  const modeBtns = MODES.map(
    ([m, label]) => `<button class="btn" data-mode="${m}">${label}</button>`,
  ).join('');

  panelEl.innerHTML = `
    <h1>好房子<span>渲染底座</span></h1>
    ${opts.fallback ? '<p class="warn">当前为程序化占位场景：assets/manifest.json 没有可用模型</p>' : ''}

    <section>
      <h2>预设视点</h2>
      <div class="row">${presetBtns}</div>
    </section>

    <section>
      <h2>剖面切换</h2>
      <div class="row">${sectionBtns}</div>
    </section>

    <section>
      <h2>漫游</h2>
      <div class="row">
        <button class="btn wide" id="btn-fpv">进入第一人称（空格）</button>
      </div>
      <p class="tip">WASD 移动，Shift 加速，鼠标转视角，Esc 退出</p>
    </section>

    <section>
      <h2>场景模式</h2>
      <div class="row">${modeBtns}</div>
    </section>

    <section>
      <h2>太阳高度角 <em id="sun-val">55°</em></h2>
      <input type="range" id="sun" min="5" max="85" value="55" />
      <p class="tip">拖动时冻结阴影贴图，松手补算一次</p>
    </section>

    <section>
      <h2>画质</h2>
      <div class="row">
        <button class="btn" data-quality="high">高清</button>
        <button class="btn" data-quality="low">流畅</button>
      </div>
    </section>
  `;

  /* ---------------- 事件绑定 ---------------- */
  panelEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onPreset(btn.dataset.preset!));
  });
  panelEl.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSection(btn.dataset.section as SectionLevel));
  });
  panelEl.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onMode(btn.dataset.mode as SceneMode));
  });
  panelEl.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handlers.onQuality(btn.dataset.quality as QualityLevel),
    );
  });

  const fpvBtn = document.getElementById('btn-fpv') as HTMLButtonElement;
  let fpvOn = false;
  fpvBtn.addEventListener('click', () => handlers.onFpv(!fpvOn));

  const sun = document.getElementById('sun') as HTMLInputElement;
  const sunVal = document.getElementById('sun-val')!;
  sun.addEventListener('pointerdown', () => handlers.onSunDrag(true));
  sun.addEventListener('pointerup', () => handlers.onSunDrag(false));
  sun.addEventListener('blur', () => handlers.onSunDrag(false));
  sun.addEventListener('input', () => {
    sunVal.textContent = `${sun.value}°`;
    handlers.onSunElevation(Number(sun.value));
  });

  /* ---------------- 状态更新 ---------------- */
  const fpsEl = document.getElementById('st-fps')!;
  const lowEl = document.getElementById('st-low')!;
  const callsEl = document.getElementById('st-calls')!;
  const trisEl = document.getElementById('st-tris')!;
  const pickEl = document.getElementById('st-pick')!;

  bus.on('perf:stats', (s: PerfStats) => {
    fpsEl.textContent = s.fps.toFixed(1);
    fpsEl.classList.toggle('good', s.fps >= 25);
    fpsEl.classList.toggle('bad', s.fps > 0 && s.fps < 25);
    lowEl.textContent = s.low1.toFixed(1);
    callsEl.textContent = String(s.calls);
    trisEl.textContent = s.triangles.toLocaleString('en-US');
  });

  bus.on('pick:object', (payload) => {
    if ('name' in payload && payload.name) {
      const label = (payload.userData.label as string | undefined) ?? payload.name;
      pickEl.textContent = label;
    } else {
      pickEl.textContent = '--';
    }
  });

  return {
    setFpvActive(active: boolean) {
      fpvOn = active;
      fpvBtn.textContent = active ? '退出第一人称（Esc）' : '进入第一人称（空格）';
      fpvBtn.classList.toggle('active', active);
    },
    setSectionActive(level: SectionLevel) {
      panelEl.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((b) => {
        b.classList.toggle('active', b.dataset.section === level);
      });
    },
    setModeActive(mode: SceneMode) {
      panelEl.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === mode);
      });
    },
  };
}

/* ---------------- 加载遮罩 ---------------- */
export function setLoading(visible: boolean, text?: string): void {
  const el = document.getElementById('loading');
  const txt = document.getElementById('loading-text');
  if (!el) return;
  if (text && txt) txt.textContent = text;
  el.classList.toggle('hidden', !visible);
}
