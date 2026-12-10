import { bus, type Events } from '../core/EventBus';
import type { SceneMode } from '../core/types';
import type { UiModuleKey } from './uiBridge';

/* ============================================================
 * 岗位 5 · 阶段二 Mock 数据驱动层
 *
 * 职责：
 *   1. 在 3/4 号真实模块接入前，用一套平滑的状态机产生环境 / 能耗数据；
 *   2. 响应 UI 四个面板的交互动作（火灾、通风、天气、场景模式…），
 *      产生符合直觉的联动反馈；
 *   3. 监听 metrics:update —— 某个 key 一旦收到真实数据，就永久切到
 *      「实时联动」，Mock 不再覆盖它。
 *
 * 注意：
 *   - 本文件只 import '../core/EventBus'、'../core/types' 与 ui 内部类型。
 *   - 不直接操作 DOM，不 import three / core 实现文件。
 * ============================================================ */

export type Weather = 'sunny' | 'cloudy' | 'rainy';
export type SafetyLevel = 'ok' | 'warn' | 'danger';
export type DataSource = 'mock' | 'live';
export type SourceTone = DataSource | 'mixed';

export interface MetricSample {
  key: string;
  label: string;
  value: number;
  unit: string;
  decimals: number;
  source: DataSource;
}

export interface SafetyDeviceState {
  key: string;
  label: string;
  status: string;
  level: SafetyLevel;
}

export interface SmartDeviceState {
  key: string;
  label: string;
  status: string;
  value: string;
  on: boolean;
}

export interface FeedHistory {
  labels: string[];
  temp: number[];
  humidity: number[];
  pm25: number[];
  pv: number[];
  load: number[];
}

export interface FeedSnapshot {
  metrics: Record<string, MetricSample>;
  history: FeedHistory;
  safety: {
    level: SafetyLevel;
    fire: boolean;
    calling: boolean;
    summary: string;
    devices: SafetyDeviceState[];
  };
  comfort: {
    hour: number;
    timeLabel: string;
    sunElevation: number;
    ventilation: boolean;
    freshAir: boolean;
    heatmapTemp: boolean;
    heatmapPm: boolean;
    comfortLevel: string;
    comfortScore: number;
  };
  green: {
    weather: Weather;
    rainReuse: boolean;
    compare: boolean;
    pv: number;
    load: number;
    battery: number;
    grid: number;
    gridState: string;
    todayEnergy: number;
    todayCarbon: number;
    normalDaily: { energy: number; carbon: number };
    greenDaily: { energy: number; carbon: number };
  };
  smart: {
    mode: SceneMode;
    lightsOn: boolean;
    brightness: number;
    colorTemp: number;
    curtainOpen: number;
    hvacOn: boolean;
    hvacMode: string;
    targetTemp: number;
    freshAir: boolean;
    devices: SmartDeviceState[];
    online: number;
    rules: number;
    latency: number;
  };
}

/* ------------------------------------------------------------
 * 指标字典：key 就是对 4 号公开的 canonical 名称
 * ------------------------------------------------------------ */

const METRIC_DEFS = {
  indoor_temp: { label: '室内温度', unit: '℃', decimals: 1 },
  indoor_humidity: { label: '相对湿度', unit: '%', decimals: 0 },
  pm25: { label: 'PM2.5', unit: 'μg/m³', decimals: 0 },
  co2: { label: 'CO₂ 浓度', unit: 'ppm', decimals: 0 },
  comfort_index: { label: '综合舒适度', unit: '分', decimals: 0 },
  smoke: { label: '烟雾浓度', unit: '%obs/m', decimals: 2 },
  gas: { label: '燃气浓度', unit: '%LEL', decimals: 1 },
  fire_alarm: { label: '火灾报警', unit: '', decimals: 0 },
  evac_route: { label: '疏散路线', unit: '', decimals: 0 },
  pv_power: { label: '光伏功率', unit: 'kW', decimals: 2 },
  home_load: { label: '家庭负载', unit: 'kW', decimals: 2 },
  battery_soc: { label: '储能电量', unit: '%', decimals: 0 },
  grid_power: { label: '电网交互', unit: 'kW', decimals: 2 },
  energy_today: { label: '今日用电', unit: 'kWh', decimals: 1 },
  carbon_today: { label: '今日碳排', unit: 'kg', decimals: 2 },
  rain_reuse: { label: '雨水回用', unit: '%', decimals: 0 },
  device_online: { label: '在线设备', unit: '台', decimals: 0 },
  response_latency: { label: '响应时延', unit: 'ms', decimals: 0 },
} as const;

