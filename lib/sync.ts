// Đồng bộ phía trình duyệt: trạng thái chung (để hiện thông báo), gửi bản ghi lên máy chủ, phân loại lỗi
// (mất mạng/Wi-Fi, máy chủ ứng dụng, Supabase, phiên đăng nhập...) và tự đẩy các thay đổi đang chờ trong IndexedDB.
import { idbAll, idbPut, idbAddConflict, type IdbRecord } from './idb';
import { isGatedRelPath } from './gate';

export type SyncErrorKind = 'offline' | 'server' | 'supabase' | 'drive' | 'config' | 'auth' | 'conflict' | 'blocked' | 'storage' | 'local';
export type NetQuality = 'good' | 'weak' | 'unstable' | 'offline';
export type SyncState = {
  online: boolean; pending: number; conflicts: number;
  error: null | { kind: SyncErrorKind; message: string; docId?: string; at: number };
  okAt: number | null; okCount: number; syncing: boolean; active: string | null;
  quality: NetQuality; hold: boolean; ask: boolean; saveFail: number; failSince: number | null; // chất lượng mạng, chế độ "lưu tạm", hỏi người dùng, số lần lưu lỗi liên tiếp
};
const SERVER_STATE: SyncState = { online: true, pending: 0, conflicts: 0, error: null, okAt: null, okCount: 0, syncing: false, active: null, quality: 'good', hold: false, ask: false, saveFail: 0, failSince: null };
let state: SyncState = SERVER_STATE;
const subs = new Set<() => void>();
let snoozeUntil = 0;
let rescueFn: (() => { id: string; title: string; note: string; editedContent: string }) | null = null;
const set = (p: Partial<SyncState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

export const bus = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  get: () => state,
  getServer: () => SERVER_STATE,
  setOnline(v: boolean) { if (state.online !== v) set({ online: v }); },
  setCounts(pending: number, conflicts: number) { if (state.pending !== pending || state.conflicts !== conflicts) set({ pending, conflicts }); },
  setSyncing(v: boolean) { if (state.syncing !== v) set({ syncing: v }); },
  setActive(id: string | null) { set({ active: id }); },
  fail(kind: SyncErrorKind, message: string, docId?: string) { set({ error: { kind, message, docId, at: Date.now() } }); },
  // Lưu/đồng bộ thành công: xóa lỗi kết nối (lỗi xung đột/bộ nhớ vẫn giữ để người dùng xử lý).
  ok(count = 0) {
    const keep = state.error && (state.error.kind === 'conflict' || state.error.kind === 'storage' || state.error.kind === 'blocked' || state.error.kind === 'local');
    set({ error: keep ? state.error : null, okAt: Date.now(), okCount: state.okCount + count, saveFail: 0, failSince: null });
  },
  // Lưu lên máy chủ lỗi liên tiếp (dùng để nâng mức cảnh báo "hệ thống không lưu được").
  noteSaveFail() { set({ saveFail: state.saveFail + 1, failSince: state.failSince || Date.now() }); },
  noteSaveOk() { if (state.saveFail || state.failSince) set({ saveFail: 0, failSince: null }); },
  // Chế độ "lưu tạm": chỉ lưu trong trình duyệt, không cố gửi lên máy chủ cho tới khi mạng ổn định (tự đẩy lên lại). Nhớ trong phiên làm việc.
  setHold(v: boolean) { try { sessionStorage.setItem('qms-hold', v ? '1' : '0'); } catch { /* bỏ qua */ } if (state.hold !== v || state.ask) set({ hold: v, ask: false }); },
  loadHold() { try { if (sessionStorage.getItem('qms-hold') === '1' && !state.hold) set({ hold: true }); } catch { /* bỏ qua */ } },
  setAsk(v: boolean) { if (state.ask !== v) set({ ask: v }); },
  snooze(ms: number) { snoozeUntil = Date.now() + ms; if (state.ask) set({ ask: false }); },
  snoozed: () => Date.now() < snoozeUntil,
  setQuality(q: NetQuality) { if (state.quality !== q) set({ quality: q }); },
  // Nội dung đang nhập của tài liệu đang mở (để tải bản sao khẩn cấp khi không lưu được).
  setRescue(fn: (() => { id: string; title: string; note: string; editedContent: string }) | null) { rescueFn = fn; },
  clearError() { set({ error: null }); },
};

