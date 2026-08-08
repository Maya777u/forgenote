/* ============================================================
 * ForgeNote v3 — اپ اصلی (تم کنسول ابزار دقیق)
 * صفحات: dashboard / notes / materials / products / settings
 * قابلیت‌ها: گیج‌ها، بکاپ/بازیابی JSON، سینک گیت‌هاب، نمودار هفتگی
 * ============================================================ */
(function () {
  'use strict';

  const $ = function (sel) { return document.querySelector(sel); };
  const $$ = function (sel) { return Array.from(document.querySelectorAll(sel)); };

  const state = {
    view: 'dashboard',
    matFilter: 'all',
    notes: [],
    materials: [],
    products: [],
    pendingSuggestions: [],
    deferredPrompt: null,
    gh: { user: '', token: '', repo: '' }
  };

  const STORES = ['notes', 'materials', 'products', 'purchases', 'meta'];
  const GH_DATA_FILE = 'forgenote-data.json';

  /* ---------------- Toast ---------------- */
  let toastTimer = null;
  function toast(msg, type) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type || 'info');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  /* ---------------- Navigation ---------------- */
  function switchView(name) {
    state.view = name;
    $$('.view').forEach(function (v) { v.classList.remove('active'); });
    const target = $('#view-' + name);
    if (target) target.classList.add('active');
    $$('.nbtn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.view === name);
    });
    renderAll();
  }

  /* ---------------- Init ---------------- */
  async function init() {
    bindEvents();
    setTimeout(hideSplash, 900);

    try { await DB.open(); } catch (e) { toast('خطا در باز کردن دیتابیس', 'err'); return; }
    // تنظیمات گیت‌هاب از meta
    state.gh = {
      user: (await DB.getMeta('gh_user', '')), 
      token: (await DB.getMeta('gh_token', '')),
      repo: (await DB.getMeta('gh_repo', ''))
    };
    await loadAll();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredPrompt = e;
      $('#installBtn').hidden = false;
    });
    const dot = $('#onlineDot');
    function upd() { dot.classList.toggle('off', !navigator.onLine); }
    window.addEventListener('online', upd);
    window.addEventListener('offline', upd);
    upd();

    renderAll();
    greeting();
    updateHdrDate();
    updateGhStatus();
  }

  function greeting() {
    const h = new Date().getHours();
    let g = 'سلام استاد 👋';
    if (h < 12) g = 'صبح بخیر استاد ☀️';
    else if (h < 17) g = 'ظهر بخیر استاد 🌤️';
    else if (h < 21) g = 'عصر بخیر استاد 🌆';
    else g = 'شب بخیر استاد 🌙';
    $('#greetingText').textContent = g;
  }

  function updateHdrDate() {
    const el = $('#hdrDate');
    if (el) el.textContent = JDate.str(new Date().toISOString().slice(0, 10));
  }

  function hideSplash() {
    const s = $('#splash');
    if (s) s.classList.add('hidden');
  }

  async function loadAll() {
    state.notes = await DB.getAll('notes');
    state.materials = await DB.getAllMaterials();
    state.products = await DB.getAll('products');
    state.notes.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    state.products.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  }

  function bindEvents() {
    $$('.nbtn').forEach(function (b) {
      b.addEventListener('click', function () { switchView(b.dataset.view); });
    });
    $$('[data-open-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { openModal(btn.dataset.openModal); });
    });
    $$('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(btn.dataset.closeModal); });
    });
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(m.id); });
    });
    $('#noteForm').addEventListener('submit', saveNoteForm);
    $('#materialForm').addEventListener('submit', saveMaterialForm);
    $('#productForm').addEventListener('submit', saveProductForm);
    $('#confirmYes').addEventListener('click', doConfirmDelete);
    $('#noteSearch').addEventListener('input', renderNotes);
    $('#materialSearch').addEventListener('input', renderMaterials);
    $$('.seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.matFilter = b.dataset.seg;
        $$('.seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderMaterials();
      });
    });
    $('#installBtn').addEventListener('click', function () {
      if (state.deferredPrompt) {
        state.deferredPrompt.prompt();
        state.deferredPrompt = null;
        $('#installBtn').hidden = true;
      }
    });

    // ———— تنظیمات: بکاپ ————
    $('#btnBackup').addEventListener('click', doBackup);
    $('#btnRestore').addEventListener('click', function () { $('#restoreFile').click(); });
    $('#restoreFile').addEventListener('change', doRestore);

    // ———— تنظیمات: گیت‌هاب ————
    $('#btnGhSave').addEventListener('click', ghSave);
    $('#btnGhSync').addEventListener('click', ghSync);
    $('#btnGhClear').addEventListener('click', ghClear);
  }

  /* ---------------- Modal helpers ---------------- */
  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  /* ============================================================
   * RENDER
   * ============================================================ */
  function renderAll() {
    renderDashStats();
    renderDashMaterials();
    renderDashProducts();
    renderDashCats();
    renderWeekChart();
    renderWarnbar();
    renderNotes();
    renderMaterials();
    renderProducts();
  }

  /* ---------------- گیج‌ها ---------------- */
  function gaugeSVG(hue) {
    return '<svg class="gauge-svg" viewBox="0 0 120 120">' +
      '<defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d321d"/><stop offset="1" stop-color="#18120c"/></linearGradient></defs>' +
      '<circle cx="60" cy="60" r="48" fill="url(#gg)" stroke="#5a4a28" stroke-width="2"/>' +
      '<path d="M 22 84 A 48 48 0 0 1 98 84" fill="none" stroke="' + hue + '" stroke-width="5" stroke-linecap="round" opacity=".7"/>' +
      '<path d="M 60 60 L ' + p + '" stroke="#e8c56a" stroke-width="3.5" stroke-linecap="round"/>' +
      '<circle cx="60" cy="60" r="5" fill="#e8c56a"/></svg>';
  }

  function renderDashStats() {
    const needQty = state.materials
      .filter(function (m) { return m.status === 'need'; })
      .reduce(function (a, m) { return a + m.qty; }, 0);
    const invQty = state.materials
      .filter(function (m) { return m.status === 'inventory'; })
      .reduce(function (a, m) { return a + m.qty; }, 0);
    const productsThisMonth = state.products.filter(function (p) {
      return JDate.monthKey(p.date) === JDate.currentMonthKey();
    }).length;

    const gauges = [
      { lbl: 'یادداشت‌ها', val: state.notes.length, sub: 'کل یادداشت', hue: '#5cb85c', p: '82 40' },
      { lbl: 'نیاز خرید', val: needQty, sub: 'مورد', hue: '#d9534f', p: '38 44' },
      { lbl: 'موجودی', val: invQty, sub: 'قلم کالا', hue: '#e0a830', p: '64 30' },
      { lbl: 'این ماه', val: productsThisMonth, sub: 'مجسمه', hue: '#5cb85c', p: '74 34' }
    ];

    $('#gaugeGrid').innerHTML = gauges.map(function (g) {
      return '<div class="gwrap">' +
        '<div class="glabel">' + g.lbl + '</div>' +
        '<svg class="gauge-svg" viewBox="0 0 120 120">' +
        '<defs><linearGradient id="gg' + g.lbl + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d321d"/><stop offset="1" stop-color="#18120c"/></linearGradient></defs>' +
        '<circle cx="60" cy="60" r="48" fill="url(#gg' + g.lbl + ')" stroke="#5a4a28" stroke-width="2"/>' +
        '<path d="M 22 84 A 48 48 0 0 1 98 84" fill="none" stroke="' + g.hue + '" stroke-width="5" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M 60 60 L ' + g.p + '" stroke="#e8c56a" stroke-width="3.5" stroke-linecap="round"/>' +
        '<circle cx="60" cy="60" r="5" fill="#e8c56a"/></svg>' +
        '<div class="gval" style="color:' + (g.lbl === 'نیاز خرید' && g.val > 0 ? '#d9534f' : '') + '">' + JDate.toFa(g.val) + '</div>' +
        '<div class="gsub">' + g.sub + '</div></div>';
    }).join('');

    $$('#gaugeGrid .gwrap').forEach(function (el, i) {
      el.addEventListener('click', function () {
        switchView(i === 0 ? 'notes' : (i === 3 ? 'products' : 'materials'));
      });
    });
  }

  async function renderDashMaterials() {
    const sum = await DB.getInventorySummary();
    const inv = sum.inventory || {}, need = sum.need || {}, cons = sum.consumed || {};
    const invEntries = Object.entries(inv).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 4);
    const needEntries = Object.entries(need).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 4);
    const consEntries = Object.entries(cons).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 2);

    let html = '';
    if (!invEntries.length && !needEntries.length && !consEntries.length) {
      html = '<div class="empty small">هنوز مادی ثبت نشده. از بخش «مواد» شروع کن 🔩</div>';
    } else {
      if (needEntries.length) {
        html += '<div class="dash-sec-title">🛒 NEED — نیاز به خرید:</div>';
        html += needEntries.map(function (e) {
          return '<div class="mrow"><div class="n"><b>' + esc(e[0]) + '</b></div><span class="q need">' + JDate.toFa(e[1]) + '</span></div>';
        }).join('');
      }
      if (invEntries.length) {
        html += '<div class="dash-sec-title">🏪 INV — موجودی انبار:</div>';
        html += invEntries.map(function (e) {
          return '<div class="mrow"><div class="n"><b>' + esc(e[0]) + '</b></div><span class="q inv">' + JDate.toFa(e[1]) + '</span></div>';
        }).join('');
      }
      if (consEntries.length) {
        html += '<div class="dash-sec-title">♻️ CON — مصرف‌شده:</div>';
        html += consEntries.map(function (e) {
          return '<div class="mrow"><div class="n"><b>' + esc(e[0]) + '</b></div><span class="q cons">' + JDate.toFa(e[1]) + '</span></div>';
        }).join('');
      }
    }
    $('#dashMaterials').innerHTML = html;
  }

  function renderDashProducts() {
    const cur = JDate.currentMonthKey(), prev = JDate.prevMonthKey();
    const curCount = state.products.filter(function (p) { return JDate.monthKey(p.date) === cur; }).length;
    const prevCount = state.products.filter(function (p) { return JDate.monthKey(p.date) === prev; }).length;
    const total = state.products.reduce(function (a, p) { return a + p.count; }, 0);
    const diff = curCount - prevCount;
    const diffTxt = diff > 0 ? '▲ +' + JDate.toFa(diff) : (diff < 0 ? '▼ ' + JDate.toFa(diff) : '—');

    $('#dashProducts').innerHTML =
      '<div class="parts">' +
      '<div class="part"><b>' + JDate.toFa(curCount) + '</b><span>این ماه</span></div>' +
      '<div class="part"><b>' + JDate.toFa(prevCount) + '</b><span>ماه قبل</span></div>' +
      '<div class="part"><b class="d">' + diffTxt + '</b><span>تغییر</span></div>' +
      '<div class="part"><b>' + JDate.toFa(total) + '</b><span>مجموع</span></div>' +
      '</div>';
  }

  function renderDashCats() {
    const cats = {};
    state.notes.forEach(function (n) {
      const c = n.category || 'سایر';
      cats[c] = (cats[c] || 0) + 1;
    });
    const entries = Object.entries(cats).sort(function (a, b) { return b[1] - a[1]; });
    let html = '';
    if (!entries.length) {
      html = '<div class="empty small">هنوز یادداشتی نیست</div>';
    } else {
      const max = entries[0][1];
      html = entries.map(function (e) {
        const pct = Math.max(8, Math.round(e[1] / max * 100));
        return '<div class="cat"><span class="cn">' + esc(e[0]) + '</span>' +
          '<div class="cat-bar"><div class="cat-fill" style="width:' + pct + '%"></div></div>' +
          '<b>' + JDate.toFa(e[1]) + '</b></div>';
      }).join('');
    }
    $('#dashCats').innerHTML = html;
  }

  /* ---------------- ویجت فعالیت هفتگی ---------------- */
  function renderWeekChart() {
    const panel = $('#weekPanel');
    const today = new Date();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today - i * 86400000);
      days.push(d.toISOString().slice(0, 10));
    }
    const counts = days.map(function (d) {
      return state.notes.filter(function (n) { return (n.date || '') === d; }).length;
    });
    const hasAny = counts.some(function (c) { return c > 0; });
    if (!hasAny) { panel.style.display = 'none'; return; }
    panel.style.display = 'block';

    const max = Math.max.apply(null, counts.concat([1]));
    const names = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
    $('#weekChart').innerHTML = counts.map(function (c, i) {
      const h = Math.max(4, Math.round(c / max * 100));
      const todayCls = i === 6 ? ' today' : '';
      return '<div class="wk-col' + todayCls + '">' +
        '<div class="wk-bar" style="height:' + h + '%" title="' + JDate.toFa(c) + ' یادداشت"></div>' +
        '<span class="wk-lbl">' + names[i] + '</span></div>';
    }).join('');
  }

  /* ---------------- نوار هشدار ---------------- */
  function renderWarnbar() {
    const needQty = state.materials
      .filter(function (m) { return m.status === 'need'; })
      .reduce(function (a, m) { return a + m.qty; }, 0);
    $('#warnNeed').textContent = 'نیاز خرید: ' + JDate.toFa(needQty);

    // ماده‌ای که نیاز خریدش بالاتر از موجودیه → هشدار
    const low = state.materials.find(function (m) {
      return m.status === 'need' && m.qty >= 5;
    });
    const wrap = $('#warnLowWrap');
    if (low) {
      wrap.style.display = 'flex';
      $('#warnLow').textContent = low.name + ' تمام شد';
    } else {
      wrap.style.display = 'none';
    }
  }

  /* ---------------- Notes ---------------- */
  function renderNotes() {
    const q = ($('#noteSearch').value || '').trim();
    let list = state.notes;
    if (q) {
      list = list.filter(function (n) {
        return (n.title || '').includes(q) || (n.body || '').includes(q) || (n.summary || '').includes(q);
      });
    }
    const el = $('#notesList');
    if (!list.length) {
      el.innerHTML = '<div class="empty">یادداشتی نیست. اولین یادداشتت را بنویس ✍️</div>';
      return;
    }
    el.innerHTML = list.map(function (n) {
      const pinned = n.pinned ? '📌 ' : '';
      const cat = n.category || 'سایر';
      return '<div class="card note-card' + (n.pinned ? ' pinned' : '') + '" data-id="' + n.id + '">' +
        '<div class="card-top">' +
        '<span class="badge cat-' + cssClass(cat) + '">' + esc(cat) + '</span>' +
        '<span class="card-date">' + JDate.pretty(n.date) + '</span>' +
        '</div>' +
        '<div class="card-title">' + pinned + esc(n.title || 'بدون عنوان') + '</div>' +
        (n.body ? '<div class="card-body">' + esc(n.summary || n.body) + '</div>' : '') +
        '<div class="card-actions">' +
        '<button class="mini-btn" data-act="pin" title="سنجاق">📌</button>' +
        '<button class="mini-btn" data-act="edit" title="ویرایش">✏️</button>' +
        '<button class="mini-btn danger" data-act="del" title="حذف">🗑️</button>' +
        '</div></div>';
    }).join('');

    $$('#notesList .note-card').forEach(function (card) {
      card.querySelectorAll('[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const id = +card.dataset.id;
          const act = btn.dataset.act;
          if (act === 'pin') togglePin(id);
          else if (act === 'edit') editNote(id);
          else if (act === 'del') askDelete('notes', id, 'این یادداشت حذف شود؟');
        });
      });
    });
  }

  function cssClass(name) {
    return String(name).replace(/\s+/g, '-');
  }

  /* ---------------- Materials ---------------- */
  function renderMaterials() {
    const q = ($('#materialSearch').value || '').trim();
    let list = state.materials;
    if (state.matFilter !== 'all') list = list.filter(function (m) { return m.status === state.matFilter; });
    if (q) list = list.filter(function (m) { return (m.name || '').includes(q); });

    const el = $('#materialsList');
    if (!list.length) {
      el.innerHTML = '<div class="empty">' + (state.matFilter === 'all' ? 'مادی ثبت نشده. اولین ماده را اضافه کن 🔩' : 'موردی در این دسته نیست') + '</div>';
      return;
    }
    el.innerHTML = list.map(function (m) {
      const st = m.status;
      const badge = st === 'inventory' ? 'inv' : (st === 'need' ? 'need' : 'cons');
      const lbl = st === 'inventory' ? '🏪 موجودی' : (st === 'need' ? '🛒 نیاز خرید' : '♻️ مصرف');
      const fam = m.family ? '<span class="mat-family">' + esc(m.family) + '</span>' : '';
      return '<div class="mat-card" data-id="' + m.id + '">' +
        '<div class="mat-main">' +
        '<div><div class="mat-name">' + esc(m.name) + '</div>' +
        '<div class="mat-lbl">' + lbl + '</div></div>' +
        fam +
        '<span class="mat-qty ' + badge + '">' + JDate.toFa(m.qty) + ' ' + esc(m.unit || 'عدد') + '</span>' +
        '</div>' +
        '<div class="mat-actions">' +
        '<button class="mini-btn" data-act="edit" title="ویرایش">✏️</button>' +
        '<button class="mini-btn danger" data-act="del" title="حذف">🗑️</button>' +
        '</div></div>';
    }).join('');

    $$('#materialsList .mat-card').forEach(function (card) {
      card.querySelectorAll('[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const id = +card.dataset.id;
          if (btn.dataset.act === 'edit') editMaterial(id);
          else if (btn.dataset.act === 'del') askDelete('materials', id, 'این ماده حذف شود؟');
        });
      });
    });
  }

  /* ---------------- Products ---------------- */
  function renderProducts() {
    const el = $('#productsList');
    if (!state.products.length) {
      el.innerHTML = '<div class="empty">هنوز مجسمه‌ای ثبت نکردی 🏗️</div>';
      return;
    }
    el.innerHTML = state.products.map(function (p) {
      return '<div class="card" data-id="' + p.id + '">' +
        '<div class="card-top"><span class="badge">📦 محصول</span><span class="card-date">' + JDate.pretty(p.date) + '</span></div>' +
        '<div class="card-title">' + esc(p.name) + '</div>' +
        '<div class="card-body">تعداد: <b>' + JDate.toFa(p.count) + '</b> عدد</div>' +
        '<div class="card-actions">' +
        '<button class="mini-btn" data-act="edit" title="ویرایش">✏️</button>' +
        '<button class="mini-btn danger" data-act="del" title="حذف">🗑️</button>' +
        '</div></div>';
    }).join('');

    $$('#productsList .card').forEach(function (card) {
      card.querySelectorAll('[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const id = +card.dataset.id;
          if (btn.dataset.act === 'edit') editProduct(id);
          else if (btn.dataset.act === 'del') askDelete('products', id, 'این محصول حذف شود؟');
        });
      });
    });
  }

  /* ============================================================
   * FORM SUBMIT
   * ============================================================ */

  async function saveNoteForm(e) {
    e.preventDefault();
    const id = +$('#noteId').value;
    const title = $('#noteTitle').value.trim();
    const body = $('#noteBody').value.trim();
    const date = $('#noteDate').value || new Date().toISOString().slice(0, 10);
    const catSel = $('#noteCategory').value;
    const pinned = $('#notePinned').checked;
    const text = (title + ' ' + body).trim();

    if (!text) { toast('متن یادداشت خالیه', 'err'); return; }
    const category = catSel || Analyzer.categorize(text);

    const note = {
      title: title || body.slice(0, 60),
      body: body,
      date: date,
      category: category,
      pinned: pinned,
      summary: Analyzer.summarize(text),
      updatedAt: new Date().toISOString()
    };
    if (id) note.id = id;

    await DB.put('notes', note);
    closeModal('noteModal');
    $('#noteForm').reset();
    $('#noteId').value = '';

    const detected = Analyzer.detectMaterials(text);
    if (detected.length) {
      state.pendingSuggestions = detected.map(function (d) {
        return { name: d.name, qty: d.qty, unit: d.unit, family: d.family };
      });
      renderSuggestionBar();
    } else {
      toast('یادداشت ذخیره شد ✅');
    }

    await loadAll();
    renderAll();
  }

  function renderSuggestionBar() {
    const el = $('#suggestBar');
    if (!state.pendingSuggestions.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
    el.style.display = 'block';
    el.innerHTML = '<div class="suggest-head">🔍 مواد تشخیص‌داده‌شده — اضافه کنم به خرید؟</div>' +
      state.pendingSuggestions.map(function (s, i) {
        return '<div class="suggest-row">' +
          '<span>' + esc(s.name) + '</span>' +
          '<input type="number" class="suggest-qty" data-i="' + i + '" value="' + s.qty + '" min="1">' +
          '<span class="mat-family">' + esc(s.family) + '</span>' +
          '</div>';
      }).join('') +
      '<div class="suggest-actions">' +
      '<button class="btn primary" id="suggestAdd">➕ افزودن به خرید</button>' +
      '<button class="btn ghost" id="suggestSkip">رد شدن</button>' +
      '</div>';

    $('#suggestAdd').addEventListener('click', async function () {
      $$('.suggest-qty').forEach(function (inp) {
        const i = +inp.dataset.i;
        state.pendingSuggestions[i].qty = Math.max(1, +inp.value || 1);
      });
      await confirmSuggestions();
    });
    $('#suggestSkip').addEventListener('click', dismissSuggestions);
  }

  async function confirmSuggestions() {
    for (const s of state.pendingSuggestions) {
      const exist = state.materials.find(function (m) {
        return m.name === s.name && m.status === 'need';
      });
      if (exist) {
        exist.qty += s.qty;
        await DB.put('materials', exist);
      } else {
        await DB.add('materials', {
          name: s.name, family: s.family, qty: s.qty, unit: s.unit,
          status: 'need', createdAt: new Date().toISOString()
        });
      }
    }
    state.pendingSuggestions = [];
    $('#suggestBar').style.display = 'none';
    $('#suggestBar').innerHTML = '';
    await loadAll();
    renderAll();
    toast('مواد به لیست خرید اضافه شد 🛒');
  }

  function dismissSuggestions() {
    state.pendingSuggestions = [];
    $('#suggestBar').style.display = 'none';
    $('#suggestBar').innerHTML = '';
  }

  async function saveMaterialForm(e) {
    e.preventDefault();
    const id = +$('#materialId').value;
    const name = $('#materialName').value.trim();
    const family = $('#materialFamily').value;
    const qty = Math.max(1, +$('#materialQty').value || 1);
    const unit = $('#materialUnit').value;
    const status = $('#materialStatus').value;

    if (!name) { toast('نام ماده لازمه', 'err'); return; }

    const mat = {
      name: name, family: family, qty: qty, unit: unit, status: status,
      updatedAt: new Date().toISOString()
    };
    if (id) mat.id = id;

    await DB.put('materials', mat);
    toast('ماده ذخیره شد ✅');
    closeModal('materialModal');
    $('#materialForm').reset();
    $('#materialId').value = '';
    await loadAll();
    renderAll();
  }

  async function saveProductForm(e) {
    e.preventDefault();
    const id = +$('#productId').value;
    const name = $('#productName').value.trim();
    const count = Math.max(1, +$('#productCount').value || 1);
    const dateInput = $('#productDate').value.trim();

    let date = null;
    if (dateInput) {
      if (dateInput.includes('/')) date = JDate.isoFromJalali(dateInput);
      else date = dateInput;
    }
    if (!date) date = new Date().toISOString().slice(0, 10);

    if (!name) { toast('نام مجسمه لازمه', 'err'); return; }

    const prod = { name: name, count: count, date: date, createdAt: new Date().toISOString() };
    if (id) prod.id = id;

    await DB.put('products', prod);
    toast('محصول ثبت شد 📦');
    closeModal('productModal');
    $('#productForm').reset();
    $('#productId').value = '';
    await loadAll();
    renderAll();
  }

  /* ============================================================
   * ACTIONS
   * ============================================================ */
  function togglePin(id) {
    const n = state.notes.find(function (x) { return x.id === id; });
    if (!n) return;
    n.pinned = !n.pinned;
    DB.put('notes', n).then(function () {
      return loadAll();
    }).then(renderAll);
  }

  function editNote(id) {
    const n = state.notes.find(function (x) { return x.id === id; });
    if (!n) return;
    $('#noteId').value = n.id;
    $('#noteTitle').value = n.title || '';
    $('#noteBody').value = n.body || '';
    $('#noteDate').value = n.date || '';
    $('#noteCategory').value = n.category || '';
    $('#notePinned').checked = !!n.pinned;
    $('#noteModalTitle').textContent = 'ویرایش یادداشت';
    openModal('noteModal');
  }

  function editMaterial(id) {
    const m = state.materials.find(function (x) { return x.id === id; });
    if (!m) return;
    $('#materialId').value = m.id;
    $('#materialName').value = m.name;
    $('#materialFamily').value = m.family || 'سایر';
    $('#materialQty').value = m.qty;
    $('#materialUnit').value = m.unit || 'عدد';
    $('#materialStatus').value = m.status;
    $('#materialModalTitle').textContent = 'ویرایش ماده';
    openModal('materialModal');
  }

  function editProduct(id) {
    const p = state.products.find(function (x) { return x.id === id; });
    if (!p) return;
    $('#productId').value = p.id;
    $('#productName').value = p.name;
    $('#productCount').value = p.count;
    $('#productDate').value = JDate.str(p.date);
    $('#productModalTitle').textContent = 'ویرایش محصول';
    openModal('productModal');
  }

  let confirmCb = null;
  function askDelete(store, id, text) {
    $('#confirmText').textContent = text;
    confirmCb = function () { return DB.del(store, id); };
    openModal('confirmModal');
  }
  function doConfirmDelete() {
    if (confirmCb) {
      confirmCb().then(function () {
        toast('حذف شد 🗑️');
        closeModal('confirmModal');
        return loadAll();
      }).then(renderAll);
      confirmCb = null;
    }
  }

  /* ============================================================
   * BACKUP / RESTORE
   * ============================================================ */
  async function doBackup() {
    try {
      const payload = { app: 'forgenote', version: 3, exportedAt: new Date().toISOString() };
      for (const s of STORES) payload[s] = await DB.getAll(s);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'forgenote-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
      toast('فایل پشتیبان ساخته شد 💾');
    } catch (err) {
      toast('خطا در ساخت پشتیبان: ' + err.message, 'err');
    }
  }

  async function doRestore(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || !Array.isArray(data.notes)) {
        throw new Error('فایل معتبر نیست');
      }
      for (const s of STORES) {
        const items = Array.isArray(data[s]) ? data[s] : [];
        await DB.clear(s);
        if (items.length) await DB.bulkPut(s, items);
      }
      toast('داده‌ها بازیابی شد ✅');
      $('#restoreFile').value = '';
      await loadAll();
      renderAll();
      state.gh = { user: await DB.getMeta('gh_user', ''), token: await DB.getMeta('gh_token', ''), repo: await DB.getMeta('gh_repo', '') };
      updateGhStatus();
    } catch (err) {
      toast('بازیابی ناموفق: ' + err.message, 'err');
    }
  }

  /* ============================================================
   * GITHUB SYNC
   * ============================================================ */
  function escG(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function ghSave() {
    const user = $('#ghUser').value.trim().replace(/^@/, '');
    const token = $('#ghToken').value.trim();
    const repo = $('#ghRepo').value.trim();
    if (!user || !token || !repo) { toast('همه فیلدها لازمه', 'err'); return; }

    // تست اتصال: GET user
    try {
      const res = await fetch('https://api.github.com/user', { headers: { 'Authorization': 'token ' + token } });
      if (!res.ok) throw new Error('توکن معتبر نیست (' + res.status + ')');
      await DB.setMeta('gh_user', user);
      await DB.setMeta('gh_token', token);
      await DB.setMeta('gh_repo', repo);
      state.gh = { user: user, token: token, repo: repo };
      toast('اتصال برقرار شد ✅');
      updateGhStatus();
      $('#ghToken').value = '';
      await ghSync();
    } catch (err) {
      toast('خطای اتصال: ' + err.message, 'err');
      updateGhStatus();
    }
  }

  function ghHeaders() {
    return {
      'Authorization': 'token ' + state.gh.token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };
  }

  async function ghGet(url) {
    const res = await fetch(url, { headers: ghHeaders() });
    if (res.status === 404) return null;
    if (!res.ok) { const t = await res.text(); throw new Error('خطای ' + res.status); }
    return res.json();
  }

  async function ghSync() {
      if (!state.gh.user || !state.gh.token || !state.gh.repo) { toast('اول اتصال برقرار کن', 'err'); return; }
      const statusEl = $('#ghStatus');
      statusEl.textContent = '⏳ در حال سینک...';
      statusEl.className = 'set-status';
      try {
        const payload = { app: 'forgenote', version: 3, syncedAt: new Date().toISOString() };
        for (const s of STORES) payload[s] = await DB.getAll(s);
        const body = JSON.stringify(payload);

        // ۱) مخزن وجود دارد؟
        const repoUrl = 'https://api.github.com/repos/' + state.gh.user + '/' + state.gh.repo;
        const repo = await ghSyncGet(repoUrl);

        // ۲) فایل وجود دارد؟
        const fileUrl = repoUrl + '/contents/' + GH_DATA_FILE;
        const file = await ghSyncGet(fileUrl);
        const sha = file ? file.sha : null;

        // ۳) آپلود (پایه‌۶۴)
        const base64 = btoa(unescape(encodeURIComponent(body)));
        const putBody = { message: 'sync forgenote ' + new Date().toISOString(), content: base64 };
        if (sha) putBody.sha = sha;
        let putRes = await fetch(fileUrl, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(putBody) });
        if (!putRes.ok && putRes.status !== 422) {
          throw new Error('آپلود ناموفق (' + putRes.status + ')');
        }
        if (putRes.status === 422 && !repo) {
          // مخزن وجود نداره → بسازش
          const create = await fetch('https://api.github.com/user/repos', {
            method: 'POST', headers: ghHeaders(),
            body: JSON.stringify({ name: state.gh.repo, private: true, description: 'پشتیبان فورج‌نوت' })
          });
          if (!create.ok) throw new Error('ساخت مخزن ناموفق (' + create.status + ')');
          putRes = await fetch(fileUrl, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(putBody) });
          if (!putRes.ok) throw new Error('آپلود پس از ساخت مخزن ناموفق (' + putRes.status + ')');
        }
        statusEl.textContent = '✅ سینک شد — ' + new Date().toLocaleTimeString('fa-IR');
        statusEl.className = 'set-status ok';
        toast('داده‌ها به گیت‌هاب رفت ☁️');
      } catch (err) {
        statusEl.textContent = '❌ ' + err.message;
        statusEl.className = 'set-status err';
        toast('سینک ناموفق', 'err');
      }
    }

  function ghSyncGet(url) {
    return fetch(url, { headers: ghHeaders() }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('خطای ' + r.status);
      return r.json();
    });
  }

  async function ghClear() {
    await DB.setMeta('gh_user', '');
    await DB.setMeta('gh_token', '');
    await DB.setMeta('gh_repo', '');
    state.gh = { user: '', token: '', repo: '' };
    $('#ghUser').value = '';
    $('#ghRepo').value = '';
    updateGhStatus();
    toast('اتصال قطع شد');
  }

  function updateGhStatus() {
    const el = $('#ghStatus');
    if (state.gh.user && state.gh.repo) {
      el.textContent = '✅ متصل به ' + state.gh.user + '/' + state.gh.repo;
      el.className = 'set-status ok';
      $('#ghUser').value = state.gh.user;
      $('#ghRepo').value = state.gh.repo;
    } else {
      el.textContent = 'متصل نیست';
      el.className = 'set-status';
    }
  }

  /* ---------------- esc ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();