export type MetricKey = keyof typeof METRIC_DEFS;

/** 对外公开的 canonical key 清单，供 4 号推送 metrics:update 时对齐 */
export const METRIC_KEYS = Object.keys(METRIC_DEFS) as MetricKey[];

/** 兼容常见别名，方便 4 号直接沿用已有命名 */
const METRIC_ALIASES: Record<string, MetricKey> = {
  temp: 'indoor_temp',
  temperature: 'indoor_temp',
  indoortemp: 'indoor_temp',
  humidity: 'indoor_humidity',
  indoorhumidity: 'indoor_humidity',
  'pm2.5': 'pm25',
  pm2_5: 'pm25',
  pm: 'pm25',
  comfort: 'comfort_index',
  smoke_density: 'smoke',
  gas_leak: 'gas',
  fire: 'fire_alarm',
  evac: 'evac_route',
  pv: 'pv_power',
  solar: 'pv_power',
  load: 'home_load',
  power: 'home_load',
  battery: 'battery_soc',
  soc: 'battery_soc',
  grid: 'grid_power',
  energy: 'energy_today',
  carbon: 'carbon_today',
  rain: 'rain_reuse',
  devices: 'device_online',
  latency: 'response_latency',
};

const HISTORY_LIMIT = 48;
const TICK_MS = 1000;

/* ------------------------------------------------------------
 * 内部状态
 * ------------------------------------------------------------ */

interface InternalMetric {
  value: number;
  source: DataSource;
}

interface InternalState {
  hour: number;
  weather: Weather;
  ventilation: boolean;
  freshAir: boolean;
  heatmapTemp: boolean;
  heatmapPm: boolean;
  rainReuse: boolean;
  compare: boolean;
  fire: boolean;
  calling: boolean;
  alarmTicks: number;
  mode: SceneMode;
  lightsOn: boolean;
  brightness: number;
  colorTemp: number;
  curtainOpen: number;
  hvacOn: boolean;
  hvacMode: string;
  targetTemp: number;
  fanLevel: number;
  todayEnergy: number;
}

const metricValues = new Map<MetricKey, InternalMetric>();
const liveUnits = new Map<MetricKey, string>();
const listeners = new Set<(snapshot: FeedSnapshot) => void>();

const history: FeedHistory = {
  labels: [],
  temp: [],
  humidity: [],
  pm25: [],
  pv: [],
  load: [],
};

const state: InternalState = {
  hour: 8.84, // 对应太阳高度角 55°，与阶段一滑块默认值一致
  weather: 'sunny',
  ventilation: false,
  freshAir: false,
  heatmapTemp: false,
  heatmapPm: false,
  rainReuse: false,
  compare: true,
  fire: false,
  calling: false,
  alarmTicks: 0,
  mode: 'home',
  lightsOn: true,
  brightness: 86,
  colorTemp: 4000,
  curtainOpen: 100,
  hvacOn: false,
  hvacMode: '送风',
  targetTemp: 26,
  fanLevel: 1,
  todayEnergy: 4.6,
};

let timer: number | undefined;
let started = false;
let warnedUnknown = false;
let warnedEarly = false;

/* ------------------------------------------------------------
 * 工具函数
 * ------------------------------------------------------------ */

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function canonicalKey(raw: string): MetricKey | null {
  const trimmed = raw.trim();
  if (trimmed in METRIC_DEFS) return trimmed as MetricKey;
  const lower = trimmed.toLowerCase();
  if (lower in METRIC_DEFS) return lower as MetricKey;
  return METRIC_ALIASES[trimmed] ?? METRIC_ALIASES[lower] ?? null;
}

function setMetric(key: MetricKey, value: number, source?: DataSource): void {
  const current = metricValues.get(key);
  const nextSource = source ?? current?.source ?? 'mock';
  metricValues.set(key, { value, source: nextSource });
}

function metric(key: MetricKey): number {
  return metricValues.get(key)?.value ?? 0;
}

