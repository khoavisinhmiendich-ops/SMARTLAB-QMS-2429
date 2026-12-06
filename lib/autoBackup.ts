import { runArchive, type ArchiveRun } from './archive';
import { driveConnection, readState, writeState } from './drive';
import { supabaseConfig } from './storage';
// Sao lưu tự động lên Google Drive theo chu kỳ (mặc định 21 ngày = 3 tuần). Dùng chính cơ chế "sao lưu bản sao" (mode copy):
// chỉ dữ liệu đã nhập, nén zip, giữ nguyên Supabase, và chỉ tải phiên bản chưa có trên Drive (lần sau tự bỏ qua phần đã sao lưu).
// Mỗi lượt chạy bị giới hạn thời gian (serverless ~60 giây) nên chia nhiều lượt: tiến độ lưu trong state, lượt sau tiếp tục.
// Cấu hình: DRIVE_AUTO_BACKUP=0 để tắt; DRIVE_AUTO_BACKUP_DAYS=21 để đổi chu kỳ.
export type AutoBackupState = {
  lastAt?: string; lastOk?: boolean; lastCopied?: number; lastFailed?: number; lastError?: string; lastTryAt?: string;
  inProgress?: boolean; startedAt?: string; cursor?: string; copied?: number; failed?: number; retryAt?: string;
};
export const autoBackupDays = () => Math.max(1, Math.min(365, Number(process.env.DRIVE_AUTO_BACKUP_DAYS) || 21));
export const autoBackupEnabled = () => process.env.DRIVE_AUTO_BACKUP !== '0';
const DAY = 86400000, RETRY_MS = 6 * 3600000;
export function describeAutoBackup(st: AutoBackupState | undefined, now = Date.now()) {
  const days = autoBackupDays(); const s = st || {}; const last = s.lastAt ? Date.parse(s.lastAt) : 0;
  const due = !autoBackupEnabled() ? null : s.inProgress ? 'đang chạy' : s.retryAt && now < Date.parse(s.retryAt) ? s.retryAt : last ? new Date(last + days * DAY).toISOString() : 'chờ lần chạy đầu tiên';
  return { enabled: autoBackupEnabled(), days, lastAt: s.lastAt || null, lastOk: s.lastOk ?? null, lastCopied: s.lastCopied ?? 0, lastFailed: s.lastFailed ?? 0, lastError: s.lastError || '', inProgress: !!s.inProgress, nextDue: due };
}
export function isDue(st: AutoBackupState | undefined, now = Date.now()): boolean {
  const s = st || {}; if (s.inProgress) return true;
  if (s.retryAt) return now >= Date.parse(s.retryAt);
  if (!s.lastAt) return true;
  return now - Date.parse(s.lastAt) >= autoBackupDays() * DAY;
}
export type AutoBackupResult = { ran: boolean; reason?: 'disabled' | 'not-connected' | 'no-supabase' | 'not-due' | 'error'; error?: string; run?: ArchiveRun; state: AutoBackupState };
export async function runAutoBackup(opts: { force?: boolean; maxMs?: number } = {}): Promise<AutoBackupResult> {
  const cur = ((await readState()).autoBackup || {}) as AutoBackupState;
  if (!autoBackupEnabled()) return { ran: false, reason: 'disabled', state: cur };
  const sb = supabaseConfig(); const c = await driveConnection();
  if (!(sb.hasUrl && sb.hasKey)) return { ran: false, reason: 'no-supabase', state: cur };
  if (!c.hasClient || !c.connected) return { ran: false, reason: 'not-connected', state: cur };
  if (!opts.force && !isDue(cur)) return { ran: false, reason: 'not-due', state: cur };
  const resume = !!cur.inProgress && !opts.force;
  const now = new Date().toISOString();
  try {
    const run = await runArchive({ mode: 'copy', limit: 80, maxMs: opts.maxMs ?? 40000, after: resume ? cur.cursor : undefined });
    const copied = (resume ? cur.copied || 0 : 0) + run.copied, failed = (resume ? cur.failed || 0 : 0) + run.failed;
    let next: AutoBackupState;
    if (run.done) {
      next = failed > 0
        ? { ...cur, inProgress: false, cursor: undefined, startedAt: undefined, copied: undefined, failed: undefined, lastTryAt: now, lastOk: false, lastCopied: copied, lastFailed: failed, lastError: run.errors[0] || 'Một số bản ghi chưa sao lưu được.', retryAt: new Date(Date.now() + RETRY_MS).toISOString() } // thử lại sau 6 giờ, không đợi 3 tuần
        : { lastAt: now, lastTryAt: now, lastOk: true, lastCopied: copied, lastFailed: 0, lastError: '', inProgress: false };
    } else next = { ...cur, inProgress: true, startedAt: resume ? cur.startedAt : now, cursor: run.cursor || (resume ? cur.cursor : undefined), copied, failed, lastTryAt: now, lastError: run.errors[0] || cur.lastError, retryAt: undefined };
    await writeState({ autoBackup: next as Record<string, unknown> }).catch(() => false);
    return { ran: true, run, state: next };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const next: AutoBackupState = { ...cur, lastTryAt: now, lastError: msg, retryAt: new Date(Date.now() + RETRY_MS).toISOString() };
    await writeState({ autoBackup: next as Record<string, unknown> }).catch(() => false);
    return { ran: false, reason: 'error', error: msg, state: next };
  }
}