// ---- Chất lượng mạng: dựa vào kết quả/thời gian của các lần lưu và kiểm tra thật gần đây + thông tin mạng của trình duyệt ----
type Sample = { t: number; ok: boolean; ms: number };
let samples: Sample[] = [];
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
export function computeQuality(): NetQuality {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const now = Date.now(); samples = samples.filter((s) => now - s.t < 180000).slice(-8);
  const last = samples.slice(-4), fails = last.filter((s) => !s.ok).length;
  const lastTwoOk = samples.length >= 2 && samples[samples.length - 1].ok && samples[samples.length - 2].ok; // hai lần gần nhất đều thành công: đã hồi phục
  if (!lastTwoOk && ((samples.length >= 2 && !samples[samples.length - 1].ok && !samples[samples.length - 2].ok) || fails >= 2)) return 'unstable'; // chập chờn: lỗi liên tiếp hoặc lúc được lúc không
  const c = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
  const slow = !!c && (['slow-2g', '2g'].includes(c.effectiveType) || c.rtt > 1500 || (c.downlink > 0 && c.downlink < 0.3));
  const okMs = samples.filter((s) => s.ok).map((s) => s.ms).slice(-3);
  if (slow || (okMs.length >= 2 && median(okMs) > 6000) || okMs.some((m) => m > 12000)) return 'weak'; // yếu: chậm bất thường
  return 'good';
}
export const net = {
  sample(ok: boolean, ms: number) { samples.push({ t: Date.now(), ok, ms }); samples = samples.slice(-8); bus.setQuality(computeQuality()); },
  refresh() { bus.setQuality(computeQuality()); },
  // Ổn định: hai lần đo liên tiếp thành công và nhanh, không còn dấu hiệu mạng yếu.
  stable(): boolean { const l = samples.slice(-2); return computeQuality() === 'good' && l.length === 2 && l.every((s) => s.ok && s.ms < 5000); },
  reset() { samples = []; bus.setQuality(computeQuality()); },
};

export async function refreshPending(): Promise<void> {
  try {
    const all = await idbAll();
    bus.setCounts(all.filter((r) => r.unsynced).length, all.filter((r) => r.conflict).length);
  } catch { /* IndexedDB không khả dụng: bỏ qua */ }
}

// Tên hiển thị của tài liệu từ mã (mã = đường dẫn tệp mã hóa base64url).
export function docLabel(id: string): string {
  try {
    const s = decodeURIComponent(escape(atob(id.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(id.length / 4) * 4, '='))));
    const base = s.split(/[\\/]/).pop() || s;
    return base.replace(/\.(docx|xlsx|pdf)$/i, '');
  } catch { return id.slice(0, 24); }
}

async function fetchTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

export type PushOutcome =
  | { kind: 'ok'; version: number | null }
  | { kind: 'conflict'; row: any }
  | { kind: 'too-large' }
  | { kind: 'offline' | 'server' | 'supabase' | 'drive' | 'config' | 'auth' | 'blocked'; message: string };

