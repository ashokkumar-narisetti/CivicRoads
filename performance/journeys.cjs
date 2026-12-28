module.exports = async ({ browser, mode, iteration, data, password, step }) => {
  const site = 'http://127.0.0.1:' + (mode === 'production' ? 4178 : 4177);
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(15000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  if (process.env.PERF_ALLOW_NETWORK !== '1') {
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['https://*'] });
  }
  await page.addInitScript(() => {
    window.perf = { lcp: 0, events: [], long: [] };
    for (const type of ['largest-contentful-paint', 'longtask', 'event'])
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          if (type === 'largest-contentful-paint') window.perf.lcp = e.startTime;
          else if (type === 'event') {
            if (e.interactionId) window.perf.events.push(e.duration);
          } else window.perf.long.push(e.duration);
      }).observe({ type, buffered: true, durationThreshold: 16 });
  });
  let calls = [],
    active = new Set(),
    current;
  const name = (r) => new URL(r.url()).pathname.replace(/(complaints\/)[^/]+/, '$1:id');
  page.on('request', (r) => {
    if (r.url().includes(':3117/api/')) {
      active.add(r);
      calls.push(name(r));
    }
  });
  for (const ev of ['requestfailed', 'requestfinished']) page.on(ev, (r) => active.delete(r));
  page.on('response', (r) => {
    if (r.url().includes(':3117/api/') && r.status() >= 400)
      console.error('status', r.status(), new URL(r.url()).pathname.split('/').slice(0, 4).join('/'));
  });
  const metrics = async () =>
    Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  async function run(key, fn, selector) {
    step(key);
    calls = [];
    const before = await metrics();
    const t = performance.now();
    await fn();
    if (selector) await page.locator(selector).first().waitFor();
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    while (active.size) {
      if (performance.now() - t > 20000) throw Error('API did not settle');
      await new Promise((r) => setTimeout(r, 5));
    }
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    const ms = performance.now() - t,
      after = await metrics();
    const pageStats = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource'),
        api = resources
          .filter((r) => r.name.includes(':3117/api/'))
          .map((r) => [
            new URL(r.name).pathname.split('/').slice(0, 4).join('/'),
            Math.round(r.startTime),
            Math.round(r.duration),
          ]);
      const out = {
        waterfall: api,
        interactions: window.perf.events.splice(0),
        longTasks: window.perf.long.splice(0),
        assetTiming: resources
          .filter((r) => ['link', 'img', 'css'].includes(r.initiatorType))
          .map((r) => [r.initiatorType, Math.round(r.startTime), Math.round(r.duration)]),
        react: performance
          .getEntriesByType('measure')
          .filter((e) => e.name.startsWith('react-'))
          .reduce((s, e) => s + e.duration, 0),
        feedback: window.feedback,
        images: resources.filter((r) => r.initiatorType === 'img').map((r) => r.duration),
        resources: resources.length,
      };
      window.feedback = null;
      performance.clearMeasures();
      performance.clearResourceTimings();
      return out;
    });
    data.samples.push({
      mode,
      iteration,
      key,
      ms,
      api: calls.length,
      duplicates: calls.length - new Set(calls).size,
      refresh: calls.filter((x) => x.includes('refresh')).length,
      js: (after.ScriptDuration - (key.includes('restore') ? 0 : before.ScriptDuration)) * 1000,
      heap: after.JSHeapUsedSize,
      ...pageStats,
    });
  }
  const click = async (selector) => {
    const loc = page.locator(selector).first();
    await loc.waitFor();
    await loc.evaluate((el) => {
      el.addEventListener(
        'click',
        () => {
          const t = performance.now();
          const observer = new MutationObserver(() => {
            observer.disconnect();
            requestAnimationFrame(() => (window.feedback = performance.now() - t));
          });
          observer.observe(document.body, { childList: true, attributes: true, subtree: true });
        },
        { once: true },
      );
      el.click();
    });
  };
  const link = (path) => click('a[href="' + path + '"]');
  await run('home', () => page.goto(site), 'a[href="/report"]');
  const initial = await page.evaluate(() => ({
    ttfb: performance.getEntriesByType('navigation')[0].responseStart,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    ...window.perf,
  }));
  data.browser.push({ mode, iteration, ...initial });
  await run('report', () => link('/report'), '[name=citizenName]');
  await page.goto(site);
  await run('track', () => link('/track'), '[name=complaintCode]');
  await page.fill('[name=complaintCode]', 'CR-10000001');
  await run('timeline', () => click('[type=submit]'), 'text=Status Timeline');
  for (const role of ['officer', 'admin']) {
    const base = '/' + role + '/';
    await page.goto(site + base + 'login');
    await page.fill('[name=email]', 'perf-' + role + '@example.invalid');
    await page.fill('[name=password]', password);
    const ready = role === 'admin' ? 'text=Total Complaints' : 'text=Total assigned';
    await run(role + ' login', () => click('[type=submit]'), ready);
    const route = async (path, sel) => run(role + ' ' + path, () => link(base + path), sel);
    if (role === 'admin') {
      await route('municipalities', 'table');
      await route('officers', 'table');
    }
    await route('complaints', 'table tbody tr');
    await run(
      role + ' details',
      () => click('table a[href*="/complaints/"]'),
      'img[alt="Original road report"]',
    );
    if (role === 'admin') {
      await route('reassignment', 'table tbody tr');
      await route('ai-monitoring', 'text=Inference service');
      await route('audit-logs', 'table');
      await route('settings', 'input[name=confidence]');
      await route('work-orders', 'table');
      await route('complaints', 'table tbody tr');
      await run(
        'pagination',
        () => page.getByRole('button', { name: 'Next', exact: true }).click(),
        'text=/page 2/i',
      );
      await run(
        'search',
        () =>
          page
            .locator('input[placeholder="Tracking ID or address"]')
            .pressSequentially('10000001', { delay: 30 }),
        'text=/1 results/',
      );
    }
    await route('analytics', ready);
    const chart = page
      .getByText(role === 'admin' ? 'Submission trends' : 'Complaint submissions', { exact: true })
      .first();
    await chart.scrollIntoViewIfNeeded();
    await chart.locator('..').locator('.recharts-wrapper').waitFor();

    await route('reports', 'text=Download PDF');
    await run(role + ' PDF', async () => {
      const d = page.waitForEvent('download');
      await page.getByText('Download PDF', { exact: true }).click();
      await (await d).path();
    });
    await route('notifications', role === 'admin' ? 'table' : 'text=Mark all as read');
    await route('profile', 'main h1');
    await route('dashboard', ready);
    await run(role + ' restore', () => page.reload(), ready);
    await run(role + ' logout', () => page.getByText('Sign out', { exact: true }).click(), '[name=email]');
  }
  await page.close();
};
