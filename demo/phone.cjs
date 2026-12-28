const ips = Object.values(require('os').networkInterfaces())
  .flat()
  .filter(
    (a) =>
      a.family === 'IPv4' && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
  )
  .map((a) => a.address);
const wifi = require('os')
  .networkInterfaces()
  ['Wi-Fi']?.find((x) => ips.includes(x.address))?.address;
if (!wifi && ips.length !== 1 && !process.argv[2]) {
  console.error('Choose the trusted Wi-Fi IPv4 address with npm run demo:phone -- ADDRESS', ips);
  process.exit(1);
}
process.env.DEMO_IP = process.argv[2] || wifi || ips[0];
process.argv.push('phone');
require('./server.cjs');
