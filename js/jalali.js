/* ============================================================
 * تاریخ شمسی — الگوریتم استاندارد jalaali (jalalidev)
 * API:
 *   JDate.today()            → {year, month, day} شمسی امروز
 *   JDate.str(iso)           → «۱۴۰۴/۰۵/۱۷»
 *   JDate.pretty(iso)        → «۱۷ مرداد ۱۴۰۴»
 *   JDate.monthKey(iso)      → «1404/05»
 *   JDate.currentMonthKey()  → «1404/05» (امروز)
 *   JDate.prevMonthKey()     → «1404/04»
 *   JDate.isoFromJalali("1404/05/17") → «2025-08-08»
 * ============================================================ */
(function (global) {
  'use strict';

  var FA_NUMS = '۰۱۲۳۴۵۶۷۸۹';
  var EN_NUMS = '0123456789';
  var MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  function toFa(s) {
    return String(s).replace(/[0-9]/g, function (d) { return FA_NUMS[+d]; });
  }
  function toEn(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return EN_NUMS[FA_NUMS.indexOf(d)]; });
  }

  /* ---------- الگوریتم jalaali (از کتابخانه jalaali-js، MIT) ---------- */
  var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
    1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

  function jalCal(jy) {
    var bl = breaks.length;
    var gy = jy + 621;
    var leapJ = -14;
    var jp = breaks[0];
    var jm, jump, leap, leapG, march, n, i;

    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('Invalid Jalali year');
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }

  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
      + div(153 * mod(gm + 9, 12) + 2, 5)
      + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    var j, i, gd, gm, gy;
    j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    i = div(mod(j, 1461), 4) * 5 + 308;
    gd = div(mod(i, 153), 5) + 1;
    gm = mod(div(i, 153), 12) + 1;
    gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }

  function j2d(jy, jm, jd) {
    var r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    var gy = d2g(jdn).gy, jy = gy - 621, r = jalCal(jy), jdn1f = g2d(gy, 3, r.march), jd, jm, k;
    k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) { jm = 1 + div(k, 31); jd = mod(k, 31) + 1; return { jy: jy, jm: jm, jd: jd }; }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }

  /* ---------- API ---------- */
  function isoToDays(iso) {
    var d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
    if (isNaN(d.getTime())) return null;
    return Math.floor(d.getTime() / 86400000) + 2440588; // JDN
  }

  function jalaliFromIso(iso) {
    var jdn = isoToDays(iso);
    if (jdn === null) return null;
    var r = d2j(jdn);
    return { year: r.jy, month: r.jm, day: r.jd };
  }

  var JDate = {
    today: function () {
      return jalaliFromIso(new Date().toISOString().slice(0, 10));
    },
    str: function (iso) {
      var t = jalaliFromIso(iso);
      if (!t) return '';
      return toFa(t.year) + '/' + toFa(String(t.month).padStart(2, '0')) + '/' + toFa(String(t.day).padStart(2, '0'));
    },
    pretty: function (iso) {
      var t = jalaliFromIso(iso);
      if (!t) return '';
      return toFa(t.day) + ' ' + MONTHS[t.month - 1] + ' ' + toFa(t.year);
    },
    monthKey: function (iso) {
      var t = jalaliFromIso(iso);
      if (!t) return '';
      return t.year + '/' + String(t.month).padStart(2, '0');
    },
    currentMonthKey: function () {
      var t = JDate.today();
      return t.year + '/' + String(t.month).padStart(2, '0');
    },
    prevMonthKey: function () {
      var t = JDate.today();
      var y = t.year, m = t.month - 1;
      if (m < 1) { m = 12; y--; }
      return y + '/' + String(m).padStart(2, '0');
    },
    isoFromJalali: function (str) {
      var t = toEn(String(str)).split(/[/\- ]/).filter(Boolean).map(Number);
      if (t.length !== 3) return null;
      try {
        var jdn = j2d(t[0], t[1], t[2]);
        var g = d2g(jdn);
        return g.gy + '-' + String(g.gm).padStart(2, '0') + '-' + String(g.gd).padStart(2, '0');
      } catch (e) { return null; }
    },
    toFa: toFa,
    toEn: toEn
  };

  global.JDate = JDate;
})(window);