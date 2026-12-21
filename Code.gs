/* Listening Lab — سرور گروه (Google Apps Script)
   نصب: ساخت یک Google Sheet خالی → Extensions > Apps Script → این کد را جایگزین کنید →
   Deploy > New deployment > Web app (Execute as: Me، Who has access: Anyone) → آدرس /exec را در GROUP_API فایل HTML بگذارید. */
const SS = SpreadsheetApp.getActiveSpreadsheet();
function sh_(n, head) {
  let s = SS.getSheetByName(n);
  if (!s) { s = SS.insertSheet(n); s.getRange('A:C').setNumberFormat('@'); s.appendRow(head); }
  return s;
}
const groups_ = () => sh_('groups', ['code', 'title', 'created']);
const profiles_ = () => sh_('profiles', ['code', 'name', 'av', 'bio']);
const scores_ = () => sh_('scores', ['code', 'name', 'date', 'min', 'ok', 'ans']);
const out_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function board_(code) {
  const g = groups_().getDataRange().getValues().find((r, i) => i && String(r[0]) === code);
  if (!g) return { ok: false, err: 'nogroup' };
  const m = {};
  scores_().getDataRange().getValues().forEach((r, i) => {
    if (i && String(r[0]) === code) (m[r[1]] = m[r[1]] || {})[r[2]] = { min: +r[3], ok: +r[4], ans: +r[5] };
  });
  const p = {};
  profiles_().getDataRange().getValues().forEach((r, i) => {
    if (i && String(r[0]) === code) p[r[1]] = { av: String(r[2] || ''), bio: String(r[3] || '') };
  });
  return { ok: true, code, title: g[1], m, p };
}

function doGet(e) { return out_(board_(String(e.parameter.code || '').trim().toUpperCase())); }

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.op === 'create') {
      const gs = groups_(), used = gs.getDataRange().getValues().map(r => String(r[0]));
      let code; do { code = Math.random().toString(36).slice(2, 7).toUpperCase(); } while (used.includes(code));
      gs.appendRow([code, String(b.title || '').slice(0, 40), new Date()]);
      return out_(board_(code));
    }
    const code = String(b.code || '').trim().toUpperCase();
    if (b.op === 'score' && board_(code).ok) {
      const name = String(b.name || '').slice(0, 30), date = String(b.date || '');
      const vals = [Math.max(0, +b.min || 0), Math.max(0, +b.ok || 0), Math.max(0, +b.ans || 0)];
      const s = scores_(), rows = s.getDataRange().getValues();
      const i = rows.findIndex((r, k) => k && String(r[0]) === code && String(r[1]) === name && String(r[2]) === date);
      if (i > 0) s.getRange(i + 1, 4, 1, 3).setValues([vals]); else s.appendRow([code, name, date, ...vals]);
      // پروفایل (تصویر و معرفی) — فقط وقتی نسخهٔ جدید اپ فرستاده باشد
      if ('av' in b || 'bio' in b) {
        const av = String(b.av || ''), bio = String(b.bio || '').slice(0, 40);
        const ps = profiles_(), pr = ps.getDataRange().getValues();
        const j = pr.findIndex((r, k) => k && String(r[0]) === code && String(r[1]) === name);
        const row = [code, name, av.length <= 9000 ? av : '', bio];
        if (j > 0) ps.getRange(j + 1, 1, 1, 4).setValues([row]); else ps.appendRow(row);
      }
    }
    return out_(board_(code));
  } finally { lock.releaseLock(); }
}
