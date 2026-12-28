const fs = require('fs'),
  z = require('zlib'),
  path = require('path');
const root = 'frontend/dist';
const html = fs.readFileSync(root + '/index.html', 'utf8');
const chunks = [...html.matchAll(/\/assets\/([^"']+\.js)/g)].map((m) => m[1]);
if (!chunks.length) throw Error('Build frontend first');
const sizes = chunks.map((name) => {
  const file = fs.readFileSync(path.join(root, 'assets', name));
  return { name, bytes: file.length, gzip: z.gzipSync(file).length };
});
const result = {
  initial: sizes.reduce((a, b) => a + b.bytes, 0),
  gzip: sizes.reduce((a, b) => a + b.gzip, 0),
  sizes,
};
console.log(result);
if (process.argv[2])
  fs.writeFileSync('performance/' + process.argv[2] + '-bundle.json', JSON.stringify(result, null, 2));
