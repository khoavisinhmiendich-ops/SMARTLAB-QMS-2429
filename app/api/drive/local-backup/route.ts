import { NextRequest, NextResponse } from 'next/server';
import { ensureFolder, uploadZip } from '@/lib/drive';
import { packZip, ZIP_RECORD } from '@/lib/backupZip';
import { driveErrorResponse } from '@/lib/driveApi';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;
// Sao lưu dữ liệu đang giữ trong IndexedDB của trình duyệt (kể cả thay đổi chưa đẩy được lên Supabase) lên Drive.
export async function POST(req: NextRequest) {
  const b: any = await req.json().catch(() => null);
  const recs = Array.isArray(b?.records) ? b.records : null;
  if (!recs) return NextResponse.json({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  try {
    const folder = await ensureFolder(); const ts = new Date().toISOString();
    // Chỉ các bản ghi đã nhập dữ liệu (ghi chú / nội dung đã sửa); nén zip để giảm dung lượng Drive.
    const entered = recs.filter((r: any) => { const d = r?.data ?? r; return (typeof d?.note === 'string' && d.note.trim()) || (typeof d?.editedContent === 'string' && d.editedContent.trim()) || (typeof r?.note === 'string' && r.note.trim()) || (typeof r?.editedContent === 'string' && r.editedContent.trim()); });
    if (!entered.length) return NextResponse.json({ ok: true, fileId: '', bytes: 0, count: 0 });
    const zip = await packZip([{ name: ZIP_RECORD, data: JSON.stringify({ schema: 'smartlab-qms-browser-backup-v1', saved_at: ts, count: entered.length, records: entered }) }]);
    const up = await uploadZip('trinh-duyet__' + ts.replace(/[:.]/g, '-') + '.zip', zip, { kind: 'browser', fmt: 'zip' }, folder);
    return NextResponse.json({ ok: true, fileId: up.id, bytes: up.size, count: entered.length });
  } catch (e) { return driveErrorResponse(e); }
}
