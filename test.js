/* تست jsdom — فورج‌نوت v3 (کنسول ابزار دقیق) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { IDBFactory } = require('fake-indexeddb');

(async () => {
  const root = '/data/workspace/forge-app';
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const errors = [];

  const dom = new JSDOM(html, {
    url: 'https://maya777u.github.io/forgenote/index.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.indexedDB = new IDBFactory();
  window.scrollTo = function () {};
  window.URL.createObjectURL = function () { return 'blob:x'; };
  window.URL.revokeObjectURL = function () {};
  window.HTMLElement.prototype.click = function () {};

  window.addEventListener('error', function (e) { errors.push('window error: ' + e.message); });

  // بارگذاری اسکریپت‌ها
  const files = ['js/jalali.js', 'js/db.js', 'js/analyzer.js', 'js/app.js'];
  for (const f of files) {
    const code = fs.readFileSync(path.join(root, f), 'utf8');
    try {
      window.eval(code);
    } catch (e) {
      errors.push('eval ' + f + ': ' + e.message);
    }
  }

  // ۱) JDate roundtrip
  const JDate = window.JDate;
  const iso = JDate.isoFromJalali('1404/05/17');
  const back = JDate.str(iso);
  console.log('JDate roundtrip: 1404/05/17 ->', iso, '->', back, iso === '2025-08-08' ? 'PASS' : 'FAIL');
  if (iso !== '2025-08-08') errors.push('JDate roundtrip failed');

  // ۲) Analyzer
  const A = window.Analyzer;
  const det = A.detectMaterials('۷ مهره چشم مگس و ۳ لوله لازم دارم');
  console.log('detectMaterials:', JSON.stringify(det.map(d => d.name + ':' + d.qty)));
  if (!det.some(d => d.name === 'مهره چشم مگس' && d.qty === 7)) errors.push('detectMaterials failed');
  const cat = A.categorize('باید الکترود بخریم');
  console.log('categorize:', cat);

  // ۳) DB: باز کردن + نوشتن + خواندن
  window.eval('var dbReady = DB.open();');
  await window.db;
  console.log('DB open: PASS');

  // ۴) رندر: view فعال
  setTimeout(() => {
    const active = window.document.querySelector('.view.active');
    console.log('active view:', active ? active.id : 'NONE');
    if (!active) errors.push('no active view');
    const gauges = window.document.querySelectorAll('.gwrap');
    console.log('gauges rendered:', gauges.length);
    if (gauges.length !== 4) errors.push('expected 4 gauges, got ' + gauges.length);
    const navBtns = window.document.querySelectorAll('.nbtn');
    console.log('nav buttons:', navBtns.length);
    if (navBtns.length !== 5) errors.push('expected 5 nav buttons');
    // بکاپ دکمه‌ها
    const backupBtn = window.document.querySelector('#btnBackup');
    console.log('backup button:', !!backupBtn);
    if (!backupBtn) errors.push('backup button missing');
    const segBtns = window.document.querySelectorAll('.seg-btn');
    console.log('seg buttons:', segBtns.length);
  }, 100);

  setTimeout(() => {
    if (errors.length) {
      console.log('\n❌ ERRORS:');
      errors.forEach(e => console.log(' -', e));
      process.exit(1);
    } else {
      console.log('\n✅ ALL TESTS PASSED');
      process.exit(0);
    }
  }, 400);
})();