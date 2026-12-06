import JSZip from 'jszip';
import * as XLSX from 'xlsx';
// Phân tích biểu mẫu (Word / Excel / nội dung đã sửa trong app) để ước lượng MỨC ĐỘ ĐIỀN và lấy cấu trúc (cột, nhãn, chữ ký) cho phần hướng dẫn.
// Chỉ đọc, không ghi gì. Đây là ước lượng tự động từ nội dung tệp; cán bộ vẫn phải đối chiếu bản thực tế.
export type FillLevel = 'filled' | 'partial' | 'setup' | 'blank' | 'unknown';
export type FormFacts = {
  title: string; textLen: number; placeholders: number; dates: number;
  labels: { label: string; filled: boolean }[];
  tables: { header: string[]; dataRows: number; cells: number; filled: number }[];
  checks: { total: number; ticked: number }; roles: string[];
};
const PH = /^[\s.…_\-–—:;,/\\|()[\]☐□☑☒✓✔xX*]*$/;
const PHRUN = /\.{3,}|…+|_{3,}/g;
const dec = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const ws = (s: string) => s.replace(/\s+/g, ' ').trim();
const real = (v: string) => !!v && !PH.test(v);
const ROLE = /(Người (?:thực hiện|lập|ghi|kiểm tra|xem xét|duyệt|phê duyệt|báo cáo|nhận|giao|đánh giá|đề nghị|đề xuất|được đào tạo|ghi biên bản)|Trưởng (?:khoa|phòng|PXN)|Thư ký(?: cuộc họp)?|Chủ trì(?: cuộc họp)?|Quản lý chất lượng|QLCL|Quản lý kỹ thuật|Lãnh đạo|Giám đốc|Cán bộ [\p{L} ]{2,18})/giu;

