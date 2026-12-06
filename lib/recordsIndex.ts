import { supabase } from './storage';
import { listRecords } from './filestore';
import { canonicalId } from './docId';
// Danh sách bản ghi ĐÃ NHẬP dữ liệu trong app (ghi chú hoặc nội dung Word/Excel đã sửa), theo mã tài liệu chuẩn. Chỉ đọc.
export type EnteredRec = { note: string; editedContent: string; savedAt: number; updatedAt: string; archived: boolean };
const str = (v: unknown) => (typeof v === 'string' ? v : '');
function toEntered(data: any, updatedAt: string): EnteredRec | null {
  if (!data || typeof data !== 'object') return null;
  if (data.archived === true) return { note: '', editedContent: '', savedAt: Date.parse(data.archive?.archivedAt || updatedAt) || 0, updatedAt, archived: true }; // đã lưu trữ sang Drive vì nội dung lớn
  const note = str(data.note), editedContent = str(data.editedContent);
  if (!note.trim() && !editedContent.trim()) return null;
  return { note, editedContent, savedAt: Number(data.savedAt) || Date.parse(updatedAt) || 0, updatedAt, archived: false };
}
export async function enteredRecords(): Promise<Map<string, EnteredRec>> {
  const out = new Map<string, EnteredRec>(); const db = supabase();
  const put = (id: string, e: EnteredRec | null) => { if (!e) return; const k = canonicalId(id); const cur = out.get(k); if (!cur || e.updatedAt > cur.updatedAt) out.set(k, e); };
  if (db) {
    for (let from = 0; from < 20000; from += 1000) {
      const r = await db.from('form_records').select('document_id,data,updated_at').eq('user_id', 'anonymous').range(from, from + 999);
      if (r.error) throw new Error(r.error.message);
      for (const row of (r.data || []) as any[]) put(String(row.document_id), toEntered(row.data, String(row.updated_at || '')));
      if ((r.data || []).length < 1000) break;
    }
  } else for (const rec of await listRecords()) put(rec.document_id, toEntered(rec.data, rec.updated_at));
  return out;
}