function isLive(key: MetricKey): boolean {
  return metricValues.get(key)?.source === 'live';
}

/** 太阳高度角 ↔ 时间：6:00 → 3°，12:30 → 85°，19:00 → 3° */
export function sunElevationFromHour(hour: number): number {
  const t = clamp((hour - 6) / 13, 0, 1);
  const deg = 3 + 82 * Math.sin(Math.PI * t);
  return round(deg, 1);
}

export function hourFromSunElevation(deg: number): number {
  const elevation = clamp(deg, 3, 85);
  const t = Math.asin((elevation - 3) / 82) / Math.PI;
  return round(6 + 13 * clamp(t, 0, 1), 2);
}

export function formatHour(hour: number): string {
  const clamped = clamp(hour, 0, 24);
  const h = Math.floor(clamped);
  const m = Math.round((clamped - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m === 60 ? 0 : m).padStart(2, '0')}`;
}

function clockLabel(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds(),
  ).padStart(2, '0')}`;
}

function solarCurve(): number {
  const t = clamp((state.hour - 6) / 13, 0, 1);
  return Math.sin(Math.PI * t);
}

function noise(amplitude: number): number {
  return (Math.random() - 0.5) * amplitude;
}

/* ------------------------------------------------------------
 * 目标值：所有 Mock 指标的变化都由这里推导
 * ------------------------------------------------------------ */

interface Targets {
  temp: number;
  humidity: number;
  pm25: number;
  smoke: number;
  gas: number;
  pv: number;
  load: number;
  rain: number;
  online: number;
  latency: number;
}

function computeTargets(): Targets {
  const curve = solarCurve();
  const outdoor = 18 + 9 * curve;
  const weatherPm = state.weather === 'sunny' ? 36 : state.weather === 'cloudy' ? 48 : 30;
  const ventilationGain = state.ventilation ? 0.45 : 0;
  const freshGain = state.freshAir ? 0.25 : 0;
  const fireGain = state.fire ? 170 : 0;
  const pmTarget = clamp(weatherPm * (1 - ventilationGain - freshGain) + fireGain, 5, 320);

  const hvacOffset = state.hvacOn ? (state.targetTemp - 25.2) * 0.7 : 0;
  const tempTarget = clamp(
    23.8 + (outdoor - 18) * 0.18 +
      (state.fire ? 4.2 : 0) +
      (state.ventilation ? -0.35 : 0) +
      hvacOffset +
      (state.mode === 'sleep' ? -0.6 : 0),
    16,
    38,
  );

  const humidityTarget = clamp(
    52 +
      (state.weather === 'rainy' ? 12 : state.weather === 'cloudy' ? 6 : 0) -
      (state.ventilation ? 7 : 0) -
      (state.freshAir ? 3 : 0) -
      (state.hvacOn ? 5 : 0) -
      (state.fire ? 10 : 0),
    26,
    82,
  );

  const weatherFactor = state.weather === 'sunny' ? 1 : state.weather === 'cloudy' ? 0.58 : 0.2;
  const pvTarget = clamp(6.3 * weatherFactor * curve + (state.fire ? -1.2 : 0), 0, 9);

  const modeLoad: Record<SceneMode, number> = {
    home: 1.55,
    movie: 2.05,
    sleep: 0.55,
    away: 0.32,
  };
  const loadTarget = clamp(
    modeLoad[state.mode] +
      (state.hvacOn ? 0.55 : 0) +
      (state.lightsOn ? (state.brightness / 100) * 0.18 : 0) +
      (state.freshAir ? 0.12 : 0) +
      (state.weather === 'rainy' ? 0.22 : 0) +
      (state.weather === 'cloudy' ? 0.08 : 0) +
      noise(0.06),
    0.18,
    5.5,
  );

  return {
    temp: tempTarget,
    humidity: humidityTarget,
    pm25: pmTarget,
    smoke: state.fire ? 1.4 + Math.min(state.alarmTicks * 0.06, 0.7) : 0.02,
    gas: state.fire ? 0.35 : 0.1,
    pv: pvTarget,
    load: loadTarget,
    rain: state.rainReuse ? (state.weather === 'rainy' ? 82 : 48) : 0,
    online: 11 + (state.lightsOn ? 1 : 0) + (state.hvacOn ? 1 : 0) + (state.freshAir ? 1 : 0),
    latency: 18 + (state.mode === 'movie' ? 7 : 0) + (state.fire ? 14 : 0) + noise(4),
  };
}

