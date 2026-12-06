'use client';
import { useState } from 'react';
import { downloadDocx, printReport, type Report } from '@/lib/reportExport';
// Nút "In / Xuất PDF" (mở hộp thoại in: chọn “Lưu dưới dạng PDF”) và "Xuất Word" (.docx). Báo cáo được dựng lại từ số liệu mới nhất mỗi lần bấm.
export default function ReportButtons({ build, filename }: { build: () => Report; filename: string }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const word = async () => { setBusy(true); setMsg(''); try { await downloadDocx(build(), filename); } catch { setMsg('Không tạo được tệp Word.'); } finally { setBusy(false); } };
  const print = () => { setMsg(''); try { printReport(build()); } catch { setMsg('Không mở được hộp thoại in.'); } };
  return <span className="rb">
    <button type="button" className="btn" onClick={print} title="Mở hộp thoại in. Chọn “Lưu dưới dạng PDF” để xuất tệp PDF.">🖨 In / Xuất PDF</button>
    <button type="button" className="btn" onClick={() => void word()} disabled={busy} title="Tải tệp Word (.docx)">{busy ? 'Đang tạo…' : '⬇ Xuất Word'}</button>
    {msg && <small className="rb-msg" role="alert">{msg}</small>}
  </span>;
}
