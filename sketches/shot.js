const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const CHS = '/tmp/chs/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = '/data/workspace/forge-app/sketches/shots';
fs.mkdirSync(OUT, { recursive: true });

const variants = [
  { dir: '01-luxury-steampunk', name: '1-luxury-steampunk' },
  { dir: '02-modern-glass', name: '2-modern-glass' },
  { dir: '03-industrial-minimal', name: '3-industrial-minimal' }
];

function shot(v) {
  return new Promise((resolve) => {
    const url = 'file://' + path.join('/data/workspace/forge-app/sketches', v.dir, 'index.html');
    const out = path.join(OUT, v.name + '.png');
    const args = [
      '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--hide-scrollbars', '--force-device-scale-factor=2',
      '--window-size=420,900',
      '--screenshot=' + out,
      url
    ];
    const p = spawn(CHS, args, { stdio: 'pipe' });
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.on('close', (code) => {
      const ok = fs.existsSync(out) && fs.statSync(out).size > 5000;
      console.log(v.name + ' -> ' + (ok ? 'OK ' + fs.statSync(out).size + ' bytes' : 'FAIL code=' + code + ' ' + err.slice(-200)));
      resolve();
    });
  });
}

(async () => {
  for (const v of variants) await shot(v);
  console.log('DONE');
})();
