/* ============================================================
 * Analyzer — موتور هوشمند یادداشت
 *  - تشخیص مواد با تعداد (مثلا «۷ مهره چشم مگس»)
 *  - خانواده مواد (مهره چشم مگس → خانواده مهره)
 *  - دسته‌بندی خودکار یادداشت (کار روز/خرید/ایده/مشکل/های)
 *  - خلاصه‌سازی (جمله اصلی)
 * ============================================================ */
(function (global) {
  'use strict';

  /* ---------- دیکشنری مواد + خانواده ---------- */
  const MATERIAL_DICT = [
    // { name, family, patterns: [] }
    { name: 'مهره چشم مگس', family: 'مهره', patterns: ['مهره چشم مگس', 'چشم مگس'] },
    { name: 'مهره سوکتی', family: 'مهره', patterns: ['مهره سوکتی', 'سوکتی'] },
    { name: 'مهره تاجی', family: 'مهره', patterns: ['مهره تاجی', 'تاجی'] },
    { name: 'مهره', family: 'مهره', patterns: ['مهره'] },
    { name: 'پیچ', family: 'پیچ', patterns: ['پیچ'] },
    { name: 'پیچ خودکار', family: 'پیچ', patterns: ['پیچ خودکار'] },
    { name: 'میل‌رزوه', family: 'پیچ', patterns: ['میل رزوه', 'میل رزوه‌ای'] },
    { name: 'لوله', family: 'لوله', patterns: ['لوله'] },
    { name: 'پروفیل', family: 'پروفیل', patterns: ['پروفیل'] },
    { name: 'ورق فلزی', family: 'ورق', patterns: ['ورق'] },
    { name: 'میلگرد', family: 'میلگرد', patterns: ['میلگرد', 'میل گرد'] },
    { name: 'چرخ‌دنده', family: 'چرخ‌دنده', patterns: ['چرخ‌دنده', 'چرخ دنده'] },
    { name: 'یاتاقان', family: 'یاتاقان', patterns: ['یاتاقان', 'بلبرینگ', 'بیرینگ'] },
    { name: 'زنجیر', family: 'زنجیر', patterns: ['زنجیر'] },
    { name: 'الکترود جوش', family: 'جوش', patterns: ['الکترود'] },
    { name: 'سیم جوش', family: 'جوش', patterns: ['سیم جوش'] },
    { name: 'گاز', family: 'جوش', patterns: ['گاز'] },
    { name: 'ورق مس', family: 'مس', patterns: ['مس', 'ورق مس'] },
    { name: 'میخ', family: 'میخ', patterns: ['میخ'] },
    { name: 'پیچ و مهره', family: 'پیچ', patterns: ['پیچ و مهره'] },
    { name: 'فشار', family: 'فشار', patterns: ['فشار'] },
    { name: 'کلید', family: 'کلید', patterns: ['کلید', 'سوییچ'] },
    { name: 'سیم برق', family: 'برق', patterns: ['سیم برق', 'سیم'] },
    { name: 'لامپ', family: 'برق', patterns: ['لامپ'] },
    { name: 'ال‌ای‌دی', family: 'برق', patterns: ['ال‌ای‌دی', 'led', 'ال‌ئی‌دی'] },
    { name: 'آینه', family: 'آینه', patterns: ['آینه'] },
    { name: 'شیشه', family: 'شیشه', patterns: ['شیشه'] },
    { name: 'لولا', family: 'لولا', patterns: ['لولا'] },
    { name: 'دستگیره', family: 'دستگیره', patterns: ['دستگیره'] },
    { name: 'لاستیک', family: 'لاستیک', patterns: ['لاستیک'] },
    { name: 'رنگ', family: 'رنگ', patterns: ['رنگ'] },
    { name: 'ابزار', family: 'ابزار', patterns: ['ابزار'] }
  ].sort(function (a, b) { return b.patterns[0].length - a.patterns[0].length; });

  /* مواد دیکشنری — برای افزودن توسط کاربر (مترادف‌ها ذخیره در meta) */
  const DEFAULT_FAMILIES = ['مهره', 'پیچ', 'لوله', 'پروفیل', 'ورق', 'میلگرد', 'چرخ‌دنده',
    'یاتاقان', 'زنجیر', 'جوش', 'مس', 'میخ', 'برق', 'رنگ', 'لاستیک', 'ابزار', 'سایر'];

  /* ---------- تشخیص اعداد فارسی/انگلیسی ---------- */
  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function normalizeDigits(s) {
    return s.replace(/[۰-۹]/g, function (d) { return String(FA_DIGITS.indexOf(d)); });
  }

  /** صرف فارسی: «میخام» → «می‌خواهم» نمی‌کنیم؛ فقط نرمال‌سازی رایج */
  function clean(s) {
    return normalizeDigits(s)
      .replace(/[‌\xad]/g, ' ')          // نیم‌فاصله → فاصله
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ---------- تشخیص مواد از متن ---------- */
  /**
   * خروجی: [{ name, family, qty, unit, matched }] 
   * مثال: «۷ مهره چشم مگس و ۳ لوله لازم داری» →
   *   [{name:'مهره چشم مگس', family:'مهره', qty:7, unit:'عدد'},
   *    {name:'لوله', family:'لوله', qty:3, unit:'عدد'}]
   */
  function detectMaterials(text) {
    const c = clean(text);
    const found = [];
    // الگو: عدد + (ماده) — عدد می‌تونه قبل یا بعد باشه: «۷ مهره» یا «مهره ۷ تا»
    for (const item of MATERIAL_DICT) {
      for (const pat of item.patterns) {
        const esc = pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // الگوی ۱: عدد قبل: (\d+)\s*(pat)
        let re = new RegExp('(\\d+)\\s*' + esc, 'gi');
        let m;
        while ((m = re.exec(c)) !== null) {
          if (!found.some(function (f) { return f.name === item.name; })) {
            found.push({ name: item.name, family: item.family, qty: +m[1], unit: guessUnit(c, m.index + m[0].length), raw: m[0] });
          }
          break; // هر ماده حداکثر یک‌بار
        }
        // الگوی ۲: «مهره، ۷ تا» یا «مهره ۷ عدد»
        re = new RegExp(esc + '\\s*[،,]?\\s*([0-9]+)\\s*(تا|عدد|تادی)', 'gi');
        while ((m = re.exec(c)) !== null) {
          if (!found.some(function (f) { return f.name === item.name; })) {
            found.push({ name: item.name, family: item.family, qty: +m[1], unit: 'عدد', raw: m[0] });
          }
          break;
        }
        // الگوی ۳: «۲ بسته الکترود» — عدد + واحد + ماده
        if (!found.some(function (f) { return f.name === item.name; })) {
          re = new RegExp('([0-9]+)\\s*(بسته|عدد|متر|کیلوگرم|کیلو|جفت|حلقه|کارتن)\\s+' + esc, 'gi');
          while ((m = re.exec(c)) !== null) {
            found.push({ name: item.name, family: item.family, qty: +m[1], unit: m[2], raw: m[0] });
            break;
          }
        }
        if (found.some(function (f) { return f.name === item.name; })) break;
      }
    }
    // حذف موارد تکراری/هم‌پوشان: اگه «مهره چشم مگس» باشه، «مهره» اضافی است
    const deduped = [];
    const sorted = found.sort(function (a, b) { return b.name.length - a.name.length; });
    for (const f of sorted) {
      const isSub = deduped.some(function (d) { return d.name !== f.name && (d.name.includes(f.name) || f.name.includes(d.name)) && d.family === f.family; });
      if (!isSub) deduped.push(f);
    }
    return deduped;
  }

  function guessUnit(rest) {
    const m = rest.match(/^\s*(عدد|بسته|متر|سانتی‌متر|سانتی متر|کیلو|کیلوگرم|جفت|حلقه|کارتن)/i);
    return m ? m[1] : 'عدد';
  }

  /* ---------- دسته‌بندی خودکار ---------- */
  function categorize(text) {
    const t = clean(text);
    const kw = {
      خرید: ['بخر', 'خرید', 'لازم', 'نیاز', 'تموم', 'تمام', 'بیار', 'الکترود'],
      ایده: ['ایده', 'فکر', 'نقشه', 'طرح', 'شاید', 'می‌شه زد'],
      مشکل: ['مشکل', 'خراب', 'شکست', 'درست نمی', 'گرفت', 'توقف'],
      کارروز: ['جوش', 'برش', 'پرداخت', 'سمباده', 'پولیش', 'مونتاژ', 'ساخت', 'کار کردم']
    };
    let best = 'کار روزانه';
    let bestScore = 0;
    for (const cat in kw) {
      let score = 0;
      kw[cat].forEach(function (k) { if (t.includes(k)) score++; });
      if (score > bestScore) { bestScore = score; best = cat === 'کارروز' ? 'کار روزانه' : cat; }
    }
    return best;
  }

  /* ---------- خلاصه‌سازی ---------- */
  /**
   * خلاصه: جمله‌ای که بیشترین کلمات کلیدی (مواد/اعداد/افعال مهم) را دارد.
   * ساده و کارآمد — بدون نیاز به سرور.
   */
  function summarize(text) {
    const sentences = text.split(/[.؟!…\n؛]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!sentences.length) return '';
    const KEY = /\d|[0-9۰-۹]|مهره|پیچ|لوله|بخر|خرید|ساخت|جوش|مشکل|تموم|لازم|نیاز/;
    let best = sentences[0], bestN = -1;
    sentences.forEach(function (s) {
      const n = (s.match(KEY) || []).length;
      if (n > bestN) { bestN = n; best = s; }
    });
    return best.length > 90 ? best.slice(0, 90) + '…' : best;
  }

  /** پیشنهاد نوع برای یک ماده ناشناخته (وقتی کاربر می‌نویسد «مهره چشم مگس» ولی دیکشنری نداره) */
  function suggestFamily(name) {
    const n = clean(name);
    if (n.includes('مهره')) return 'مهره';
    if (n.includes('پیچ')) return 'پیچ';
    if (n.includes('لوله')) return 'لوله';
    if (n.includes('ورق')) return 'ورق';
    return 'سایر';
  }

  global.Analyzer = {
    detectMaterials: detectMaterials,
    categorize: categorize,
    summarize: summarize,
    suggestFamily: suggestFamily,
    DEFAULT_FAMILIES: DEFAULT_FAMILIES
  };
})(window);