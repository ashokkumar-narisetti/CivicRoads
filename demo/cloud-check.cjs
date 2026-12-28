require('../backend/src/env');
const { storage, validateImage } = require('../backend/src/middlewares/upload.middleware'),
  sharp = require(require.resolve('sharp', { paths: [__dirname + '/../backend'] })),
  { randomUUID } = require('crypto'),
  assert = require('assert/strict');
async function check() {
  for (const kind of ['citizen', 'repair']) {
    const id = 'civicroads-verification/' + kind + '-' + randomUUID();
    const file = {
      mimetype: 'image/png',
      buffer: await sharp({
        create: { width: 320, height: 240, channels: 3, background: kind === 'repair' ? 'navy' : 'orange' },
      })
        .png()
        .toBuffer(),
    };
    assert(await validateImage(file));
    await storage.save(file, id);
    try {
      assert(file.path.startsWith('https://') && file.path.includes(id));
    } finally {
      await storage.remove(id);
    }
    console.log(kind, 'verified and cleaned');
  }
}
check().catch((e) => {
  console.error(e.name, e.message === 'Upload failed' ? 'Upload failed' : 'Check or cleanup failed');
  process.exitCode = 1;
});