function build(paras: string[], tables: string[][][], rawChecks: { total: number; ticked: number }): FormFacts {
  const all = [...paras, ...tables.flatMap((t) => t.flat())];
  const labels: FormFacts['labels'] = [];
  for (const p of all) {
    const m = /^([^:：]{2,60})[:：]\s*(.*)$/.exec(p);
    if (m && m[1].trim().split(/\s+/).length <= 9) { const v = m[2]; const clean = ws(v.replace(PHRUN, '')); labels.push({ label: ws(m[1]), filled: real(clean) && /[\p{L}\p{N}]/u.test(clean) && !PHRUN.test(v) }); PHRUN.lastIndex = 0; }
  }
  const outTables: FormFacts['tables'] = [];
  for (const t of tables) {
    const rows = t.filter((r) => r.some((c) => c));
    if (rows.length < 2) continue;
    const header = rows[0].map(ws);
    let cells = 0, filled = 0, dataRows = 0;
    for (const r of rows.slice(1)) {
      const vals = r.filter((c, i) => !/^(stt|tt|số tt|no\.?)$/i.test((header[i] || '').trim()) && !/^\d{1,3}\.?$/.test(c.trim()));
      if (!vals.length) continue;
      cells += vals.length; const f = vals.filter(real).length; filled += f; if (f >= 2) dataRows++;
    }
    outTables.push({ header, dataRows, cells, filled });
  }
  const text = ws(all.join(' '));
  const roles = [...new Set((text.match(ROLE) || []).map((x) => ws(x).replace(/\s+/g, ' ')))].slice(0, 6);
  return {
    title: ws(paras.find((p) => p.trim().length > 3) || tables[0]?.[0]?.find((c) => c) || ''),
    textLen: text.length, placeholders: (text.match(PHRUN) || []).length, dates: (text.match(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g) || []).length,
    labels, tables: outTables, checks: rawChecks, roles,
  };
}
const xmlText = (x: string) => ws(dec(Array.from(x.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)).map((m) => (m[1] ?? ' ')).join('')));
export async function analyzeDocx(buf: Buffer): Promise<FormFacts> {
  const z = await JSZip.loadAsync(buf); const f = z.file('word/document.xml'); if (!f) throw new Error('Không có word/document.xml');
  const xml = await f.async('string');
  // bảng ngoài cùng (đếm lồng nhau) và đoạn văn nằm ngoài bảng
  const tbls: string[] = []; let out = '', depth = 0, start = -1, last = 0;
  for (const m of xml.matchAll(/<w:tbl>|<w:tbl [^>]*>|<\/w:tbl>/g)) {
    if (m[0].startsWith('</')) { depth--; if (depth === 0 && start >= 0) { tbls.push(xml.slice(start, m.index! + m[0].length)); start = -1; last = m.index! + m[0].length; } }
    else { if (depth === 0) { out += xml.slice(last, m.index!); start = m.index!; } depth++; }
  }
  out += xml.slice(last);
  const paras = Array.from(out.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)).map((m) => xmlText(m[0]));
  const tables = tbls.map((t) => Array.from(t.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)).map((r) => Array.from(r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>|<w:tc [^>]*>[\s\S]*?<\/w:tc>/g)).map((c) => xmlText(c[0]))));
  const sym = (xml.match(/[☐□]/g) || []).length, tick = (xml.match(/[☑☒✓✔]/g) || []).length, w14 = Array.from(xml.matchAll(/<w14:checked w14:val="(\d)"/g));
  return build(paras, tables, { total: sym + tick + w14.length, ticked: tick + w14.filter((m) => m[1] === '1').length });
}
const htmlText = (h: string) => ws(dec(h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')));
export function analyzeHtml(html: string): FormFacts {
  const tables = Array.from(html.matchAll(/<table[\s\S]*?<\/table>/gi)).map((t) => Array.from(t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)).map((r) => Array.from(r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/gi)).map((c) => htmlText(c[0]))));
  const outside = html.replace(/<table[\s\S]*?<\/table>/gi, ' ').split(/<\/(?:p|div|h[1-6]|li)>|<br\s*\/?>/i).map(htmlText).filter(Boolean);
  const sym = (html.match(/[☐□]/g) || []).length, tick = (html.match(/[☑☒✓✔]/g) || []).length;
  return build(outside, tables, { total: sym + tick, ticked: tick });
}
export function analyzeEdited(edited: string): FormFacts | null {
  const raw = (edited || '').trim(); if (!raw) return null;
  if (raw.startsWith('{')) { try { const o = JSON.parse(raw); if (o?.sheets && typeof o.sheets === 'object') return analyzeHtml(Object.values(o.sheets as Record<string, string>).join('\n')); } catch { /* không phải JSON Excel */ } }
  return analyzeHtml(raw);
}
export function analyzeXlsx(buf: Buffer): FormFacts {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const tables: string[][][] = wb.SheetNames.map((n) => (XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }) as unknown[][]).map((r) => r.map((c) => ws(String(c ?? '')))));
  const paras = tables.flatMap((t) => t.slice(0, 3).map((r) => r.filter(Boolean).join(' ')).filter(Boolean)).slice(0, 4);
  // Excel: hàng tiêu đề thật thường nằm sau vài dòng đầu; lấy hàng đầu tiên có >= 3 ô có chữ làm tiêu đề.
  const shaped = tables.map((t) => { const i = t.findIndex((r) => r.filter(Boolean).length >= 3); return i >= 0 ? t.slice(i) : t; });
  return build(paras, shaped, { total: 0, ticked: 0 });
}
// Xếp mức độ điền từ các chỉ số ước lượng.
export function classify(f: FormFacts): FillLevel {
  const cells = f.tables.reduce((a, t) => a + t.cells, 0), filled = f.tables.reduce((a, t) => a + t.filled, 0);
  const ratio = cells ? filled / cells : 0, labN = f.labels.length, labF = f.labels.filter((l) => l.filled).length;
  if (cells >= 6) {
    if (ratio >= 0.35) return f.placeholders > 8 && ratio < 0.6 ? 'partial' : 'filled';
    if (ratio >= 0.04) return 'partial';
    return labF >= 2 ? 'setup' : 'blank';
  }
  if (labN >= 2) { const r = labF / labN; if (r >= 0.7 && f.placeholders <= 1) return 'filled'; if (labF >= 1) return f.placeholders >= 1 ? 'partial' : 'filled'; return f.textLen > 300 && f.placeholders <= 1 ? 'filled' : 'blank'; }
  if (f.textLen > 300 && f.placeholders <= 1) return 'filled';
  return f.textLen > 40 ? 'setup' : 'blank';
}
