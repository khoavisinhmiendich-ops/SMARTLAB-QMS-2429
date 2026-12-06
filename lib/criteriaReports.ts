import { levelOf, type ChapterSummary } from './criteria';
import type { Cell, Report } from './reportExport';
// Dựng các báo cáo in/xuất của mục Chấm điểm: Phiếu kết quả đánh giá theo thang điểm, bảng điểm từng chương, hồ sơ còn thiếu.
// Hàm thuần: số liệu lấy từ kết quả chấm hiện tại (đã gồm chấm tay tại chỗ) nên mỗi lần in/xuất đều là số liệu mới nhất.
export const ORG = ['BỆNH VIỆN PHONG - DA LIỄU TRUNG ƯƠNG QUY HÒA', 'KHOA VI SINH - MIỄN DỊCH'];
export const PHIEU_NAMES = ['Chương I. Tổ chức và Quản trị PXN', 'Chương II. Tài liệu và hồ sơ', 'Chương III. Quản lý nhân sự', 'Chương IV. Dịch vụ và Quản lý khách hàng', 'Chương V. Quản lý trang thiết bị', 'Chương VI. Đánh giá nội bộ', 'Chương VII. Quản lý mua sắm vật tư, hóa chất và sinh phẩm', 'Chương VIII. Quản lý quá trình xét nghiệm', 'Chương IX: Quản lý thông tin', 'Chương X. Xác định sự KPH, hành động KPPN', 'Chương XI. Cải tiến liên tục', 'Chương XII. Cơ sở vật chất và an toàn'];
export const fmtN = (n: number) => (Math.round(n * 10) / 10).toLocaleString('vi-VN');
export const fmtP = (n: number) => fmtN(n) + '%';
// Điểm Đoàn KT nhập tay: chấp nhận dấu phẩy/chấm, trong khoảng 0..điểm tối đa của chương; trả null nếu trống hoặc không hợp lệ.
export function ktNum(v: string | undefined, max: number): number | null {
  const s = (v ?? '').toString().trim().replace(',', '.'); if (!s) return null;
  const n = Number(s); return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
}
const stamp = () => new Date().toLocaleString('vi-VN');
export type Meta = { ngayTu?: string; ngayKT?: string };
export function phieuSums(chapters: ChapterSummary[], kt: Record<string, string>) {
  const vals = chapters.map((c) => ktNum(kt[c.ch], c.max));
  const entered = vals.filter((v) => v !== null).length, all = entered === chapters.length;
  const max = chapters.reduce((a, c) => a + c.max, 0), self = chapters.reduce((a, c) => a + c.earned, 0);
  const ktSum = all ? (vals as number[]).reduce((a, v) => a + v, 0) : null;
  return { vals, entered, all, max, self, selfPct: max ? self / max * 100 : 0, ktSum, ktPct: ktSum !== null && max ? ktSum / max * 100 : null };
}
const c = (t: string, o: Partial<Cell> = {}): Cell => ({ t, ...o });
export function phieuReport(chapters: ChapterSummary[], totals: { count: number; max: number; earned: number; star: number; starOk: number; tri: number; triOk: number }, kt: Record<string, string>, meta: Meta = {}): Report {
  const S = phieuSums(chapters, kt);
  const rows: Cell[][] = [
    [c('STT', { vm: 'restart' }), c('Nội dung', { vm: 'restart' }), c('Điểm chuẩn', { span: 2 }), c('Điểm đánh giá (bao gồm cả các điểm bắt buộc)', { span: 4 })],
    [c('', { vm: 'cont' }), c('', { vm: 'cont' }), c('Số tiêu chí'), c('Điểm tối đa'), c('Đơn vị tự đánh giá'), c('Tỷ lệ đạt'), c('Đoàn KT'), c('Tỷ lệ đạt')],
    ...chapters.map((ch, i): Cell[] => { const v = S.vals[i]; return [c(String(i + 1), { al: 'center' }), c(PHIEU_NAMES[i] || 'Chương ' + ch.ch), c(String(ch.count), { al: 'center' }), c(fmtN(ch.max), { al: 'center' }), c(fmtN(ch.earned), { al: 'center' }), c(fmtP(ch.pct), { al: 'center' }), c(v === null ? '' : fmtN(v), { al: 'center' }), c(v === null ? '' : fmtP(ch.max ? v / ch.max * 100 : 0), { al: 'center' })]; }),
    [c(''), c('Tổng điểm', { b: true }), c(String(totals.count), { al: 'center', b: true }), c(fmtN(S.max), { al: 'center', b: true }), c(fmtN(S.self), { al: 'center', b: true }), c(fmtP(S.selfPct), { al: 'center', b: true }), c(S.ktSum === null ? '' : fmtN(S.ktSum), { al: 'center', b: true }), c(S.ktPct === null ? '' : fmtP(S.ktPct), { al: 'center', b: true })],
    [c(''), c('% điểm đạt được', { b: true }), c('', { span: 2 }), c(fmtP(S.selfPct), { span: 2, al: 'center', b: true }), c(S.ktPct === null ? '' : fmtP(S.ktPct), { span: 2, al: 'center', b: true })],
  ];
  const lv = (p: number) => { const l = levelOf(p); return l ? 'mức ' + l : 'chưa xếp mức'; };
  const blocks: Report['blocks'] = [
    { k: 'h', t: 'IV. KẾT QUẢ ĐÁNH GIÁ THEO THANG ĐIỂM TRONG TIÊU CHÍ CHẤT LƯỢNG PXN' },
    { k: 'table', widths: [8, 27, 9, 9, 12, 10, 12, 10], head: 2, rows },
    { k: 'p', t: `Mức chất lượng theo tỷ lệ điểm: đơn vị tự đánh giá ${lv(S.selfPct)}${S.ktPct !== null ? '; Đoàn KT ' + lv(S.ktPct) : ''}.` },
    { k: 'p', t: `Tiêu chí bắt buộc (đơn vị tự đánh giá): (*) đạt ${totals.starOk}/${totals.star}; (***) đạt ${totals.triOk}/${totals.tri}.` },
  ];
  if (S.entered && !S.all) blocks.push({ k: 'p', t: `Đoàn KT: mới nhập điểm ${S.entered}/${chapters.length} chương; tổng điểm và tỷ lệ sẽ hiện khi nhập đủ.`, i: true, small: true });
  if (meta.ngayTu || meta.ngayKT) blocks.push({ k: 'p', t: [meta.ngayTu ? 'Ngày tự đánh giá: ' + meta.ngayTu : '', meta.ngayKT ? 'Ngày đoàn kiểm tra: ' + meta.ngayKT : ''].filter(Boolean).join('    ') });
  blocks.push({ k: 'p', t: 'Ghi chú: điểm “Đơn vị tự đánh giá” lấy tự động từ hồ sơ hiện có trong phần mềm và các tiêu chí đã chấm tại chỗ; điểm “Đoàn KT” do đoàn kiểm tra nhập. Mức chính thức do đoàn đánh giá kết luận.', i: true, small: true });
  return { title: 'Phiếu kết quả đánh giá theo thang điểm', org: ORG, blocks, footer: 'In lúc ' + stamp() };
}
export function chapterReport(chapters: ChapterSummary[], t: { count: number; max: number; du: number; motPhan: number; thieu: number; taiCho: number; earned: number; pct: number }): Report {
  const n = (x: number) => c(String(x), { al: 'center' });
  const rows: Cell[][] = [
    ['Chương', 'Tiêu chí', 'Điểm tối đa', 'Đủ', 'Một phần', 'Thiếu', 'Tại chỗ', 'Điểm đạt', 'Tỷ lệ'].map((x) => c(x)),
    ...chapters.map((ch): Cell[] => [c(`Chương ${ROMAN[ch.ch]}. ${ch.name}`), n(ch.count), c(fmtN(ch.max), { al: 'center' }), n(ch.du), n(ch.motPhan), n(ch.thieu), n(ch.taiCho), c(fmtN(ch.earned), { al: 'center', b: true }), c(fmtP(ch.pct), { al: 'center' })]),
    [c('Tổng cộng', { b: true }), c(String(t.count), { al: 'center', b: true }), c(fmtN(t.max), { al: 'center', b: true }), c(String(t.du), { al: 'center', b: true }), c(String(t.motPhan), { al: 'center', b: true }), c(String(t.thieu), { al: 'center', b: true }), c(String(t.taiCho), { al: 'center', b: true }), c(fmtN(t.earned), { al: 'center', b: true }), c(fmtP(t.pct), { al: 'center', b: true })],
  ];
  return { title: 'Số tiêu chí và điểm từng chương', org: ORG, blocks: [
    { k: 'h', t: 'SỐ TIÊU CHÍ VÀ ĐIỂM TỪNG CHƯƠNG' },
    { k: 'table', widths: [30, 8, 9, 7, 9, 8, 8, 9, 9], head: 1, rows },
    { k: 'p', t: 'Quy ước: Đủ hồ sơ = 100% điểm tiêu chí; Một phần = 50%; Thiếu = 0. Tại chỗ: tiêu chí chỉ kiểm chứng được khi đánh giá thực tế, chỉ tính điểm sau khi chấm tay. Mức chính thức còn cần đạt đủ tiêu chí (*)/(***) và do đoàn đánh giá kết luận.', i: true, small: true },
  ], footer: 'In lúc ' + stamp(), landscape: false };
}
export type GapRow = { id: string; ch: number; title: string; mark: string; pts: number; status: string; missing: string[]; manual?: boolean };
export function gapsReport(gaps: GapRow[]): Report {
  const rows: Cell[][] = [['STT', 'Mã', 'Tiêu chí', 'Điểm', 'Hồ sơ còn thiếu / việc cần làm'].map((x) => c(x)),
    ...gaps.map((g, i): Cell[] => [c(String(i + 1), { al: 'center' }), c(g.id, { al: 'center' }), c(g.title + (g.mark ? ` (${g.mark})` : '') + `\n[${g.status}]`), c(fmtN(g.pts), { al: 'center' }), c((g.manual ? ['Cần khắc phục tại chỗ để đạt tiêu chí này'] : []).concat(g.missing).map((m) => '• ' + m).join('\n'))])];
  return { title: 'Hồ sơ còn thiếu', org: ORG, blocks: [
    { k: 'h', t: `HỒ SƠ CÒN THIẾU (${gaps.length} tiêu chí)` },
    gaps.length ? { k: 'table', widths: [7, 8, 38, 8, 39], head: 1, rows } : { k: 'p', t: 'Tất cả tiêu chí có thể kiểm chứng bằng hồ sơ đều đã đủ.' },
    { k: 'p', t: 'Bổ sung hồ sơ vào đúng thư mục chương trong phần mềm; điểm và số tiêu chí tự cập nhật.', i: true, small: true },
  ], footer: 'In lúc ' + stamp() };
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