function comfortScore(): number {
  const temp = metric('indoor_temp');
  const humidity = metric('indoor_humidity');
  const pm = metric('pm25');
  const raw =
    100 -
    Math.abs(temp - 24.2) * 5 -
    Math.abs(humidity - 50) * 0.9 -
    pm * 0.16 -
    (state.fire ? 28 : 0) +
    (state.ventilation ? 5 : 0) +
    (state.freshAir ? 3 : 0);
  return clamp(raw, 5, 100);
}

function comfortLevel(score: number): string {
  if (score >= 85) return '优';
  if (score >= 70) return '良';
  if (score >= 55) return '一般';
  return '较差';
}

function applyModePreset(mode: SceneMode): void {
  state.mode = mode;
  switch (mode) {
    case 'movie':
      state.lightsOn = true;
      state.brightness = 22;
      state.colorTemp = 2700;
      state.curtainOpen = 0;
      state.hvacOn = true;
      state.hvacMode = '制冷';
      state.targetTemp = 24;
      state.fanLevel = 1;
      break;
    case 'sleep':
      state.lightsOn = false;
      state.brightness = 0;
      state.colorTemp = 2700;
      state.curtainOpen = 0;
      state.hvacOn = true;
      state.hvacMode = '睡眠';
      state.targetTemp = 26;
      state.fanLevel = 1;
      break;
    case 'away':
      state.lightsOn = false;
      state.brightness = 0;
      state.colorTemp = 3000;
      state.curtainOpen = 15;
      state.hvacOn = false;
      state.hvacMode = '待机';
      state.targetTemp = 28;
      state.fanLevel = 0;
      break;
    case 'home':
    default:
      state.lightsOn = true;
      state.brightness = 86;
      state.colorTemp = 4000;
      state.curtainOpen = 100;
      state.hvacOn = false;
      state.hvacMode = '送风';
      state.targetTemp = 26;
      state.fanLevel = 1;
      break;
  }
}

/* ------------------------------------------------------------
 * 快照构建
 * ------------------------------------------------------------ */

function safetyDevices(): SafetyDeviceState[] {
  if (state.fire) {
    return [
      { key: 'smoke', label: '烟雾探测器', status: '报警 · 厨房', level: 'danger' },
      { key: 'gas', label: '燃气阀门', status: '已自动切断', level: 'ok' },
      { key: 'door', label: '防火门', status: '已闭合 · 阻烟', level: 'ok' },
      { key: 'light', label: '应急照明', status: '已点亮 · 100%', level: 'ok' },
      { key: 'evac', label: '疏散路线', status: '南侧入户门 · 已点亮', level: 'ok' },
    ];
  }
  if (state.calling) {
    return [
      { key: 'smoke', label: '烟雾探测器', status: '正常 · 0.02 %obs/m', level: 'ok' },
      { key: 'gas', label: '燃气阀门', status: '正常 · 0.10 %LEL', level: 'ok' },
      { key: 'door', label: '防火门', status: '保持常开', level: 'warn' },
      { key: 'light', label: '应急照明', status: '已点亮 · 待命', level: 'warn' },
      { key: 'evac', label: '疏散路线', status: '模拟呼叫 · 等待确认', level: 'warn' },
    ];
  }
  return [
    { key: 'smoke', label: '烟雾探测器', status: '正常 · 0.02 %obs/m', level: 'ok' },
    { key: 'gas', label: '燃气阀门', status: '正常 · 0.10 %LEL', level: 'ok' },
    { key: 'door', label: '防火门', status: '常开 · 通道畅通', level: 'ok' },
    { key: 'light', label: '应急照明', status: '待命 · 电量 98%', level: 'ok' },
    { key: 'evac', label: '疏散路线', status: '畅通 · 未启用', level: 'ok' },
  ];
}