// Gửi một bản ghi lên /api/records và phân loại kết quả/lỗi (dùng chung cho trang tài liệu và bộ đẩy nền).
export async function postRecord(docId: string, data: { note: string; editedContent: string; savedAt: number }, baseRev: number | undefined, opts?: { keepalive?: boolean }): Promise<PushOutcome> {
  const body = JSON.stringify({ document_id: docId, data, user_id: 'anonymous', base_rev: baseRev });
  let r: Response; const t0 = Date.now();
  try {
    r = await fetchTimeout('/api/records', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: !!opts?.keepalive && body.length < 60000 }, 30000);
    net.sample(true, Date.now() - t0); // máy chủ đã phản hồi: mạng thông (kể cả khi máy chủ báo lỗi)
  } catch {
    net.sample(false, Date.now() - t0);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { kind: 'offline', message: 'Mất kết nối mạng/Wi-Fi.' };
    return { kind: 'server', message: 'Không kết nối được máy chủ ứng dụng (mạng vẫn bật): máy chủ đang tắt/khởi động lại hoặc đường truyền chập chờn.' };
  }
  const ctype = r.headers.get('content-type') || '';
  // Hết phiên đăng nhập: middleware chuyển sang trang /login (HTML) — không được coi là đã lưu thành công.
  if (r.redirected || !ctype.includes('json')) return { kind: 'auth', message: 'Phiên đăng nhập đã hết hạn hoặc bị chuyển hướng. Hãy đăng nhập lại (dữ liệu vẫn được giữ trong trình duyệt).' };
  const v = await r.json().catch(() => null);
  if (r.ok) return v && v.data ? { kind: 'ok', version: v.data.version !== undefined && v.data.version !== null ? Number(v.data.version) || 0 : null } : { kind: 'server', message: 'Máy chủ trả về dữ liệu không hợp lệ.' };
  if (r.status === 409) return { kind: 'conflict', row: v?.data };
  if (r.status === 413) return { kind: 'too-large' };
  if (r.status === 403) return { kind: 'blocked', message: v?.error || 'Thư mục được bảo vệ bằng passkey: hãy nhập passkey để đồng bộ.' };
  if (r.status === 503) return { kind: 'config', message: v?.error || 'Máy chủ chưa cấu hình nơi lưu dữ liệu.' };
  if (v?.archived && v?.error) return { kind: 'drive', message: String(v.error) };
  if (v?.error) return { kind: 'supabase', message: String(v.error) };
  return { kind: 'server', message: 'Máy chủ phản hồi lỗi (HTTP ' + r.status + ').' };
}

export const statusTextFor = (o: Exclude<PushOutcome, { kind: 'ok' } | { kind: 'conflict' } | { kind: 'too-large' }>) => {
  switch (o.kind) {
    case 'offline': return 'Mất mạng/Wi-Fi — đã lưu an toàn trong trình duyệt (IndexedDB), sẽ tự đẩy lên khi có mạng lại.';
    case 'server': return 'Đã lưu trong trình duyệt; ' + o.message + ' Sẽ tự thử lại.';
    case 'supabase': return 'Đã lưu trong trình duyệt; LỖI SUPABASE: ' + o.message + ' Sẽ tự thử lại.';
    case 'drive': return 'Đã lưu trong trình duyệt; LỖI GOOGLE DRIVE: ' + o.message + ' Sẽ tự thử lại.';
    case 'auth': return 'Đã lưu trong trình duyệt; ' + o.message;
    case 'blocked': return 'Đã lưu trong trình duyệt; ' + o.message;
    default: return 'Đã lưu trong trình duyệt; ' + o.message;
  }
};

// Mã tài liệu (base64url của đường dẫn tệp) -> đường dẫn; dùng để biết tài liệu có nằm trong thư mục bảo vệ bằng passkey không.
export function relOfId(id: string): string {
  try { return decodeURIComponent(escape(atob(id.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(id.length / 4) * 4, '=')))); } catch { return ''; }
}
export const isGatedId = (id: string) => isGatedRelPath(relOfId(id));
const sameContent = (a: { note?: string; editedContent?: string }, b: { note?: string; editedContent?: string }) => (a.note || '') === (b.note || '') && (a.editedContent || '') === (b.editedContent || '');

