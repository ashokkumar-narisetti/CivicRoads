const cp = require('child_process');
cp.execFileSync(
  process.execPath,
  ['../node_modules/vite/bin/vite.js', 'build', '--outDir', '../.cache/demo-web', '--emptyOutDir'],
  {
    cwd: 'frontend',
    env: { ...process.env, VITE_API_URL: '/api', VITE_ENABLE_GALLERY: 'true', VITE_ACADEMIC: '1' },
    stdio: 'inherit',
  },
);
