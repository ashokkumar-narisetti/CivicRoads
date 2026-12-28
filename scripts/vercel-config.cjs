// Run in a clean export before uploading to Vercel.
const fs = require('node:fs');
const api = new URL(process.env.API_ORIGIN);
if (api.protocol !== 'https:' || api.origin !== process.env.API_ORIGIN ||
    !api.hostname.endsWith('.onrender.com')) throw Error('Expected the verified Render API origin');
fs.writeFileSync('vercel.json', JSON.stringify({
  framework: null,
  installCommand: 'npm ci',
  buildCommand: 'npm run generate -w @repo/database && npm run build -w @repo/web',
  outputDirectory: 'frontend/dist',
  headers: [
    {source: '/assets/(.*)', headers: [{key:'Cache-Control', value:'public,max-age=31536000,immutable'}]},
    {source: '/api/(.*)', headers: [{key:'Cache-Control',value:'private,no-store'}]}
  ],
  rewrites: [
    {source: '/api/:path*', destination: api.origin + '/api/:path*'},
    {source: '/(.*)',destination: '/index.html'}
  ]
}, null, 2), {flag: 'wx'});
