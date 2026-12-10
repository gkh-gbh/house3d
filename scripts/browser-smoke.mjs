import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

// Start the built app with node scripts/serve-dist.mjs and pass its URL.
const [url, captureDir] = process.argv.slice(2);
if (!url) throw new Error('Usage: node scripts/browser-smoke.mjs <url> [capture-dir]');
const browsers = [
  process.env.HOUSE3D_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];
const executablePath = browsers.find((candidate) => candidate && existsSync(candidate));
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: ['--enable-gpu', '--disable-backgrounding-occluded-windows'],
});
const viewport = { width: 1600, height: 900 };
const page = await browser.newPage({ viewport });
const problems = [];
page.on('pageerror', (error) => problems.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' || /未注册|加载失败|回退到程序化/.test(message.text())) {
    problems.push(message.text());
  }
});
page.on('response', (response) => {
  if (response.status() >= 400) problems.push(response.status() + ' ' + response.url());
});
const snapshots = {};
if (captureDir) mkdirSync(captureDir, { recursive: true });

async function frameSample(name) {
  const stats = await page.evaluate(() => new Promise((finish) => {
    let start;
    let frames = 0;
    function frame(now) {
      start ??= now;
      const elapsed = now - start;
      if (elapsed < 2200) {
        frames += 1;
        requestAnimationFrame(frame);
        return;
      }
      const renderer = window.__engine.renderer;
      const gl = renderer.getContext();
      const gpu = gl.getExtension('WEBGL_debug_renderer_info');
      finish({
        fps: Math.round(frames * 10000 / elapsed) / 10,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        gpu: gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      });
    }
    requestAnimationFrame(frame);
  }));
  snapshots[name] = stats;
  if (captureDir) await page.screenshot({ path: path.join(captureDir, name + '.png') });
}

async function selectPreset(name) {
  const button = page.locator('[data-preset="' + name + '"]');
  await button.click();
  await page.waitForTimeout(1050);
}

async function assertSection(roofVisible, southVisible) {
  await page.waitForFunction(([roof, south]) =>
    window.__scene.getObjectByName('SEC_Roof').visible === roof &&
    window.__scene.getObjectByName('SEC_Wall_South').visible === south,
  [roofVisible, southVisible]);
  const roofPressed = await page.locator('[data-level=no-roof]').getAttribute('aria-pressed');
  const wallPressed = await page.locator('[data-level=no-wall]').getAttribute('aria-pressed');
  assert.equal(roofPressed, String(!roofVisible));
  assert.equal(wallPressed, String(!southVisible));
}