function smartDevices(): SmartDeviceState[] {
  return [
    {
      key: 'light',
      label: '智能灯光',
      status: state.lightsOn ? `开 · ${state.brightness}% · ${state.colorTemp}K` : '已关闭',
      value: state.lightsOn ? `${state.brightness}%` : '关',
      on: state.lightsOn,
    },
    {
      key: 'curtain',
      label: '电动窗帘',
      status:
        state.curtainOpen >= 95 ? '全开 · 采光模式' : state.curtainOpen <= 5 ? '全闭 · 遮光模式' : `${state.curtainOpen}% 开合`,
      value: `${state.curtainOpen}%`,
      on: state.curtainOpen > 5,
    },
    {
      key: 'hvac',
      label: '空调',
      status: state.hvacOn ? `${state.hvacMode} · ${state.targetTemp}℃` : '待机',
      value: state.hvacOn ? `${state.targetTemp}℃` : '待机',
      on: state.hvacOn,
    },
    {
      key: 'fresh',
      label: '新风系统',
      status: state.freshAir ? `运行 · ${state.fanLevel || 1} 档` : '关闭',
      value: state.freshAir ? `${state.fanLevel || 1} 档` : '关',
      on: state.freshAir,
    },
  ];
}

function safetyLevel(): SafetyLevel {
  if (state.fire) return 'danger';
  if (state.calling) return 'warn';
  return 'ok';
}

function safetySummary(): string {
  if (state.fire) {
    return '厨房烟雾浓度超过阈值，已触发声光报警，燃气阀门自动切断、疏散路线点亮。';
  }
  if (state.calling) {
    return '模拟呼叫已启动，应急照明进入待命状态。';
  }
  return '烟雾、燃气、防火门、应急照明与疏散路线均在正常监测范围内。';
}

function metricsSnapshot(): Record<string, MetricSample> {
  const output: Record<string, MetricSample> = {};
  for (const key of METRIC_KEYS) {
    const def = METRIC_DEFS[key];
    const stored = metricValues.get(key);
    output[key] = {
      key,
      label: def.label,
      value: stored?.value ?? 0,
      unit: liveUnits.get(key) ?? def.unit,
      decimals: def.decimals,
      source: stored?.source ?? 'mock',
    };
  }
  return output;
}

export function getFeed(): FeedSnapshot {
  const score = comfortScore();
  const pv = metric('pv_power');
  const load = metric('home_load');
  const grid = metric('grid_power');
  const elev = sunElevationFromHour(state.hour);
  const battery = metric('battery_soc');

  return {
    metrics: metricsSnapshot(),
    history: {
      labels: [...history.labels],
      temp: [...history.temp],
      humidity: [...history.humidity],
      pm25: [...history.pm25],
      pv: [...history.pv],
      load: [...history.load],
    },
    safety: {
      level: safetyLevel(),
      fire: state.fire,
      calling: state.calling,
      summary: safetySummary(),
      devices: safetyDevices(),
    },
    comfort: {
      hour: state.hour,
      timeLabel: formatHour(state.hour),
      sunElevation: elev,
      ventilation: state.ventilation,
      freshAir: state.freshAir,
      heatmapTemp: state.heatmapTemp,
      heatmapPm: state.heatmapPm,
      comfortLevel: comfortLevel(score),
      comfortScore: Math.round(score),
    },
    green: {
      weather: state.weather,
      rainReuse: state.rainReuse,
      compare: state.compare,
      pv: round(pv, 2),
      load: round(load, 2),
      battery: Math.round(battery),
      grid: round(grid, 2),
      gridState: grid <= -0.2 ? '余电上网' : grid <= 0.3 ? '功率平衡' : '电网取电',
      todayEnergy: round(metric('energy_today'), 1),
      todayCarbon: round(metric('carbon_today'), 2),
      normalDaily: { energy: 16.8, carbon: 9.4 },
      greenDaily: {
        energy: round(state.rainReuse ? 7.9 : 8.6, 1),
        carbon: round(state.rainReuse ? 2.9 : 3.2, 1),
      },
    },
    smart: {
      mode: state.mode,
      lightsOn: state.lightsOn,
      brightness: state.brightness,
      colorTemp: state.colorTemp,
      curtainOpen: state.curtainOpen,
      hvacOn: state.hvacOn,
      hvacMode: state.hvacMode,
      targetTemp: state.targetTemp,
      freshAir: state.freshAir,
      devices: smartDevices(),
      online: Math.round(metric('device_online')),
      rules: 6,
      latency: Math.round(metric('response_latency')),
    },
  };
}

