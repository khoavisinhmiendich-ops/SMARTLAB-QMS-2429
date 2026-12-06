'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { bus, flushPending, probe, refreshPending, docLabel, net, downloadUnsaved } from '@/lib/sync';

// Chạy ở mọi trang (trừ đăng nhập): theo dõi mạng, tự đẩy các thay đổi chờ trong IndexedDB khi có mạng lại và cảnh báo rõ ràng:
//  1) mạng yếu/chập chờn, 2) (cùng DocumentPreview) nội dung nhập bị mất hiển thị, 3) hệ thống không lưu được (lên máy chủ hoặc cả trong trình duyệt),
//  4) hỏi "lưu tạm trên trình duyệt" khi mạng không ổn; khi mạng ổn định lại thì tự động đẩy dữ liệu lưu tạm lên máy chủ.
const NET_ERR = ['offline', 'server', 'supabase', 'drive', 'config', 'auth'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export default function SyncCenter() {
  const path = usePathname() || '/';
  const s = useSyncExternalStore(bus.subscribe, bus.get, bus.getServer);
  const [toast, setToast] = useState(false);
  const [hidden, setHidden] = useState<number>(0); // thời điểm lỗi đã bị người dùng ẩn
  const [qHidden, setQHidden] = useState('');       // chất lượng mạng đã bị ẩn (hiện lại khi đổi)
  const [dl, setDl] = useState('');
  const off = path === '/login';
  const lastOk = useRef<number | null>(null);

  useEffect(() => {
    if (off) return;
    let stopped = false;
    bus.setOnline(navigator.onLine); bus.loadHold(); net.refresh();
    // Đang lưu tạm: chỉ coi là ổn định khi hai lần kiểm tra liên tiếp đều thành công và nhanh; khi đó tự đẩy dữ liệu lưu tạm lên.
    const tryRelease = async () => {
      if (!navigator.onLine) return;
      const p1 = await probe(); if (stopped || !p1.ok) return;
      await sleep(1200); const p2 = await probe(); if (stopped || !p2.ok || !net.stable()) return;
      bus.setHold(false);
      const cur = bus.get().error; if (cur && NET_ERR.includes(cur.kind)) bus.clearError();
      await flushPending();
    };
    const sync = async () => {
      if (stopped) return;
      await refreshPending(); net.refresh();
      const st = bus.get();
      if (!navigator.onLine) { if (!st.error || st.error.kind !== 'offline') bus.fail('offline', 'Mất kết nối mạng/Wi-Fi.'); return; }
      if (st.hold) { await tryRelease(); return; }
      const needsProbe = !!st.error && NET_ERR.includes(st.error.kind);
      if (needsProbe || st.pending > 0) {
        const p = await probe();
        if (stopped) return;
        if (!p.ok) { bus.fail(p.kind || 'server', p.message || 'Lỗi kết nối.'); return; }
        if (needsProbe && st.pending === 0) bus.ok(0);
      }
      if (bus.get().pending > 0) await flushPending();
    };
    const onOnline = () => { bus.setOnline(true); net.refresh(); void sync(); };
    const onOffline = () => { bus.setOnline(false); net.refresh(); bus.fail('offline', 'Mất kết nối mạng/Wi-Fi.'); };
    const onIdb = () => { void refreshPending(); };
    const onVis = () => { if (document.visibilityState === 'visible') void sync(); };
    const conn = (navigator as any).connection; const onConn = () => net.refresh();
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline);
    window.addEventListener('qms-idb-changed', onIdb); document.addEventListener('visibilitychange', onVis); conn?.addEventListener?.('change', onConn);
    void sync();
    const iv = setInterval(() => { void sync(); }, 15000);
    return () => { stopped = true; clearInterval(iv); window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); window.removeEventListener('qms-idb-changed', onIdb); document.removeEventListener('visibilitychange', onVis); conn?.removeEventListener?.('change', onConn); };
  }, [off]);

  // Hỏi "lưu tạm trên trình duyệt?" khi mạng yếu/chập chờn kéo dài trong lúc đang nhập hoặc còn dữ liệu chờ đồng bộ.
  useEffect(() => {
    if (off) return;
    const bad = s.quality === 'weak' || s.quality === 'unstable', work = s.pending > 0 || !!s.active;
    if (!bad || s.hold) { if (s.ask) bus.setAsk(false); return; }
    if (!work || bus.snoozed() || s.ask) return;
    const t = setTimeout(() => { const x = bus.get(); if ((x.quality === 'weak' || x.quality === 'unstable') && (x.pending > 0 || x.active) && !x.hold && !bus.snoozed()) bus.setAsk(true); }, 4000);
    return () => clearTimeout(t);
  }, [off, s.quality, s.pending, s.active, s.hold, s.ask]);

  // Không lưu được cả trong trình duyệt: cảnh báo của trình duyệt khi đóng/tải lại trang.
  const localFail = s.error?.kind === 'local';
  useEffect(() => {
    if (!localFail) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [localFail]);
  useEffect(() => {
    if (!s.ask) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') bus.snooze(10 * 60 * 1000); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [s.ask]);

  // Thông báo "đã đồng bộ" tự tắt sau 6 giây.
  useEffect(() => {
    if (s.okCount > (lastOk.current || 0)) { lastOk.current = s.okCount; setToast(true); const t = setTimeout(() => setToast(false), 6000); return () => clearTimeout(t); }
  }, [s.okCount]);

  if (off) return null;
  const e = s.error;
  const showErr = !!e && e.at !== hidden;
  const retry = () => { setHidden(0); void (async () => { const p = await probe(); if (!p.ok) bus.fail(p.kind || 'server', p.message || 'Lỗi kết nối.'); else { if (bus.get().error && !['conflict', 'storage', 'local', 'blocked'].includes(bus.get().error!.kind)) bus.clearError(); await flushPending({ force: true }); } })(); };
  const download = () => { setDl('Đang tạo bản sao…'); void downloadUnsaved().then((n) => setDl(n ? 'Đã tải bản sao dữ liệu chưa lưu (' + n + ' mục).' : 'Không có dữ liệu chưa lưu để tải.')).catch(() => setDl('Không tạo được bản sao: hãy sao chép tay nội dung đang nhập.')); setTimeout(() => setDl(''), 8000); };
  const escalated = !!e && s.saveFail >= 2 && ['server', 'supabase', 'drive', 'config', 'storage'].includes(e.kind);
  const tone = !e ? 'info' : e.kind === 'offline' ? 'warn' : e.kind === 'conflict' ? 'conflict' : 'error';
  const title = !e ? '' : escalated ? 'Hệ thống chưa lưu được dữ liệu lên máy chủ' : e.kind === 'offline' ? 'Mất mạng / Wi-Fi' : e.kind === 'supabase' ? 'Lỗi đồng bộ Supabase' : e.kind === 'drive' ? 'Lỗi Google Drive' : e.kind === 'server' ? 'Không kết nối được máy chủ' : e.kind === 'auth' ? 'Hết phiên đăng nhập' : e.kind === 'conflict' ? 'Xung đột phiên bản' : e.kind === 'storage' ? 'Không lưu được' : e.kind === 'local' ? 'KHÔNG LƯU ĐƯỢC CẢ TRÊN TRÌNH DUYỆT' : e.kind === 'blocked' ? 'Thư mục có passkey' : e.kind === 'config' ? 'Chưa cấu hình lưu trữ' : 'Cần xử lý';
  const pendingLine = s.pending > 0 ? s.pending + ' thay đổi đang chờ đồng bộ — đã lưu an toàn trong trình duyệt (IndexedDB), sẽ tự đẩy lên khi kết nối được.' : '';
  const needDownload = !!e && (e.kind === 'local' || e.kind === 'storage' || escalated);
  const qBad = s.quality === 'weak' || s.quality === 'unstable';

  // (4) Hộp thoại hỏi lưu tạm
  const prompt = s.ask && !s.hold ? (
    <div className="net-prompt-back" role="presentation">
      <div className="net-prompt" role="alertdialog" aria-modal="true" aria-labelledby="np-t" aria-describedby="np-d">
        <h3 id="np-t">{s.quality === 'unstable' ? 'Mạng đang không ổn định' : 'Mạng đang yếu'}</h3>
        <p id="np-d">Việc lưu lên máy chủ đang {s.quality === 'unstable' ? 'bị gián đoạn' : 'chậm'}. <b>Bạn có muốn lưu tạm trên trình duyệt không?</b> Dữ liệu được giữ an toàn trong trình duyệt và hệ thống sẽ <b>tự động đẩy lên lại khi mạng ổn định</b>.</p>
        <div className="net-prompt-actions">
          <button type="button" className="btn btn-primary" autoFocus onClick={() => bus.setHold(true)}>Lưu tạm trên trình duyệt</button>
          <button type="button" className="btn" onClick={() => bus.snooze(10 * 60 * 1000)}>Tiếp tục lưu lên máy chủ</button>
        </div>
        <small>Nếu chọn “Tiếp tục”, app sẽ hỏi lại sau 10 phút nếu mạng vẫn chưa ổn.</small>
      </div>
    </div>
  ) : null;

  let banner: React.ReactNode = null;
  if (showErr && e && !(s.hold && NET_ERR.includes(e.kind))) { // đang lưu tạm: lỗi mạng là dự kiến, hiện thanh "đang lưu tạm" thay vì thanh lỗi
    banner = (
      <div className={'sync-banner ' + tone} role="alert" aria-live="assertive">
        <div className="sync-banner-main">
          <strong>{title}</strong>
          <span>{e.message}</span>
          {escalated && <small>Đã thử lưu {s.saveFail} lần không thành công. Dữ liệu vẫn nằm trong trình duyệt: đừng xóa dữ liệu duyệt web hoặc dữ liệu trang này. Hãy tải bản sao dữ liệu để phòng rủi ro.</small>}
          {e.kind === 'local' && <small>Dữ liệu đang nhập chưa được lưu ở đâu cả. Đừng đóng trang: tải bản sao nội dung ngay rồi giải phóng bộ nhớ trình duyệt hoặc đổi trình duyệt.</small>}
          {pendingLine && !escalated && <small>{pendingLine}</small>}
          {e.kind === 'offline' && <small>Dữ liệu đã nhập không bị mất; khi có mạng lại hệ thống tự đẩy lên và hiển thị đúng ở tài liệu đã chỉnh sửa.</small>}
          {dl && <small>{dl}</small>}
        </div>
        <div className="sync-banner-actions">
          {needDownload && <button className="btn" type="button" onClick={download}>Tải bản sao dữ liệu</button>}
          {e.kind === 'auth' && <a className="btn" href="/login">Đăng nhập lại</a>}
          {(e.kind === 'conflict' || e.kind === 'blocked') && <a className="btn" href="/backup">Xử lý ngay</a>}
          {(e.kind === 'conflict' || e.kind === 'blocked') && e.docId && <a className="btn" href={'/documents/' + encodeURIComponent(e.docId)}>Mở {docLabel(e.docId).slice(0, 24)}</a>}
          {!s.hold && ['offline', 'server', 'supabase', 'drive'].includes(e.kind) && s.pending > 0 && <button className="btn" type="button" onClick={() => bus.setHold(true)}>Lưu tạm</button>}
          <button className="btn" type="button" onClick={retry}>Thử lại ngay</button>
          <a className="btn" href="/backup">Chi tiết</a>
          <button className="btn" type="button" aria-label="Ẩn thông báo" onClick={() => setHidden(e.at)}>×</button>
        </div>
      </div>
    );
  } else if (s.hold) {
    banner = (
      <div className="sync-banner warn" role="status" aria-live="polite">
        <div className="sync-banner-main">
          <strong>Đang lưu tạm trên trình duyệt</strong>
          <span>Mạng chưa ổn định nên dữ liệu đang được lưu tạm ngay trên trình duyệt (không bị mất). Khi mạng ổn định, hệ thống sẽ tự động đẩy dữ liệu lên lại.</span>
          {s.pending > 0 && <small>{s.pending} thay đổi đang chờ đẩy lên máy chủ.</small>}
          {dl && <small>{dl}</small>}
        </div>
        <div className="sync-banner-actions">
          <button className="btn" type="button" onClick={() => { void flushPending({ force: true }); }}>Đẩy lên ngay</button>
          <button className="btn" type="button" onClick={download}>Tải bản sao</button>
        </div>
      </div>
    );
  } else if (qBad && (s.pending > 0 || s.active) && qHidden !== s.quality) {
    banner = (
      <div className="sync-banner warn" role="status" aria-live="polite">
        <div className="sync-banner-main">
          <strong>{s.quality === 'unstable' ? 'Mạng không ổn định' : 'Mạng yếu'}</strong>
          <span>{s.quality === 'unstable' ? 'Kết nối chập chờn: một số lần lưu lên máy chủ không thành công.' : 'Tín hiệu mạng yếu hoặc chậm: việc lưu lên máy chủ có thể chậm hoặc không thành công.'} Dữ liệu bạn nhập vẫn được lưu ngay trên trình duyệt và sẽ tự đẩy lên khi mạng tốt hơn.</span>
          {pendingLine && <small>{pendingLine}</small>}
        </div>
        <div className="sync-banner-actions">
          <button className="btn" type="button" onClick={() => bus.setHold(true)}>Lưu tạm trên trình duyệt</button>
          <button className="btn" type="button" aria-label="Ẩn thông báo" onClick={() => setQHidden(s.quality)}>×</button>
        </div>
      </div>
    );
  } else if (s.pending > 0) {
    banner = (
      <div className="sync-banner info" role="status">
        <div className="sync-banner-main"><strong>{s.syncing ? 'Đang đồng bộ…' : 'Chờ đồng bộ'}</strong><span>{pendingLine}</span></div>
      </div>
    );
  } else if (toast) {
    banner = <div className="sync-banner ok" role="status"><div className="sync-banner-main"><strong>Đã đồng bộ</strong><span>Các thay đổi lưu khi chưa có kết nối đã được đẩy lên máy chủ lúc {new Date(s.okAt || Date.now()).toLocaleTimeString('vi-VN')}.</span></div></div>;
  }
  return <>{prompt}<div className={'sync-wrap' + (path.startsWith('/documents/') ? ' on-doc' : '')}>{banner}</div></>;
}
