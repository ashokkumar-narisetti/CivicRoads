const { spawn } = require('node:child_process');
const { resolve } = require('node:path');

const python = resolve(__dirname, process.platform === 'win32'
  ? '.venv/Scripts/python.exe' : '.venv/bin/python');
const child = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1',
  '--port', '8000', '--no-access-log'], {stdio:'inherit'});
child.on('error', () => {
  console.error('Cannot start Python. Check the ai-service virtual environment.');
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
