/* ============================================================
 * ForgeNote — اپ اصلی
 * صفحات: dashboard / notes / materials / products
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
    deferredPrompt: null
  };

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
    $$('.nav-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.view === name);
    });
    renderAll();
  }

  /* ---------------- Init ---------------- */
  async function init() {
    bindEvents();
    // اسپلش
    setTimeout(hideSplash, 900);

    try { await DB.open(); } catch (e) { toast('خطا در باز کردن دیتابیس', 'err'); return; }
    await loadAll();
    // PWA
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    // دکمه نصب
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      state.deferredPrompt = e;
      $('#installBtn').hidden = false;
    });
    // وضعیت آنلاین
    const dot = $('#onlineDot');
    function upd() { dot.classList.toggle('off', !navigator.onLine); }
    window.addEventListener('online', upd);
    window.addEventListener('offline', upd);
    upd();

    renderAll();
    greeting();
  }

  function greeting() {
    const h = new Date().getHours();
    let g = 'سلام 👋';
    if (h < 12) g = 'صبح بخیر ☀️';
    else if (h < 17) g = 'ظهر بخیر 🌤️';
    else if (h < 21) g = 'عصر بخیر 🌆';
    else g = 'شب بخیر 🌙';
    $('#greetingText').textContent = g;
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
    // ناوبری
    $$('.nav-btn').forEach(function (b) {
      b.addEventListener('click', function () { switchView(b.dataset.view); });
    });
    // مودال‌ها
    $$('[data-open-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { openModal(btn.dataset.openModal); });
    });
    $$('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(btn.dataset.closeModal); });
    });
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) closeModal(m.id); });
    });
    // فرم‌ها
    $('#noteForm').addEventListener('submit', saveNoteForm);
    $('#materialForm').addEventListener('submit', saveMaterialForm);
    $('#productForm').addEventListener('submit', saveProductForm);
    $('#confirmYes').addEventListener('click', doConfirmDelete);
    // جستجو
    $('#noteSearch').addEventListener('input', renderNotes);
    $('#materialSearch').addEventListener('input', renderMaterials);
    // فیلتر مواد
    $$('.seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.matFilter = b.dataset.seg;
        $$('.seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderMaterials();
      });
    });
    // نصب
    $('#installBtn').addEventListener('click', function () {
      if (state.deferredPrompt) {
        state.deferredPrompt.prompt();
        state.deferredPrompt = null;
        $('#installBtn').hidden = true;
      }
    });
  }

  /* ---------------- Modal helpers ---------------- */
  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  /* ============================================================
   * RENDER
   * ============================================================ */
  function renderAll() {
    renderDashboard();
    renderNotes();
    renderMaterials();
    renderProducts();
  }

  /* ---------------- Dashboard ---------------- */
  function renderDashboard() {
    renderDashStats();
    renderDashMaterials();
    renderDashProducts();
    renderDashCats();
  }

  function renderDashStats() {
    const now = new Date();
    const weekAgo = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
    const notesThisWeek = state.notes.filter(function (n) { return (n.date || '') >= weekAgo; }).length;
    const productsThisMonth = state.products.filter(function (p) {
      return JDate.monthKey(p.date) === JDate.currentMonthKey();
    }).length;
    const needQty = state.materials
      .filter(function (m) { return m.status === 'need'; })
      .reduce(function (a, m) { return a + m.qty; }, 0);
    const invQty = state.materials
      .filter(function (m) { return m.status === 'inventory'; })
      .reduce(function (a, m) { return a + m.qty; }, 0);

    $('#statGrid').innerHTML = [
      statCard('📝', state.notes.length, 'یادداشت کل', 'notes'),
      statCard('🛒', needQty, 'نیاز خرید (عدد)', 'materials'),
      statCard('🏪', invQty, 'موجودی (عدد)', 'materials'),
      statCard('📦', productsThisMonth, 'ساختهٔ این ماه', 'products')
    ].join('');
    $$('#statGrid .stat-card').forEach(function (c) {
      c.addEventListener('click', function () { switchView(c.dataset.go); });
    });
  }
  function statCard(icon, num, label, go) {
    return '<div class="stat-card" data-go="' + go + '">' +
      '<div class="stat-icon">' + icon + '</div>' +
      '<div class="stat-num">' + JDate.toFa(num) + '</div>' +
      '<div class="stat-label">' + label + '</div></div>';
  }

  async function renderDashMaterials() {
    const sum = await DB.getInventorySummary();
    const inv = sum.inventory || {}, need = sum.need || {}, cons = sum.consumed || {};
    const invEntries = Object.entries(inv).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    const needEntries = Object.entries(need).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    const consEntries = Object.entries(cons).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 4);

    let html = '';
    if (!invEntries.length && !needEntries.length && !consEntries.length) {
      html = '<div class="empty">هنوز مادی ثبت نشده. از بخش «مواد» شروع کن 🔩</div>';
    } else {
      if (needEntries.length) {
        html += '<div class="dash-sec-title">🛒 نیاز به خرید:</div>';
        html += needEntries.map(function (e) {
          return '<div class="dash-mat"><span>' + esc(e[0]) + '</span><span class="mat-qty need">' + JDate.toFa(e[1]) + '</span></div>';
        }).join('');
      }
      if (invEntries.length) {
        html += '<div class="dash-sec-title">🏪 موجودی انبار:</div>';
        html += invEntries.map(function (e) {
          return '<div class="dash-mat"><span>' + esc(e[0]) + '</span><span class="mat-qty inv">' + JDate.toFa(e[1]) + '</span></div>';
        }).join('');
      }
      if (consEntries.length) {
        html += '<div class="dash-sec-title">♻️ مصرف‌شده:</div>';
        html += consEntries.map(function (e) {
          return '<div class="dash-mat"><span>' + esc(e[0]) + '</span><span class="mat-qty cons">' + JDate.toFa(e[1]) + '</span></div>';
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
      '<div class="prod-stat-row">' +
      '<div class="prod-cell"><span class="prod-num">' + JDate.toFa(curCount) + '</span><span class="prod-label">این ماه</span></div>' +
      '<div class="prod-cell"><span class="prod-num">' + JDate.toFa(prevCount) + '</span><span class="prod-label">ماه قبل</span></div>' +
      '<div class="prod-cell"><span class="prod-num diff">' + diffTxt + '</span><span class="prod-label">تغییر</span></div>' +
      '<div class="prod-cell"><span class="prod-num">' + JDate.toFa(total) + '</span><span class="prod-label">مجموع</span></div>' +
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
        return '<div class="cat-row"><span class="cat-name">' + esc(e[0]) + '</span>' +
          '<div class="cat-bar"><div class="cat-fill" style="width:' + pct + '%"></div></div>' +
          '<span class="cat-count">' + JDate.toFa(e[1]) + '</span></div>';
      }).join('');
    }
    $('#dashCats').innerHTML = html;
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

  /* ---- یادداشت (با تشخیص خودکار مواد) ---- */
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

    // تشخیص مواد → پیشنهاد (هیبریدی)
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
      // اگر همین ماده در «نیاز خرید» هست → جمع کن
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

  /* ---- ماده ---- */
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

  /* ---- محصول ---- */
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

  /* ---- حذف با تأیید ---- */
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

  /* ---------------- esc ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();