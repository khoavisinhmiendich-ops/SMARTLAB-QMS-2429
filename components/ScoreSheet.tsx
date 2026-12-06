'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { levelOf, type ChapterSummary } from '@/lib/criteria';
import { phieuReport, phieuSums, ktNum, fmtN, fmtP, PHIEU_NAMES } from '@/lib/criteriaReports';
import ReportButtons from './ReportButtons';
// Phiếu "Kết quả đánh giá theo thang điểm trong tiêu chí chất lượng PXN": cột đơn vị tự đánh giá tự tính từ kết quả chấm hiện tại
// (tự cập nhật khi bổ sung hồ sơ/chấm tại chỗ hoặc bấm “Cập nhật ngay”); cột Đoàn KT do đoàn kiểm tra nhập và được lưu dùng chung các máy.
const KKEY = 'criteria-doankt-v1', LKEY = 'smartlab-qms-criteria-doankt';
type Saved = { kt: Record<string, string>; ngayTu: string; ngayKT: string };
type Totals = { count: number; max: number; earned: number; star: number; starOk: number; tri: number; triOk: number };
export default function ScoreSheet({ chapters, totals, onRefresh, loading }: { chapters: ChapterSummary[]; totals: Totals; onRefresh: () => void; loading: boolean }) {
  const [d, setD] = useState<Saved>({ kt: {}, ngayTu: '', ngayKT: '' }), [msg, setMsg] = useState(''), [ready, setReady] = useState(false);
  const rev = useRef(0), timer = useRef<number | null>(null), dirty = useRef(false), latest = useRef(d); latest.current = d;
  useEffect(() => { // nạp: máy chủ (dùng chung) → dự phòng trình duyệt
    let on = true;
    const local = () => { try { const l = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (l && typeof l === 'object') setD({ kt: l.kt || {}, ngayTu: l.ngayTu || '', ngayKT: l.ngayKT || '' }); } catch { /* bỏ qua */ } };
    fetch('/api/records?document_id=' + KKEY, { cache: 'no-store' }).then((r) => r.json()).then((j) => {
      if (!on) return; const rec = j?.data, x = rec?.data;
      if (x && typeof x === 'object' && (x.kt || x.ngayTu || x.ngayKT)) { setD({ kt: x.kt || {}, ngayTu: x.ngayTu || '', ngayKT: x.ngayKT || '' }); rev.current = Number(rec?.version) || 0; } else local();
    }).catch(local).finally(() => on && setReady(true));
    return () => { on = false; };
  }, []);
  const save = async () => {
    const data = latest.current; dirty.current = false; setMsg('Đang lưu…');
    try { localStorage.setItem(LKEY, JSON.stringify(data)); } catch { /* bỏ qua */ }
    const send = (base: number) => fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_id: KKEY, data, base_rev: base }) });
    try {
      let res = await send(rev.current);
      if (res.status === 409) { const cur = await res.json(); res = await send(Number(cur?.data?.version) || 0); } // một phiếu: bản đang nhập thắng
      const j = await res.json().catch(() => ({}));
      if (res.ok) { rev.current = Number(j?.data?.version) || 0; setMsg('Đã lưu · dùng chung mọi máy'); } else setMsg('Chưa lưu được lên máy chủ — đang lưu tạm trên trình duyệt này');
    } catch { setMsg('Chưa lưu được lên máy chủ — đang lưu tạm trên trình duyệt này'); }
  };
  const change = (patch: Partial<Saved>) => { setD((p) => ({ ...p, ...patch })); dirty.current = true; setMsg('Chưa lưu…'); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => { void save(); }, 900); };
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); if (dirty.current) void save(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const S = useMemo(() => phieuSums(chapters, d.kt), [chapters, d.kt]);
  const lv = (p: number) => { const l = levelOf(p); return l ? 'mức ' + l : 'chưa xếp mức'; };
  return <section className="library-section score-sheet" aria-label="Phiếu kết quả đánh giá theo thang điểm">
    <div className="section-heading"><div><div className="eyebrow">PHIẾU ĐÁNH GIÁ</div><h2>Kết quả đánh giá theo thang điểm trong tiêu chí chất lượng PXN</h2><p>Cột “Đơn vị tự đánh giá” tự tính từ kết quả chấm hiện tại và tự cập nhật khi bổ sung hồ sơ hoặc chấm tại chỗ (hoặc bấm “Cập nhật ngay”). Cột “Đoàn KT” do đoàn kiểm tra nhập.</p></div>
      <div className="library-tools"><button type="button" className="btn" onClick={onRefresh} disabled={loading}>{loading ? 'Đang cập nhật…' : '↻ Cập nhật ngay'}</button><ReportButtons build={() => phieuReport(chapters, totals, d.kt, { ngayTu: d.ngayTu, ngayKT: d.ngayKT })} filename="Phieu-ket-qua-danh-gia-theo-thang-diem" /></div></div>
    <div className="ss-wrap"><table className="ss-table">
      <thead><tr><th rowSpan={2}>STT</th><th rowSpan={2}>Nội dung</th><th colSpan={2}>Điểm chuẩn</th><th colSpan={4}>Điểm đánh giá (bao gồm cả các điểm bắt buộc)</th></tr>
        <tr><th>Số tiêu chí</th><th>Điểm tối đa</th><th>Đơn vị tự đánh giá</th><th>Tỷ lệ đạt</th><th>Đoàn KT</th><th>Tỷ lệ đạt</th></tr></thead>
      <tbody>{chapters.map((c, i) => { const v = S.vals[i], raw = d.kt[c.ch] ?? '', bad = raw.trim() !== '' && v === null;
        return <tr key={c.ch}><td className="ss-c">{i + 1}</td><td>{PHIEU_NAMES[i] || 'Chương ' + c.ch}</td><td className="ss-c">{c.count}</td><td className="ss-c">{fmtN(c.max)}</td><td className="ss-c ss-self"><b>{fmtN(c.earned)}</b></td><td className="ss-c">{fmtP(c.pct)}</td>
          <td className="ss-c"><input className={'ss-in' + (bad ? ' bad' : '')} inputMode="decimal" aria-label={`Điểm Đoàn kiểm tra, ${PHIEU_NAMES[i]}`} aria-invalid={bad} placeholder={'0–' + fmtN(c.max)} value={raw} disabled={!ready} onChange={(e) => change({ kt: { ...d.kt, [c.ch]: e.target.value } })} />{bad && <small className="ss-err">Nhập 0–{fmtN(c.max)}</small>}</td>
          <td className="ss-c">{v === null ? '' : fmtP(c.max ? v / c.max * 100 : 0)}</td></tr>; })}
        <tr className="ss-total"><td/><td><b>Tổng điểm</b></td><td className="ss-c"><b>{totals.count}</b></td><td className="ss-c"><b>{fmtN(S.max)}</b></td><td className="ss-c"><b>{fmtN(S.self)}</b></td><td className="ss-c"><b>{fmtP(S.selfPct)}</b></td><td className="ss-c"><b>{S.ktSum === null ? '' : fmtN(S.ktSum)}</b></td><td className="ss-c"><b>{S.ktPct === null ? '' : fmtP(S.ktPct)}</b></td></tr>
        <tr className="ss-total"><td/><td><b>% điểm đạt được</b></td><td colSpan={2}/><td className="ss-c" colSpan={2}><b>{fmtP(S.selfPct)}</b></td><td className="ss-c" colSpan={2}><b>{S.ktPct === null ? '' : fmtP(S.ktPct)}</b></td></tr></tbody>
    </table></div>
    <div className="ss-meta"><label>Ngày tự đánh giá<input type="text" value={d.ngayTu} placeholder="dd/mm/yyyy" onChange={(e) => change({ ngayTu: e.target.value })} disabled={!ready} /></label><label>Ngày đoàn kiểm tra<input type="text" value={d.ngayKT} placeholder="dd/mm/yyyy" onChange={(e) => change({ ngayKT: e.target.value })} disabled={!ready} /></label></div>
    <p className="ss-sum">Mức theo tỷ lệ điểm: đơn vị tự đánh giá <b>{lv(S.selfPct)}</b>{S.ktPct !== null && <>; Đoàn KT <b>{lv(S.ktPct)}</b></>}. Tiêu chí bắt buộc (đơn vị tự đánh giá): (*) <b>{totals.starOk}/{totals.star}</b>; (***) <b>{totals.triOk}/{totals.tri}</b>.{S.entered > 0 && !S.all && <> Đoàn KT mới nhập {S.entered}/{chapters.length} chương: tổng điểm hiện khi nhập đủ.</>} {msg && <span className="ss-save" role="status">{msg}</span>}</p>
  </section>;
}
