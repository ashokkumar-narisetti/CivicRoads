const { chromium } = require('../.cache/acceptance/node_modules/playwright-core'),
  assert = require('assert/strict');
const site = 'http://127.0.0.1:5191';
async function main() {
  const b = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  try {
    const p = await b.newPage({
      isMobile: true,
      hasTouch: true,
      permissions: ['geolocation'],
      geolocation: { latitude: 17.59697, longitude: 78.486203, accuracy: 8 },
    });
    p.setDefaultTimeout(15000);
    await p.route('**/*', (r) => (r.request().url().startsWith(site) ? r.continue() : r.abort()));
    for (const [width, height] of [
      [390, 844],
      [412, 915],
      [915, 412],
      [768, 1024],
      [1366, 768],
    ]) {
      await p.setViewportSize({ width, height });
      for (const path of ['/', '/track', '/officer/login', '/admin/login', '/report']) {
        await p.goto(site + path);
        await p.locator('h1,form').first().waitFor();
        await p.waitForTimeout(125);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), width + path);
      }
      if (width === 412) {
        await p.fill('[name=citizenName]', 'Test Citizen');
        // Inject a deterministic video stream in Edge without using the laptop camera.
        await p.evaluate(() => {
          let tries=0
          navigator.mediaDevices.getUserMedia=async()=>{
            if(++tries===1) throw new DOMException('Denied','NotAllowedError')
            const canvas=document.createElement('canvas')
            canvas.width=640;canvas.height=360
            const ctx=canvas.getContext('2d')
            const stream=canvas.captureStream(12)
            const timer=setInterval(()=>{
              if(!stream.active){clearInterval(timer);return}
              ctx.fillStyle='#475569';ctx.fillRect(0,0,640,360)
              ctx.fillStyle='#eee';ctx.fillText(String(Date.now()),20,20)
            },80)
            window.testStream=stream
            return stream
          }
        })
        await p.getByText('Take photo', { exact: true }).tap()
        await p.getByText(/Camera permission was denied/).waitFor()
        await p.getByText('Take photo', { exact: true }).tap();
        await p.getByText('Capture photo').click();
        await p.getByAltText('Selected pothole photo').waitFor();
        assert(await p.evaluate(()=>!window.testStream.active))
        await p.getByText('Get Current Location', { exact: true }).tap();
        await p.getByText(/GPS within/).waitFor();
        await p.locator('.leaflet-container').waitFor();
        await p.locator('[name=latitude]').fill('17.59697');
        await p.check('[type=checkbox]');
        console.log('emulated camera, preview, GPS and confirmation');
      }
      console.log(width, height, 'passed');
    }
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(
    e.name,
    e.message.slice(0, 280),
    e.stack.split('\n').filter((x) => x.includes('device.cjs:')),
  );
  process.exitCode = 1;
});