// Đọc bản hiện tại trên máy chủ của một tài liệu (để so sánh/xử lý xung đột).
export async function fetchServerRecord(id: string): Promise<{ kind: 'ok'; version: number; data: { note?: string; editedContent?: string; savedAt?: number } | null } | { kind: 'blocked' | 'auth' | 'offline' | 'server' | 'supabase'; message: string }> {
  let r: Response;
  try { r = await fetchTimeout('/api/records?document_id=' + encodeURIComponent(id), { cache: 'no-store' }, 30000); }
  catch { return { kind: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'server', message: 'Không kết nối được máy chủ.' }; }
  if (r.redirected || !(r.headers.get('content-type') || '').includes('json')) return { kind: 'auth', message: 'Phiên đăng nhập đã hết hạn: hãy đăng nhập lại.' };
  const v = await r.json().catch(() => null);
  if (r.status === 403) return { kind: 'blocked', message: v?.error || 'Thư mục được bảo vệ bằng passkey.' };
  if (!r.ok) return { kind: 'supabase', message: String(v?.error || 'Máy chủ lỗi HTTP ' + r.status) };
  return { kind: 'ok', version: Number(v?.data?.version) || 0, data: v?.data?.data || null };
}

export type FlushIssue = { id: string; kind: 'conflict' | 'blocked' | 'active' | 'too-large'; message: string };
export type FlushResult = { pushed: number; remaining: number; issues: FlushIssue[] };
let flushing: Promise<FlushResult> | null = null;
// Đẩy mọi thay đổi đang chờ trong IndexedDB lên máy chủ. Không còn bỏ qua im lặng: mọi bản ghi không đẩy được đều được báo rõ lý do
// (xung đột phiên bản / thư mục cần passkey / đang mở ở thẻ này / quá lớn) và hiện thông báo kèm nút xử lý.
export function flushPending(opts?: { force?: boolean }): Promise<FlushResult> {
  if (opts?.force && state.hold) bus.setHold(false); // người dùng chủ động đẩy: thoát chế độ lưu tạm
  if (state.hold) return Promise.resolve({ pushed: 0, remaining: state.pending, issues: [] }); // đang lưu tạm: chờ mạng ổn định
  if (flushing) return flushing;
  flushing = (async () => {
    let pushed = 0; const issues: FlushIssue[] = []; let hardError = false;
    bus.setSyncing(true);
    // Bản của thiết bị trùng nội dung với máy chủ => không phải xung đột thật: đánh dấu đã đồng bộ.
    const markSynced = async (rec: IdbRecord, version: number) => { const cur = (await idbAll()).find((x) => x.id === rec.id) || rec; await idbPut({ id: cur.id, note: cur.note, editedContent: cur.editedContent, savedAt: cur.savedAt, rev: version, unsynced: false, updatedAt: Date.now() }).catch(() => {}); };
    try {
      const all = await idbAll();
      for (const rec of all.filter((r) => r.unsynced)) {
        const label = docLabel(rec.id);
        if (rec.id === state.active) { issues.push({ id: rec.id, kind: 'active', message: 'Tài liệu "' + label + '" đang mở ở thẻ này: tự đồng bộ khi bạn dừng nhập.' }); continue; }
        if (rec.conflict) { // đã gắn xung đột từ lần trước: kiểm tra lại, trùng nội dung thì tự giải quyết, không thì báo rõ
          const sv = await fetchServerRecord(rec.id);
          if (sv.kind === 'ok' && sv.data && sameContent(rec, sv.data)) { await markSynced(rec, sv.version); pushed++; continue; }
          if (sv.kind === 'blocked') { issues.push({ id: rec.id, kind: 'blocked', message: 'Tài liệu "' + label + '" nằm trong thư mục được bảo vệ bằng passkey: hãy nhập passkey để đồng bộ.' }); continue; }
          if (sv.kind !== 'ok') { bus.fail(sv.kind, sv.message); hardError = true; break; }
          issues.push({ id: rec.id, kind: 'conflict', message: 'Tài liệu "' + label + '" đã được cập nhật ở thiết bị khác: hãy chọn giữ bản của bạn hay dùng bản máy chủ.' }); continue;
        }
        const out = await postRecord(rec.id, { note: rec.note || '', editedContent: rec.editedContent || '', savedAt: rec.savedAt || rec.updatedAt }, typeof rec.rev === 'number' ? rec.rev : undefined);
        if (out.kind === 'ok') {
          const cur = (await idbAll()).find((x) => x.id === rec.id);
          const same = !cur || (cur.savedAt === rec.savedAt && cur.editedContent === rec.editedContent && cur.note === rec.note);
          const next: IdbRecord = { ...(cur || rec), rev: out.version ?? rec.rev, unsynced: same ? false : true, updatedAt: Date.now() };
          await idbPut(next).catch(() => {});
          pushed++;
        } else if (out.kind === 'conflict') {
          const srv = out.row?.data as { note?: string; editedContent?: string } | undefined;
          if (srv && sameContent(rec, srv)) { await markSynced(rec, Number(out.row?.version) || 0); pushed++; continue; } // trùng nội dung: không phải xung đột thật
          await idbPut({ ...rec, conflict: true, updatedAt: Date.now() }).catch(() => {});
          issues.push({ id: rec.id, kind: 'conflict', message: 'Tài liệu "' + label + '" đã được cập nhật ở thiết bị khác: hãy chọn giữ bản của bạn hay dùng bản máy chủ.' });
        } else if (out.kind === 'too-large') {
          issues.push({ id: rec.id, kind: 'too-large', message: 'Tài liệu "' + label + '" quá lớn để lưu lên máy chủ (giới hạn khoảng 4 MB): hãy giảm số lượng/kích thước ảnh. Bản của bạn vẫn nằm trong trình duyệt.' });
        } else if (out.kind === 'blocked') {
          issues.push({ id: rec.id, kind: 'blocked', message: 'Tài liệu "' + label + '" nằm trong thư mục được bảo vệ bằng passkey (hoặc phiên passkey đã hết hạn sau 8 giờ / đã bấm Khóa): hãy nhập passkey để đồng bộ.' });
        } else {
          bus.noteSaveFail(); bus.fail(out.kind, out.message); hardError = true;
          break; // lỗi chung (mạng/Supabase/đăng nhập): dừng, thử lại sau
        }
      }
    } catch { /* IndexedDB lỗi: bỏ qua */ }
    await refreshPending();
    // Hiện thông báo cho vấn đề cần người dùng xử lý (không lặp lại nếu đúng thông báo đó đang hiển thị, để không "nhảy" lại sau khi đã ẩn).
    if (!hardError) {
      const pick = issues.find((x) => x.kind === 'conflict') || issues.find((x) => x.kind === 'blocked') || issues.find((x) => x.kind === 'too-large');
      const cur = state.error;
      if (pick) { const k = (pick.kind === 'too-large' ? 'storage' : pick.kind) as SyncErrorKind; if (!(cur && cur.kind === k && cur.docId === pick.id)) bus.fail(k, pick.message, pick.id); }
      else if (cur && (cur.kind === 'conflict' || cur.kind === 'blocked' || cur.kind === 'storage')) bus.clearError();
    }
    if (pushed > 0) bus.ok(pushed);
    bus.setSyncing(false);
    return { pushed, remaining: state.pending, issues };
  })().finally(() => { flushing = null; });
  return flushing;
}

