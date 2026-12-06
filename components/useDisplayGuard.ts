'use client';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
// Bảo vệ "mất hiển thị": nếu nội dung Word đang nhập bỗng ngắn đi nhiều hoặc trống mà KHÔNG do thao tác của người dùng (gõ phím, dán, cắt, bấm nút...),
// giữ lại bản gần nhất còn đầy đủ, báo cho người dùng và cho phép khôi phục. Chỉ đọc DOM; chỉ ghi khi người dùng bấm Khôi phục.
export type DisplayLoss = { kind: 'shrunk' | 'empty' | 'unrendered'; html: string; lost: number; at: number };
const GRACE_MS = 3500, TYPED_MS = 2500, TICK_MS = 1500;
const plain = (h: string) => h.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ').trim().length;
export function useDisplayGuard(o: {
  enabled: boolean; busy: boolean; editable: boolean; host: RefObject<HTMLDivElement | null>; getRoot: () => HTMLElement | null;
  clean: (r: HTMLElement) => string; savedContent: string; onRestore: (html: string) => void; onLoss?: (html: string, kind: DisplayLoss['kind']) => void;
}) {
  const { enabled, busy, host } = o;
  const lastInput = useRef(0), good = useRef({ html: '', len: 0 }), lastLen = useRef(-1), graceUntil = useRef(0);
  const cb = useRef(o); cb.current = o;
  const [loss, setLoss] = useState<DisplayLoss | null>(null);
  // Mọi thao tác của người dùng trong khu vực tài liệu/thanh công cụ được tính là "do người dùng".
  useEffect(() => {
    if (!enabled) return;
    const mark = (e: Event) => { const shell = host.current?.closest('.preview-shell') || host.current; if (shell && e.target instanceof Node && shell.contains(e.target)) lastInput.current = Date.now(); };
    const evs = ['keydown', 'beforeinput', 'input', 'paste', 'cut', 'drop', 'pointerdown', 'compositionstart'];
    evs.forEach((n) => document.addEventListener(n, mark, true));
    return () => evs.forEach((n) => document.removeEventListener(n, mark, true));
  }, [enabled, host]);
  useEffect(() => {
    if (!enabled || busy) return;
    graceUntil.current = Date.now() + GRACE_MS; lastLen.current = -1; good.current = { html: '', len: 0 };
    let unrenderedChecked = false;
    const tick = () => { // getRoot/clean/editable lấy từ cb.current (luôn là bản mới nhất) nên hiệu ứng này KHÔNG bị khởi động lại mỗi lần render
      const root = cb.current.getRoot(); if (!root) return;
      const len = ((root as HTMLElement).innerText ?? root.textContent ?? '').trim().length, now = Date.now(); // văn bản NHÌN THẤY (không tính khối CSS của tài liệu)
      if (now < graceUntil.current) { lastLen.current = len; return; } // giai đoạn nạp/khôi phục bản đã lưu: chưa đánh giá
      if (!unrenderedChecked) { // đã có nội dung đã lưu nhưng khung tài liệu trống: không hiển thị được
        unrenderedChecked = true;
        const saved = cb.current.savedContent;
        if (saved && plain(saved) >= 20 && len < 5) { const l: DisplayLoss = { kind: 'unrendered', html: saved, lost: plain(saved), at: now }; setLoss(l); cb.current.onLoss?.(saved, l.kind); return; }
      }
      if (len === lastLen.current) return;
      const typed = now - lastInput.current < TYPED_MS;
      if (typed || !good.current.html) { if (len >= 5) good.current = { html: cb.current.clean(root), len }; }
      else if (cb.current.editable && good.current.len >= 40 && len < good.current.len * 0.5) {
        const l: DisplayLoss = { kind: len < 5 ? 'empty' : 'shrunk', html: good.current.html, lost: good.current.len - len, at: now };
        setLoss(l); cb.current.onLoss?.(l.html, l.kind);
      }
      lastLen.current = len;
    };
    const iv = setInterval(tick, TICK_MS);
    return () => clearInterval(iv);
  }, [enabled, busy]);
  const restore = useCallback(() => { const l = loss; if (!l) return; cb.current.onRestore(l.html); graceUntil.current = Date.now() + GRACE_MS; lastLen.current = -1; setLoss(null); }, [loss]);
  const dismiss = useCallback(() => { setLoss(null); good.current = { html: '', len: 0 }; lastLen.current = -1; }, []);
  const recentlyTyped = useCallback((ms = TYPED_MS) => Date.now() - lastInput.current < ms, []);
  return { loss, restore, dismiss, recentlyTyped };
}