/* ------------------------------------------------------------
 * 订阅与发布
 * ------------------------------------------------------------ */

function publish(): void {
  const snapshot = getFeed();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch (err) {
      console.warn('[mockFeed] 订阅回调异常', err);
    }
  });
}

export function subscribeFeed(listener: (snapshot: FeedSnapshot) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function pushHistory(): void {
  const label = clockLabel(Date.now());
  history.labels.push(label);
  history.temp.push(round(metric('indoor_temp'), 1));
  history.humidity.push(round(metric('indoor_humidity'), 0));
  history.pm25.push(round(metric('pm25'), 0));
  history.pv.push(round(metric('pv_power'), 2));
  history.load.push(round(metric('home_load'), 2));

  while (history.labels.length > HISTORY_LIMIT) {
    history.labels.shift();
    history.temp.shift();
    history.humidity.shift();
    history.pm25.shift();
    history.pv.shift();
    history.load.shift();
  }
}

/* ------------------------------------------------------------
 * 每个 tick 的平滑推进
 * ------------------------------------------------------------ */

function updateAlarmMetrics(smoke: number): void {
  if (!isLive('smoke')) setMetric('smoke', smoke);
  if (!isLive('fire_alarm')) setMetric('fire_alarm', Number(state.fire));
  if (!isLive('evac_route')) setMetric('evac_route', Number(state.fire));
}

function applyTargets(targets: Targets): void {
  const rate = state.fire ? 0.42 : 0.26;
  const fast = 0.36;

  const smooth = (key: MetricKey, target: number, speed: number): void => {
    if (isLive(key)) return;
    const current = metric(key);
    setMetric(key, current + (target - current) * speed);
  };

  smooth('indoor_temp', targets.temp, rate);
  smooth('indoor_humidity', targets.humidity, rate);
  smooth('pm25', targets.pm25, rate);
  smooth('gas', targets.gas, rate);
  smooth('pv_power', targets.pv, fast);
  smooth('home_load', targets.load, fast);
  smooth('rain_reuse', targets.rain, fast);
  smooth('device_online', targets.online, 0.2);
  smooth('response_latency', targets.latency, 0.35);

  updateAlarmMetrics(targets.smoke);
  if (!isLive('co2')) {
    const co2Target = 560 + metric('pm25') * 0.9 + (state.ventilation ? -90 : 0);
    setMetric('co2', metric('co2') + (co2Target - metric('co2')) * 0.2);
  }

  if (!isLive('battery_soc')) {
    const delta = (metric('pv_power') - metric('home_load')) * 0.22;
    setMetric('battery_soc', clamp(metric('battery_soc') + delta, 15, 98));
  }

  const grid = metric('home_load') - metric('pv_power');
  if (!isLive('grid_power')) setMetric('grid_power', grid);

  if (!isLive('energy_today')) {
    state.todayEnergy += metric('home_load') * 0.0012;
    setMetric('energy_today', state.todayEnergy);
  }
  if (!isLive('carbon_today')) {
    setMetric('carbon_today', metric('energy_today') * 0.57);
  }
  if (!isLive('comfort_index')) {
    setMetric('comfort_index', comfortScore());
  }

  // 四舍五入，避免面板出现 24.3999999 这类浮点噪声
  for (const key of METRIC_KEYS) {
    const value = metric(key);
    const def = METRIC_DEFS[key];
    setMetric(key, round(value, def.decimals));
  }
}

function tick(): void {
  if (state.fire || state.calling) state.alarmTicks += 1;
  applyTargets(computeTargets());
  pushHistory();
  publish();
}

function seedHistory(): void {
  const now = Date.now();
  const count = Math.min(24, HISTORY_LIMIT - 1);
  const baseTemp = metric('indoor_temp');
  const baseHumidity = metric('indoor_humidity');
  const basePm = metric('pm25');
  const basePv = metric('pv_power');
  const baseLoad = metric('home_load');

  history.labels.length = 0;
  history.temp.length = 0;
  history.humidity.length = 0;
  history.pm25.length = 0;
  history.pv.length = 0;
  history.load.length = 0;

  for (let i = count - 1; i >= 0; i -= 1) {
    const phase = (count - i) * 0.55;
    history.labels.push(clockLabel(now - i * 2000));
    history.temp.push(round(baseTemp + Math.sin(phase) * 0.35, 1));
    history.humidity.push(round(baseHumidity + Math.cos(phase * 0.8) * 2.4, 0));
    history.pm25.push(round(Math.max(4, basePm + Math.sin(phase * 0.7) * 5), 0));
    history.pv.push(round(Math.max(0, basePv + Math.sin(phase * 0.9) * 0.35), 2));
    history.load.push(round(Math.max(0.1, baseLoad + Math.cos(phase * 1.1) * 0.12), 2));
  }
}

/* ------------------------------------------------------------
 * 外部事件：真实数据接管 & 场景模式同步
 * ------------------------------------------------------------ */

function onMetricsUpdate(payload: { key: string; value: number; unit?: string }): void {
  if (!started) {
    if (!warnedEarly) {
      warnedEarly = true;
      console.debug(
        '[mockFeed] UI 尚未初始化，忽略初始化阶段的一次性 metrics:update；' +
          'UI 就绪后收到的真实数据会持续接管对应指标。',
      );
    }
    return;
  }
  if (!Number.isFinite(payload.value)) return;
  const key = canonicalKey(payload.key);
  if (!key) {
    if (!warnedUnknown) {
      warnedUnknown = true;
      console.warn('[mockFeed] 未识别的 metrics:update key：', payload.key, '已忽略');
    }
    return;
  }

  const def = METRIC_DEFS[key];
  if (payload.unit) liveUnits.set(key, payload.unit);
  setMetric(key, round(payload.value, def.decimals), 'live');
  console.debug(`[mockFeed] 指标 ${key} 已切换为实时联动`, payload);
  publish();
}

function onModeSet({ mode }: { mode: SceneMode }): void {
  applyModePreset(mode);
  publish();
}

/* ------------------------------------------------------------
 * UI 动作分发（由 simulation:action 路由进来）
 * ------------------------------------------------------------ */

function readBoolean(data: Record<string, unknown> | undefined): boolean | undefined {
  const value = data?.on;
  return typeof value === 'boolean' ? value : undefined;
}

function readNumber(data: Record<string, unknown> | undefined, key: string): number | undefined {
  const value = data?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function dispatchModuleAction(
  module: UiModuleKey,
  action: string,
  data?: Record<string, unknown>,
): void {
  switch (module) {
    case 'safety': {
      if (action === 'demo' || action === 'fire') {
        state.fire = true;
        state.calling = false;
        state.alarmTicks = 0;
      } else if (action === 'call') {
        state.fire = false;
        state.calling = true;
        state.alarmTicks = 0;
      } else if (action === 'reset' || action === 'clear') {
        state.fire = false;
        state.calling = false;
        state.alarmTicks = 0;
      }
      updateAlarmMetrics(computeTargets().smoke);
      break;
    }

    case 'comfort': {
      if (action === 'demo') {
        state.hour = 13;
        state.ventilation = true;
        state.freshAir = true;
        state.heatmapTemp = true;
        state.heatmapPm = false;
        state.fanLevel = 2;
      } else if (action === 'reset') {
        state.hour = 8.84;
        state.ventilation = false;
        state.freshAir = false;
        state.heatmapTemp = false;
        state.heatmapPm = false;
        state.fanLevel = 1;
      } else if (action === 'setTime') {
        const hour = readNumber(data, 'hour');
        if (hour !== undefined) state.hour = clamp(hour, 6, 19);
      } else if (action === 'setSunElevation') {
        const deg = readNumber(data, 'deg');
        if (deg !== undefined) state.hour = hourFromSunElevation(deg);
      } else if (action === 'toggleVentilation') {
        state.ventilation = readBoolean(data) ?? !state.ventilation;
      } else if (action === 'toggleFreshAir') {
        state.freshAir = readBoolean(data) ?? !state.freshAir;
        state.fanLevel = state.freshAir ? Math.max(1, state.fanLevel) : 0;
      } else if (action === 'toggleHeatmapTemp') {
        state.heatmapTemp = readBoolean(data) ?? !state.heatmapTemp;
      } else if (action === 'toggleHeatmapPm') {
        state.heatmapPm = readBoolean(data) ?? !state.heatmapPm;
      }
      break;
    }

    case 'green': {
      if (action === 'demo') {
        state.weather = 'sunny';
        state.rainReuse = true;
        state.compare = true;
        state.hvacOn = false;
        state.hour = 12.5;
      } else if (action === 'reset') {
        state.weather = 'sunny';
        state.rainReuse = false;
        state.compare = true;
      } else if (action === 'setWeather') {
        const weather = data?.weather;
        if (weather === 'sunny' || weather === 'cloudy' || weather === 'rainy') {
          state.weather = weather;
        }
      } else if (action === 'toggleRainReuse') {
        state.rainReuse = readBoolean(data) ?? !state.rainReuse;
      } else if (action === 'toggleCompare') {
        state.compare = readBoolean(data) ?? !state.compare;
      }
      break;
    }

    case 'smart': {
      if (action === 'demo') {
        bus.emit('mode:set', { mode: 'movie' });
        return;
      } else if (action === 'reset') {
        bus.emit('mode:set', { mode: 'home' });
        return;
      } else if (action === 'setMode') {
        const mode = data?.mode;
        if (mode === 'home' || mode === 'movie' || mode === 'sleep' || mode === 'away') {
          bus.emit('mode:set', { mode });
          return;
        }
      } else if (action === 'toggleLights') {
        state.lightsOn = readBoolean(data) ?? !state.lightsOn;
        if (state.lightsOn && state.brightness <= 5) state.brightness = 80;
      } else if (action === 'toggleCurtain') {
        const on = readBoolean(data) ?? state.curtainOpen <= 5;
        state.curtainOpen = on ? 100 : 0;
      } else if (action === 'toggleHvac') {
        state.hvacOn = readBoolean(data) ?? !state.hvacOn;
        if (state.hvacOn && state.hvacMode === '待机') {
          state.hvacMode = '制冷';
          state.targetTemp = 24;
        }
      } else if (action === 'toggleFreshAir') {
        state.freshAir = readBoolean(data) ?? !state.freshAir;
        state.fanLevel = state.freshAir ? Math.max(1, state.fanLevel) : 0;
      }
      break;
    }

    default:
      break;
  }

  publish();
}

/* ------------------------------------------------------------
 * 生命周期
 * ------------------------------------------------------------ */

function initialMetrics(): void {
  setMetric('indoor_temp', 24.6);
  setMetric('indoor_humidity', 52);
  setMetric('pm25', 34);
  setMetric('co2', 620);
  setMetric('comfort_index', 86);
  setMetric('smoke', 0.02);
  setMetric('gas', 0.1);
  setMetric('fire_alarm', 0);
  setMetric('evac_route', 0);
  setMetric('pv_power', 4.7);
  setMetric('home_load', 1.6);
  setMetric('battery_soc', 76);
  setMetric('grid_power', -3.1);
  setMetric('energy_today', 4.6);
  setMetric('carbon_today', 2.6);
  setMetric('rain_reuse', 0);
  setMetric('device_online', 12);
  setMetric('response_latency', 24);
}

initialMetrics();

function onSimulationAction({ module, action, data }: Events['simulation:action']): void {
  dispatchModuleAction(module, action, data);
}

export function startMockFeed(): void {
  if (started) return;
  started = true;

  bus.on('metrics:update', onMetricsUpdate);
  bus.on('simulation:action', onSimulationAction);
  bus.on('mode:set', onModeSet);

  seedHistory();
  tick();

  timer = window.setInterval(tick, TICK_MS);
  console.info('[mockFeed] 模拟数据已启动；收到 metrics:update 的指标将自动切换为实时联动');
}

export function stopMockFeed(): void {
  if (!started) return;
  started = false;
  if (timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
  bus.off('metrics:update', onMetricsUpdate);
  bus.off('simulation:action', onSimulationAction);
  bus.off('mode:set', onModeSet);
  listeners.clear();
}

export function isMockFeedRunning(): boolean {
  return started;
}

/** 根据一组 key 判断数据源徽章：全部实时 / 全部模拟 / 混合 */
export function sourceToneFor(
  keys: readonly string[],
  metrics: Record<string, MetricSample>,
): SourceTone {
  if (keys.length === 0) return 'mock';
  let live = 0;
  for (const key of keys) {
    if (metrics[key]?.source === 'live') live += 1;
  }
  if (live === 0) return 'mock';
  if (live === keys.length) return 'live';
  return 'mixed';
}