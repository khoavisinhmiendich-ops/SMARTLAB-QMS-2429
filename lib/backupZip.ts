import JSZip from 'jszip';
// Đóng gói / mở gói bản sao lưu Google Drive.
// Quy tắc: CHỈ sao lưu dữ liệu người dùng đã nhập (ghi chú, nội dung Word/Excel đã sửa). KHÔNG đưa tệp gốc và tệp PDF vào bản sao lưu.
// Mỗi bản ghi được nén thành MỘT tệp .zip: record.json (dùng để khôi phục) + (nếu có) tệp Word/Excel đã nhập để mở xem trực tiếp.
export const ZIP_RECORD = 'record.json';
<<<<<<< HEAD
=======
const HOUSEKEEPING = new Set(['savedAt', 'rev', 'unsynced', 'archived', 'archive', 'conflict', 'updatedAt']);
>>>>>>> b0a0cac (sfdsf)
const enc = (s: unknown) => (typeof s === 'string' ? s : '');
// Bản ghi có dữ liệu đã nhập khi có ghi chú hoặc nội dung đã chỉnh sửa (không tính khoảng trắng).
export function hasEnteredData(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.archived === true) return false; // con trỏ lưu trữ, không phải dữ liệu
<<<<<<< HEAD
  return enc(d.note).trim().length > 0 || enc(d.editedContent).trim().length > 0;
=======
  if (enc(d.note).trim().length > 0 || enc(d.editedContent).trim().length > 0) return true;
  // dữ liệu nhập khác (ví dụ điểm chấm tay tại chỗ, điểm Đoàn KT): có nội dung thì cũng phải được sao lưu
  return Object.entries(d).some(([k, v]) => !HOUSEKEEPING.has(k) && ((typeof v === 'string' && v.trim().length > 0) || (Array.isArray(v) && v.length > 0) || (!!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length > 0)));
>>>>>>> b0a0cac (sfdsf)
}
export const isZip = (b: Buffer) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);
export type ZipEntry = { name: string; data: Buffer | string };
// Nén các mục thành một tệp zip (DEFLATE mức cao nhất: nội dung HTML/JSON nén được nhiều lần).
export async function packZip(entries: ZipEntry[]): Promise<Buffer> {
  const z = new JSZip();
  for (const e of entries) z.file(e.name, e.data, { date: new Date(0) }); // ngày cố định: cùng nội dung -> cùng tệp zip
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
}
// Đọc bản sao lưu từ tệp Drive: .zip (định dạng mới) hoặc JSON thuần (tệp sao lưu cũ vẫn dùng được).
export async function unpackBackup(buf: Buffer): Promise<{ text: string; obj: any }> {
  let text: string;
  if (isZip(buf)) {
    const z = await JSZip.loadAsync(buf);
    const f = z.file(ZIP_RECORD);
    if (!f) throw new Error('Tệp zip không có ' + ZIP_RECORD + '.');
    text = await f.async('string');
  } else text = buf.toString('utf8');
  return { text, obj: JSON.parse(text) };
}