// Giải quyết một bản ghi bị xung đột phiên bản. Cả hai bản đều được giữ lại: bản bị thay thế được cất vào mục "bản bị thay thế" (và lịch sử sao lưu của máy chủ).
export async function resolveConflict(id: string, choice: 'mine' | 'server'): Promise<{ ok: boolean; message: string }> {
  const rec = (await idbAll()).find((x) => x.id === id);
  if (!rec) return { ok: false, message: 'Không còn bản ghi này trong trình duyệt.' };
  const sv = await fetchServerRecord(id);
  if (sv.kind !== 'ok') return { ok: false, message: sv.kind === 'blocked' ? 'Cần nhập passkey của thư mục trước.' : sv.message };
  const server = sv.data || {};
  if (choice === 'server') {
    await idbAddConflict({ docId: id, note: rec.note, editedContent: rec.editedContent, savedAt: rec.savedAt, rev: rec.rev, unsynced: true, reason: 'dùng bản máy chủ' }).catch(() => {});
    await idbPut({ id, note: server.note || '', editedContent: server.editedContent || '', savedAt: Number(server.savedAt) || Date.now(), rev: sv.version, unsynced: false, updatedAt: Date.now() });
    await refreshPending();
    return { ok: true, message: 'Đã dùng bản máy chủ cho "' + docLabel(id) + '" (bản của bạn được giữ ở mục "bản bị thay thế").' };
  }
  await idbAddConflict({ docId: id, note: server.note, editedContent: server.editedContent, savedAt: server.savedAt, rev: sv.version, reason: 'bản máy chủ bị ghi đè' }).catch(() => {});
  const out = await postRecord(id, { note: rec.note || '', editedContent: rec.editedContent || '', savedAt: rec.savedAt || rec.updatedAt || Date.now() }, sv.version);
  if (out.kind !== 'ok') return { ok: false, message: out.kind === 'conflict' ? 'Máy chủ vừa có bản mới hơn: hãy thử lại.' : out.kind === 'too-large' ? 'Nội dung quá lớn để lưu lên máy chủ.' : out.message };
  await idbPut({ id, note: rec.note, editedContent: rec.editedContent, savedAt: rec.savedAt, rev: out.version ?? sv.version, unsynced: false, updatedAt: Date.now() });
  await refreshPending();
  return { ok: true, message: 'Đã đẩy bản của bạn lên máy chủ cho "' + docLabel(id) + '" (bản máy chủ cũ được giữ ở mục "bản bị thay thế" và lịch sử sao lưu).' };
}

