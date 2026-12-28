// Compare sanitized, local-only benchmark snapshots. Report variability instead
// of treating sub-frame changes as regressions.
const fs = require('fs');
const [a = 'before', b = 'after'] = process.argv.slice(2);
const file = (name) => JSON.parse(fs.readFileSync('performance/' + name + '.json'));
const before = file(a),
  after = file(b);
const round = (x) => Math.round(x * 10) / 10;
function summary(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b),
    n = v.length;
  if (!n) return {};
  return {
    n,
    min: round(v[0]),
    mean: round(v.reduce((s, x) => s + x, 0) / n),
    median: round((v[Math.floor(n / 2)] + v[Math.floor((n - 1) / 2)]) / 2),
    p95: n >= 20 ? round(v[Math.ceil(n * 0.95) - 1]) : undefined,
    max: round(v[n - 1]),
  };
}
const warnings = [],
  records = [];
function compare(name, left, right, target) {
  const old = summary(left),
    now = summary(right);
  if (!now.n || !old.n) throw Error('Missing sample ' + name);
  const improvement = old.median ? round(100 * (1 - now.median / old.median)) : null;
  const status = target == null ? 'Measured' : now.median < target ? 'Pass' : 'Over';
  records.push({ name, old, now, improvement, target, status });
  if (status === 'Over' || now.median > old.median * 1.25 + 30) warnings.push(name + ' median ' + now.median);
}
const samples = (d, mode) => d.samples.filter((x) => x.mode === mode);
for (const mode of ['production', 'development']) {
  const left = samples(before, mode),
    right = samples(after, mode);
  for (const key of new Set(left.map((x) => x.key))) {
    const v = (rows) => rows.filter((x) => x.key === key).map((x) => x.ms);
    const budget =
      key.includes('login') || key.includes('dashboard')
        ? 1500
        : key.includes('details')
          ? 1000
          : key.includes('complaints')
            ? 800
            : ['home', 'search'].includes(key) || /PDF|restore/.test(key)
              ? null
              : 300;
    compare(mode + ' ' + key, v(left), v(right), budget);
  }
  for (const k of ['fcp', 'lcp', 'ttfb']) {
    const extract = (d) => d.browser.filter((x) => x.mode === mode).map((x) => x[k]);
    if (extract(before).every(Boolean) && extract(after).every(Boolean))
      compare(mode + ' ' + k, extract(before), extract(after));
  }
  for (const k of ['duplicates', 'api', 'refresh']) {
    const total = (rows) => rows.reduce((s, x) => s + x[k], 0);
    compare(mode + ' ' + k, [total(left)], [total(right)]);
    if (total(right) > total(left)) warnings.push(mode + ' ' + k + ' increased');
  }
  const fb = (rows) => rows.map((x) => x.feedback).filter((x) => x != null);
  compare(mode + ' feedback', fb(left), fb(right), 100);
  const requests = (d) => d.requests.filter((x) => x.phase === mode);
  const calls = (r) => Object.values(r.counts).reduce((s, x) => s + x, 0);
  for (const [label, get] of [
    ['API', (x) => x.total],
    ['Prisma calls', calls],
    ['authentication', (x) => x.ms.auth],
  ]) {
    const extract = (d) => requests(d).map(get);
    compare(mode + ' ' + label, extract(before), extract(after), label === 'API' ? 500 : null);
  }
  const sum = (d) => requests(d).reduce((s, x) => s + calls(x), 0);
  compare(mode + ' total Prisma calls', [sum(before)], [sum(after)]);
  if (sum(after) > sum(before) * 1.1) warnings.push('More database operations');
  if (requests(after).some((x) => x.status >= 400)) warnings.push('Unexpected HTTP error');
  if (Math.max(...right.map((x) => x.heap)) > Math.max(...left.map((x) => x.heap)) * 1.5)
    warnings.push('JS heap grew over 50%');
}
for (const size of [100, 1000, 10000])
  for (const op of ['list', 'lastPage', 'officerList', 'dashboard', 'officerDashboard']) {
    compare(
      size + ' ' + op,
      before.scale[size][op],
      after.scale[size][op],
      op.toLowerCase().includes('dashboard') ? 1500 : 800,
    );
  }
const initial = (name) => file(name + '-bundle').initial;
compare('Initial JS bytes', [initial(a)], [initial(b)], 350000);
if (after.process.rss > before.process.rss * 1.5) warnings.push('Node RSS grew over 50%');
const report = [
  '# Local performance results',
  '',
  'Milliseconds unless indicated. Improvements are percentages of the baseline median. P95 requires at least 20 samples.',
  '',
  '| Operation | n before / after | Before min / mean / P50 / P95 / max | After min / mean / P50 / P95 / max | Improvement | Target | Result |',
  '|---|---|---|---|---|---|---|',
];
const row = (s) => [s.min, s.mean, s.median, s.p95 ?? '-', s.max].join(' / ');
for (const r of records)
  report.push(
    '| ' +
      [
        r.name,
        r.old.n + ' / ' + r.now.n,
        row(r.old),
        row(r.now),
        (r.improvement ?? '-') + '%',
        r.target ?? '-',
        r.status,
      ].join(' | ') +
      ' |',
  );
const base = 'performance/' + a + '-vs-' + b;
fs.writeFileSync(base + '.md', report.join('\n') + '\n');
fs.writeFileSync(base + '.json', JSON.stringify({ records, warnings }, null, 2));
console.log(base, warnings);
if (process.env.PERF_STRICT === '1' && warnings.length) process.exitCode = 1;
