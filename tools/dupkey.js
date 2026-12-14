/* The one place that decides «these two rows are the same product».
 *
 * The page has always decided this at render time (dedupe() in apps/laqta/index.html): one card
 * per product, the cheapest shop wins. That rule is copied here so the build can answer the same
 * question for every row and ship the answer — a section chip that says 175 while the grid draws
 * 39 cards is the same rule answering late and differently (Main 08:01).
 *
 * Keep this file and the page's dedupe() in step: if the rule moves there, it moves here.
 */
const UNIT = /^\d+(GB|TB|MB|ML|L|KG|G|W|MAH|HZ|P|IN)$/i;
const SPECW = /^(i[3579]|ryzen|coreultra|core|ultra|snapdragon|celeron|pentium|athlon|gtx|rtx|rx|radeon|arc|iris|uhd|fhd|qhd|oled|qled|lcd|ips|touch|5g|4g|lte|wifi|bluetooth|x360|yoga|ideapad|thinkpad|vivobook|pavilion|envy|latitude|inspiron|macbook|galaxy|redmi|pro|plus|max|air|se|gen)$/;

function normKey(v) {
  return String(v == null ? '' : v)
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u06F0-\u06F9]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\u2013\u2014\u2212\u2010\u2011]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

function modelKey(t) {
  const skus = t.match(/\b[A-Za-z]{1,6}\d{2,}[A-Za-z0-9]*[-\u2013][A-Za-z0-9]{2,}\b/g) || [];
  for (const s of skus) {
    const parts = s.split(/[-\u2013]/);
    const head = parts[0].toLowerCase();
    if (/^i[3579]$/.test(head)) continue;
    if (parts.every((p) => p.length >= 2 && !SPECW.test(p.toLowerCase()))) return 'sku:' + s.toUpperCase();
  }
  const cand = t.match(/\b[A-Za-z]{1,5}\d{2,}[A-Za-z0-9]{1,10}\b|\b\d{2,}[A-Za-z]{1,6}[A-Za-z0-9]{0,10}\b/g) || [];
  for (const x of cand) {
    const lx = x.toLowerCase();
    if (UNIT.test(x) || SPECW.test(lx)) continue;
    if (/^i[3579]/.test(lx)) continue;
    if (/^(gtx|rtx|rx)\d/.test(lx)) continue;
    if (/^\d{2,}[a-z]$/.test(lx)) continue;
    if (/^\d{3,}[a-z]\d{0,2}$/.test(lx)) continue;
    return 'm:' + x.toUpperCase();
  }
  return null;
}

/* the same expression the page uses for `k`; a title of one or two words with no model code names
   a kind of thing, so it only merges with the same shop, the same link and the same price */
function dupKey(it) {
  const title = normKey(it && it.t || '').trim().replace(/\s+/g, ' ');
  const mm = modelKey(title);
  if (mm) return mm;
  if (title.split(' ').length < 3) {
    return 's:' + ((it && it.s) || '') + '|' + ((it && (it.u || it.id)) || '') + '|' + Math.round((it && it.p) || 0) + '|' + title;
  }
  return 't:' + title;
}

module.exports = { dupKey, normKey, modelKey };
