import {NextResponse} from 'next/server';
import {getDocuments} from '@/lib/documents';
import {isGatedName} from '@/lib/gate';
import {readReplaced} from '@/lib/backup';
import {CRITERIA,ANY_OF_NOTE,evaluate} from '@/lib/criteria';
export const dynamic='force-dynamic';
// Chấm điểm 169 tiêu chí theo thư viện hồ sơ hiện có. Đọc lại thư mục mỗi lần gọi nên thêm/xóa/đổi tên tệp là kết quả tự cập nhật.
// Tài liệu trong thư mục được bảo vệ bằng passkey vẫn được tính vào kết quả nhưng không trả tên/đường dẫn.
export async function GET(){
 const docs=getDocuments(await readReplaced());
 const evDocs=docs.map(d=>({id:d.id,title:d.title,path:d.path,chapter:d.chapter,hidden:isGatedName(d.chapter)}));
 const ev=evaluate(evDocs);
 // Rà soát tiêu chí có chữ "hoặc": so sánh cách chấm cũ (phải đủ tất cả hồ sơ) với cách chấm mới (một trong các hồ sơ).
 const old=evaluate(evDocs,{andOnly:true});
 const anyOfReview=CRITERIA.filter(c=>c.anyOf?.length).map(c=>({id:c.id,title:c.title,pts:c.pts,mark:c.mark,groups:c.anyOf!.map(g=>g.map(i=>c.req[i].label)),note:ANY_OF_NOTE[c.id]||'',oldStatus:old.results[c.id].status,oldEarned:old.results[c.id].earned,newStatus:ev.results[c.id].status,newEarned:ev.results[c.id].earned}));
 return NextResponse.json({generatedAt:new Date().toISOString(),docCount:docs.length,criteria:CRITERIA.map(c=>({id:c.id,ch:c.ch,n:c.n,pts:c.pts,mark:c.mark,title:c.title,site:c.site,req:c.req.map(r=>r.label),any:(c.anyOf||[]).map(g=>g.map(i=>c.req[i].label))})),anyOfReview,...ev},{headers:{'Cache-Control':'no-store'}});
}