try {
  await page.goto(url);
  await page.waitForFunction(() => window.__scene?.getObjectByName('house_main'), null, { timeout: 35000 });
  assert(await page.evaluate(() => !!window.__scene.getObjectByName('SK_Resident_Male')));
  const position = () => page.evaluate(() => window.__engine.camera.position.toArray());
  const roof = page.locator('[data-level=no-roof]');
  const wall = page.locator('[data-level=no-wall]');
  await frameSample('overview');
  const beforeRotation = await position();
  await page.mouse.move(740, 340);
  await page.mouse.down();
  await page.mouse.move(820, 375, { steps: 7 });
  await page.mouse.up();
  const afterRotation = await position();
  assert(Math.hypot(...beforeRotation.map((value, axis) => value - afterRotation[axis])) > 0.2);
  await page.waitForTimeout(700);
  const distance = () => page.evaluate(() =>
    window.__engine.camera.position.distanceTo(window.__rig.orbit.target));
  const beforeZoom = await distance();
  await page.mouse.wheel(0, -270);
  await page.waitForTimeout(350);
  assert(await distance() < beforeZoom);
  await wall.click();
  await assertSection(true, false);
  await roof.click();
  await assertSection(false, false);
  await wall.click();
  await assertSection(false, true);
  await roof.click();
  await assertSection(true, true);

  await roof.click();
  for (const preset of ['bedroom1', 'bedroom2', 'living', 'cutaway']) {
    await selectPreset(preset);
    if (captureDir) await page.screenshot({ path: path.join(captureDir, preset + '.png') });
    if (preset === 'bedroom1') {
      await page.mouse.click(viewport.width * 0.48, viewport.height * 0.71);
      await page.waitForFunction(() => /床/.test(document.querySelector('#ui-pick-title')?.textContent));
      await page.locator('#ui-pick-close').click();
    }
  }
  const still = await position();
  await page.keyboard.down('w');
  await page.keyboard.down('Space');
  await page.waitForTimeout(310);
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  const afterKeys = await position();
  assert(Math.hypot(...still.map((coordinate, axis) => coordinate - afterKeys[axis])) < 0.05);

  await selectPreset('living');
  const fpv = page.locator('#ui-fpv');
  await fpv.click();
  await page.waitForFunction(() => document.pointerLockElement === document.querySelector('#view'));
  await page.waitForTimeout(470);
  const initialFpv = await position();
  await page.keyboard.down('d');
  await page.keyboard.down('Space');
  await page.waitForTimeout(300);
  await page.keyboard.up('Space');
  await page.keyboard.up('d');
  const moved = await position();
  assert(Math.hypot(moved[0] - initialFpv[0], moved[2] - initialFpv[2]) > 0.12, 'first-person walk');
  assert(Math.abs(moved[1] - 1.6) < 0.06, 'fixed eye height');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.pointerLockElement &&
    document.querySelector('#ui-fpv').getAttribute('aria-pressed') === 'false');

  const drawer = page.locator('#ui-drawer-toggle');
  await drawer.click();
  const reset = page.locator('#ui-reset-btn');
  for (const name of ['safety', 'comfort', 'green', 'smart']) {
    await page.locator('button[data-tab="' + name + '"]').click();
    await page.locator('#ui-demo-btn').click();
    const modulePanel = page.locator('[data-panel="' + name + '"]');
    assert(await modulePanel.isVisible());
    if (name === 'safety') {
      assert.equal(await modulePanel.locator('.ui-overall').getAttribute('data-level'), 'danger');
      await page.waitForFunction(() => window.__scene.getObjectByName('FX_KitchenSmoke')?.visible &&
        window.__scene.getObjectByName('FX_EvacuationRoute')?.visible);
    }
    if (name === 'comfort') {
      await page.waitForFunction(() => window.__scene.getObjectByName('FX_Heatmap_living')?.visible &&
        window.__scene.getObjectByName('FX_Ventilation')?.visible);
      const slider = modulePanel.getByRole('slider').first();
      await slider.focus();
      const prior = await page.locator('#ui-sun').inputValue();
      await slider.press('Home');
      await page.waitForFunction((before) => document.querySelector('#ui-sun').value !== before, prior);
      await page.locator('#ui-demo-btn').click();
    }
    if (name === 'green') {
      const sunny = modulePanel.getByRole('button', { name: '晴天' });
      const rainy = modulePanel.getByRole('button', { name: '雨天' });
      await sunny.click();
      const pv = modulePanel.locator('.ui-stat').filter({ hasText: '光伏发电' }).locator('.ui-stat-value b');
      const sunnyPower = Number(await pv.textContent());
      await rainy.click();
      await page.waitForFunction((limit) => {
        const stat = [...document.querySelectorAll('[data-panel=green] .ui-stat')]
          .find((element) => element.textContent.includes('光伏发电'));
        return Number(stat?.querySelector('.ui-stat-value b')?.textContent) < limit;
      }, sunnyPower - 0.2);
      assert.equal(await rainy.getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => window.__scene.getObjectByName('FX_RoofRain')?.visible);
      await sunny.click();
    }
    if (name === 'smart') {
      const mode = page.locator('#ui-mode-group [data-mode=movie]');
      assert.equal(await mode.getAttribute('aria-pressed'), 'true');
      assert(await modulePanel.textContent().then((text) => text.includes('观影')));
      await page.waitForFunction(() =>
        window.__scene.getObjectByName('FX_SmartScreen')?.material.uniforms.movie.value > 0.85);
    }
    await frameSample(name);
    await reset.click();
    if (name === 'safety') {
      assert.equal(await modulePanel.locator('.ui-overall').getAttribute('data-level'), 'ok');
      await page.waitForFunction(() => !window.__scene.getObjectByName('FX_KitchenSmoke')?.visible);
    }
  }

  assert.deepEqual(problems, []);
  if (captureDir) writeFileSync(path.join(captureDir, 'measurements.json'), JSON.stringify(snapshots, null, 2));
  console.log(JSON.stringify(snapshots, null, 2));
} finally {
  await browser.close();
}
