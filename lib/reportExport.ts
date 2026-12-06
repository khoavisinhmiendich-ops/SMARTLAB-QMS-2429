import JSZip from 'jszip';
// Xuất báo cáo/biểu mẫu từ màn hình Chấm điểm: In hoặc lưu PDF (qua hộp thoại in của trình duyệt) và tải Word (.docx thật, tạo bằng JSZip).
// Mô hình dữ liệu đơn giản: tiêu đề, các khối (đề mục, đoạn, bảng có gộp ô, danh sách). Chỉ chạy ở trình duyệt khi người dùng bấm nút.
export type Cell = { t: string; span?: number; vm?: 'restart' | 'cont'; b?: boolean; al?: 'left' | 'center' | 'right'; shade?: boolean };
export type Block =
  | { k: 'h'; t: string }
  | { k: 'p'; t: string; b?: boolean; i?: boolean; al?: 'left' | 'center' | 'right'; small?: boolean }
  | { k: 'table'; widths: number[]; head: number; rows: Cell[][] }
  | { k: 'list'; items: string[] };
export type Report = { title: string; org: string[]; blocks: Block[]; footer?: string; landscape?: boolean };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const pos = (row: Cell[]) => { let c = 0; return row.map((x) => { const s = c; c += x.span || 1; return s; }); };
// rowspan cho ô gộp dọc: 1 + số ô 'cont' liên tiếp cùng cột ở các dòng dưới
function rowspanOf(rows: Cell[][], r: number, ci: number): number {
  const col = pos(rows[r])[ci]; let n = 1;
  for (let i = r + 1; i < rows.length; i++) { const p = pos(rows[i]); const j = p.indexOf(col); if (j >= 0 && rows[i][j].vm === 'cont') n++; else break; }
  return n;
}
const CSS = `@page{size:A4 %ORI%;margin:15mm 14mm 16mm 14mm}*{box-sizing:border-box}body{font-family:"Times New Roman",Times,serif;font-size:13pt;line-height:1.35;color:#000;margin:0}
.org{text-align:center;margin:0 0 4pt;font-weight:700;font-size:12pt;text-transform:uppercase}.org+.org{font-weight:400}
h1{font-size:14pt;text-align:center;margin:12pt 0 10pt}h2{font-size:13.5pt;margin:12pt 0 6pt}p{margin:4pt 0}.s{font-size:11pt}
table{width:100%;border-collapse:collapse;margin:6pt 0 8pt;table-layout:fixed}th,td{border:1px solid #000;padding:3pt 5pt;vertical-align:middle;word-wrap:break-word;overflow-wrap:anywhere}
thead{display:table-header-group}tr{page-break-inside:avoid}th{font-weight:700;text-align:center}.sh{background:#efefef}ul{margin:4pt 0 4pt 18pt;padding:0}li{margin:2pt 0}.f{margin-top:14pt;font-size:10.5pt;color:#333;text-align:right}`;
export function reportHtml(r: Report): string {
  const body = r.blocks.map((b) => {
    if (b.k === 'h') return `<h2>${esc(b.t)}</h2>`;
    if (b.k === 'p') return `<p class="${b.small ? 's' : ''}" style="text-align:${b.al || 'left'};${b.b ? 'font-weight:700;' : ''}${b.i ? 'font-style:italic;' : ''}">${esc(b.t).replace(/\n/g, '<br>')}</p>`;
    if (b.k === 'list') return `<ul>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const total = b.widths.reduce((a, x) => a + x, 0) || 1;
    const cg = '<colgroup>' + b.widths.map((w) => `<col style="width:${(w / total * 100).toFixed(2)}%">`).join('') + '</colgroup>';
    const tr = (row: Cell[], ri: number, th: boolean) => '<tr>' + row.map((c, ci) => {
      if (c.vm === 'cont') return '';
      const tag = th ? 'th' : 'td', rs = c.vm === 'restart' ? rowspanOf(b.rows, ri, ci) : 1;
      return `<${tag}${c.span && c.span > 1 ? ` colspan="${c.span}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''} class="${c.shade ? 'sh' : ''}" style="text-align:${c.al || (th ? 'center' : 'left')};${c.b ? 'font-weight:700;' : ''}">${esc(c.t).replace(/\n/g, '<br>')}</${tag}>`;
    }).join('') + '</tr>';
    return `<table>${cg}<thead>${b.rows.slice(0, b.head).map((row, i) => tr(row, i, true)).join('')}</thead><tbody>${b.rows.slice(b.head).map((row, i) => tr(row, i + b.head, false)).join('')}</tbody></table>`;
  }).join('\n');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>${CSS.replace('%ORI%', r.landscape ? 'landscape' : 'portrait')}</style></head><body>${r.org.map((o) => `<div class="org">${esc(o)}</div>`).join('')}${body}${r.footer ? `<div class="f">${esc(r.footer)}</div>` : ''}</body></html>`;
}
// In / lưu PDF: dựng tài liệu A4 trong khung ẩn rồi mở hộp thoại in (chọn “Lưu dưới dạng PDF” để xuất PDF).
export function printReport(r: Report): void {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  const d = f.contentDocument!; d.open(); d.write(reportHtml(r)); d.close();
  const go = () => { try { f.contentWindow!.focus(); f.contentWindow!.print(); } finally { setTimeout(() => f.remove(), 60000); } };
  if (d.readyState === 'complete') setTimeout(go, 150); else f.onload = () => setTimeout(go, 150);
}
// ---- Word (.docx) ----
const W = (n: number) => String(Math.round(n));
function runs(t: string, b?: boolean, i?: boolean, sz?: number): string {
  return t.split('\n').map((line, k) => `${k ? '<w:r><w:br/></w:r>' : ''}<w:r><w:rPr>${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : ''}</w:rPr><w:t xml:space="preserve">${esc(line)}</w:t></w:r>`).join('');
}
const para = (t: string, o: { b?: boolean; i?: boolean; al?: string; sz?: number; before?: number; after?: number; keep?: boolean } = {}) =>
  `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${o.before ?? 40}" w:after="${o.after ?? 40}"/><w:jc w:val="${o.al === 'center' ? 'center' : o.al === 'right' ? 'right' : 'left'}"/></w:pPr>${runs(t, o.b, o.i, o.sz)}</w:p>`;
