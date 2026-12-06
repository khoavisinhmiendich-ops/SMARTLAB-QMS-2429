import fs from 'node:fs/promises';
import path from 'node:path';
import { getDocuments, type Doc } from './documents';
import { readReplaced } from './backup';
import { isGatedName, isGatedRelPath } from './gate';
import { relFromId } from './docId';
import { CRITERIA, CHAPTERS } from './criteria';
import { analyzeDocx, analyzeXlsx, analyzeEdited, classify, type FormFacts, type FillLevel } from './formFill';
import { enteredRecords, type EnteredRec } from './recordsIndex';
// Chỉ mục biểu mẫu (BM) của thư viện + mức độ điền. Đọc tệp, không ghi gì. Kết quả phân tích tệp được nhớ theo (mã, kích thước, ngày sửa).
export type FormItem = {
  id: string; title: string; code: string; ch: number; ext: string; category: string; sample: boolean;
  level: FillLevel; source: 'file' | 'app'; savedAt?: number; hasNote: boolean;
  cells: number; filled: number; placeholders: number;
  criteria: { id: string; pts: number; mark: string }[];
};
const codeOf = (title: string) => /\bBM\s+(5(?:\.\d+)+)/i.exec(title)?.[1] || '';
export const isSampleDoc = (d: { category: string; title: string }) => /tham khảo|\[\s*mẫu\s*\]|\(mẫu\b/i.test(d.category + ' ' + d.title);
const cache = new Map<string, FormFacts | null>();
async function factsFromFile(d: Doc): Promise<FormFacts | null> {
  const key = `${d.id}|${d.size}|${d.updatedAt}`; if (cache.has(key)) return cache.get(key)!;
  let f: FormFacts | null = null;
  try {
    const buf = await fs.readFile(path.join(process.cwd(), 'public', decodeURIComponent(d.path)));
    f = d.ext === 'DOCX' ? await analyzeDocx(buf) : d.ext === 'XLSX' ? analyzeXlsx(buf) : null;
  } catch { f = null; }
  cache.set(key, f); if (cache.size > 800) cache.delete(cache.keys().next().value as string);
  return f;
}
// Mức độ điền: ưu tiên dữ liệu đã nhập trong app (nội dung đã sửa), nếu không thì phân tích tệp.
export async function factsFor(d: Doc, rec?: EnteredRec): Promise<{ facts: FormFacts | null; level: FillLevel; source: 'file' | 'app' }> {
  if (rec) {
    if (rec.archived) return { facts: null, level: 'filled', source: 'app' };
    const f = rec.editedContent.trim() ? analyzeEdited(rec.editedContent) : null;
    if (f) { let level = classify(f); if (level === 'blank' || level === 'setup') level = rec.note.trim() ? 'partial' : level; return { facts: f, level, source: 'app' }; }
    if (rec.note.trim()) return { facts: null, level: 'partial', source: 'app' };
  }
  const f = await factsFromFile(d);
  return { facts: f, level: f ? classify(f) : 'unknown', source: 'file' };
}
export const criteriaByCode = (() => {
  const m = new Map<string, { id: string; pts: number; mark: string; title: string }[]>();
  for (const c of CRITERIA) for (const r of c.req) { const k = codeOf(r.label); if (k) (m.get(k) || m.set(k, []).get(k)!).push({ id: c.id, pts: c.pts, mark: c.mark, title: c.title }); }
  return m;
})();
export async function loadForms() {
  const docs = getDocuments(await readReplaced()).filter((d) => !isGatedName(d.chapter) && !isGatedRelPath(relFromId(d.id)));
  const recs = await enteredRecords();
  const items: FormItem[] = [];
  for (const d of docs.filter((x) => codeOf(x.title))) {
    const code = codeOf(d.title); const ch = Number(code.split('.')[1]) || 0;
    const rec = recs.get(d.id); const { facts, level, source } = await factsFor(d, rec);
    items.push({
      id: d.id, title: d.title.replace(/^\d+\./, '').trim(), code, ch, ext: d.ext, category: d.category, sample: isSampleDoc(d), level, source,
      savedAt: rec?.savedAt || undefined, hasNote: !!rec?.note.trim(),
      cells: facts?.tables.reduce((a, t) => a + t.cells, 0) || 0, filled: facts?.tables.reduce((a, t) => a + t.filled, 0) || 0, placeholders: facts?.placeholders || 0,
      criteria: (criteriaByCode.get(code) || []).map(({ id, pts, mark }) => ({ id, pts, mark })),
    });
  }
  const chapters = CHAPTERS.map(({ ch, name }) => {
    const l = items.filter((x) => x.ch === ch && !x.sample);
    return { ch, name, total: l.length, filled: l.filter((x) => x.level === 'filled').length, partial: l.filter((x) => x.level === 'partial').length, setup: l.filter((x) => x.level === 'setup').length, blank: l.filter((x) => x.level === 'blank').length, unknown: l.filter((x) => x.level === 'unknown').length, sample: items.filter((x) => x.ch === ch && x.sample).length };
  });
  return { docs, items, chapters, recs };
}
