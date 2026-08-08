/* ============================================================
 * DB — دیتابیس محلی IndexedDB
 * جدول‌ها:
 *  - notes:     یادداشت‌های هوشمند
 *  - materials: مواد ۳حالته (inventory / need / consumed)
 *  - products:  مجسمه‌های ساخته‌شده
 *  - purchases: تاریخچه خرید
 *  - meta:      تنظیمات (مترادف‌ها و خانواده مواد)
 * ============================================================ */
(function (global) {
  'use strict';

  const DB_NAME = 'forgenote-db';
  const DB_VER = 1;

  let _db = null;

  function open() {
    return new Promise(function (resolve, reject) {
      if (_db) return resolve(_db);
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('notes')) {
          const s = db.createObjectStore('notes', { keyPath: 'id', autoIncrement: true });
          s.createIndex('by_date', 'date');
        }
        if (!db.objectStoreNames.contains('materials')) {
          const s = db.createObjectStore('materials', { keyPath: 'id', autoIncrement: true });
          s.createIndex('by_status', 'status');
        }
        if (!db.objectStoreNames.contains('products')) {
          const s = db.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
          s.createIndex('by_date', 'date');
        }
        if (!db.objectStoreNames.contains('purchases')) {
          const s = db.createObjectStore('purchases', { keyPath: 'id', autoIncrement: true });
          s.createIndex('by_date', 'date');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = function () { _db = req.result; resolve(_db); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function tx(store, mode) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        const t = db.transaction(store, mode || 'readonly');
        const s = t.objectStore(store);
        const req = s.getAll();
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /** همه رکوردهای یک جدول */
  function getAll(store) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readonly');
        const s = t.objectStore(store);
        const req = s.getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** یک رکورد با آیدی */
  function getById(store, id) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readonly');
        const s = t.objectStore(store);
        const req = s.get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** افزودن */
  function add(store, obj) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readwrite');
        const s = t.objectStore(store);
        const req = s.add(obj);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** ویرایش */
  function put(store, obj) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readwrite');
        const s = t.objectStore(store);
        const req = s.put(obj);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** حذف */
  function del(store, id) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readwrite');
        const s = t.objectStore(store);
        const req = s.delete(id);
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** پاک کردن کامل یک جدول */
  function clear(store) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readwrite');
        const req = t.objectStore(store).clear();
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      }).catch(reject);
    });
  }

  /** افزودن گروهی (برای بازیابی) — آیدی‌های رکوردها حفظ می‌شوند */
  function bulkPut(store, items) {
    return new Promise(function (resolve, reject) {
      open().then(function (db) {
        const t = db.transaction(store, 'readwrite');
        const s = t.objectStore(store);
        items.forEach(function (it) { s.put(it); });
        t.oncomplete = function () { resolve(); };
        t.onerror = function () { reject(t.error); };
      }).catch(reject);
    });
  }

  /** متادیتا */
  function getMeta(key, def) {
    return getAll('meta').then(function (rows) {
      const r = rows.find(function (x) { return x.key === key; });
      return r ? r.value : def;
    });
  }
  function setMeta(key, value) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        const t = db.transaction('meta', 'readwrite');
        const s = t.objectStore('meta');
        const req = s.put({ key: key, value: value });
        req.onsuccess = function () { resolve(); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ---------- متدهای مواد ---------- */

  /** همه مواد (هر ۳ حالت) */
  function getAllMaterials() {
    return getAll('materials');
  }
  /** مواد حالتی خاص */
  function getMaterialsByStatus(status) {
    return getAllMaterials().then(function (rows) {
      return status ? rows.filter(function (r) { return r.status === status; }) : rows;
    });
  }
  /** موجودی کل برای داشبورد */
  function getInventorySummary() {
    return getAll('materials').then(function (rows) {
      const inv = {}, need = {}, cons = {};
      rows.forEach(function (r) {
        if (r.status === 'inventory') {
          if (!inv[r.name]) inv[r.name] = 0;
          inv[r.name] += r.qty;
        } else if (r.status === 'need') {
          if (!need[r.name]) need[r.name] = 0;
          need[r.name] += r.qty;
        } else if (r.status === 'consumed') {
          if (!cons[r.name]) cons[r.name] = 0;
          cons[r.name] += r.qty;
        }
      });
      return { inventory: inv, need: need, consumed: cons };
    });
  }

  global.DB = {
    open: open,
    getAll: getAll,
    getById: getById,
    add: add,
    put: put,
    del: del,
    clear: clear,
    bulkPut: bulkPut,
    getMeta: getMeta,
    setMeta: setMeta,
    getAllMaterials: getAllMaterials,
    getMaterialsByStatus: getMaterialsByStatus,
    getInventorySummary: getInventorySummary
  };
})(window);