// Kiểm tra kết nối: mạng → máy chủ ứng dụng → Supabase. Trả về loại lỗi cụ thể để thông báo đúng nguyên nhân.
export async function probe(): Promise<{ ok: boolean; kind?: SyncErrorKind; message?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, kind: 'offline', message: 'Mất kết nối mạng/Wi-Fi.' };
  let r: Response; const t0 = Date.now();
  try { r = await fetchTimeout('/api/sync/ping', { cache: 'no-store' }, 15000); net.sample(true, Date.now() - t0); }
  catch { net.sample(false, Date.now() - t0); return { ok: false, kind: (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'server', message: 'Không kết nối được máy chủ ứng dụng (mạng vẫn bật).' }; }
  if (r.redirected || !(r.headers.get('content-type') || '').includes('json')) return { ok: false, kind: 'auth', message: 'Phiên đăng nhập đã hết hạn: hãy đăng nhập lại.' };
  const v = await r.json().catch(() => null);
  if (r.ok && v?.ok) return { ok: true };
  return { ok: false, kind: 'supabase', message: String(v?.error || 'Supabase không truy cập được.') };
}

// Tải ngay bản sao toàn bộ dữ liệu CHƯA đẩy lên máy chủ (trong IndexedDB) + nội dung đang nhập của tài liệu đang mở.
// Dùng khi hệ thống không lưu được: có thể nạp lại sau (Sao lưu & Đồng bộ) hoặc mở bằng trình duyệt.
export async function downloadUnsaved(): Promise<number> {
  const recs = (await idbAll().catch(() => [] as IdbRecord[])).filter((r) => r.unsynced);
  const cur = rescueFn ? rescueFn() : null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const payload = { schema: 'smartlab-qms-unsaved-v1', saved_at: new Date().toISOString(), current: cur && { document_id: cur.id, title: cur.title, note: cur.note, editedContent: cur.editedContent }, records: recs.map((r) => ({ document_id: r.id, title: docLabel(r.id), note: r.note, editedContent: r.editedContent, savedAt: r.savedAt })) };
  const save = (name: string, text: string, type: string) => { const a = document.createElement('a'); const u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  save('du-lieu-chua-luu_' + stamp + '.json', JSON.stringify(payload, null, 1), 'application/json');
  if (cur && (cur.editedContent || cur.note).trim()) setTimeout(() => save('noi-dung-dang-nhap_' + stamp + '.html', '<!doctype html><meta charset="utf-8"><title>' + cur.title.replace(/[<>&]/g, '') + '</title>' + (cur.note.trim() ? '<p><b>Ghi chú:</b> ' + cur.note.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] as string)) + '</p><hr>' : '') + cur.editedContent, 'text/html'), 500);
  return recs.length + (cur ? 1 : 0);
}