function tableXml(b: Extract<Block, { k: 'table' }>, totalW: number): string {
  const sum = b.widths.reduce((a, x) => a + x, 0) || 1, w = b.widths.map((x) => x / sum * totalW);
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
  let x = `<w:tbl><w:tblPr><w:tblW w:w="${W(totalW)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((v) => `<w:gridCol w:w="${W(v)}"/>`).join('')}</w:tblGrid>`;
  b.rows.forEach((row, ri) => {
    const head = ri < b.head, p = pos(row);
    x += `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>` + row.map((c, ci) => {
      const span = c.span || 1, cw = w.slice(p[ci], p[ci] + span).reduce((a, v) => a + v, 0);
      const bold = head || c.b;
      return `<w:tc><w:tcPr><w:tcW w:w="${W(cw)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${c.vm === 'restart' ? '<w:vMerge w:val="restart"/>' : c.vm === 'cont' ? '<w:vMerge/>' : ''}${c.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="EFEFEF"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>${(c.vm === 'cont' ? [''] : c.t.split('\n\n')).map((t) => para(t, { b: bold, al: c.al || (head ? 'center' : 'left'), sz: 24, before: 30, after: 30 })).join('')}</w:tc>`;
    }).join('') + '</w:tr>';
  });
  return x + '</w:tbl>' + para('', { after: 60 });
}
export async function reportDocx(r: Report): Promise<Blob> {
  const pageW = r.landscape ? 16838 : 11906, pageH = r.landscape ? 11906 : 16838, mar = 1000, totalW = pageW - 2 * mar;
  const body = r.org.map((o, i) => para(o, { b: i === 0, al: 'center', sz: 24, before: 0, after: 0 })).join('') + r.blocks.map((b) => {
    if (b.k === 'h') return para(b.t, { b: true, sz: 26, before: 200, after: 80, keep: true });
    if (b.k === 'p') return para(b.t, { b: b.b, i: b.i, al: b.al, sz: b.small ? 22 : 26 });
    if (b.k === 'list') return b.items.map((t) => para('• ' + t, { sz: 24 })).join('');
    return tableXml(b, totalW);
  }).join('') + (r.footer ? para(r.footer, { i: true, al: 'right', sz: 20, before: 240 }) : '');
  const title = r.blocks.find((b) => b.k === 'h');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"${r.landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="900" w:right="${mar}" w:bottom="900" w:left="${mar}" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  void title;
  const z = new JSZip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  z.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  z.file('word/document.xml', xml);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
}
export async function downloadDocx(r: Report, filename: string): Promise<void> {
  const blob = await reportDocx(r); const a = document.createElement('a'); const u = URL.createObjectURL(blob);
  a.href = u; a.download = filename.endsWith('.docx') ? filename : filename + '.docx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
