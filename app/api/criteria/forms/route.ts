import {NextResponse} from 'next/server';
import {loadForms} from '@/lib/formsIndex';
export const dynamic='force-dynamic';
// Biểu mẫu (BM) theo chương: đã điền / điền một phần / chưa điền, và biểu mẫu nào chứng minh tiêu chí nào.
// Thuộc mục "Chấm điểm tiêu chí" nên cùng được bảo vệ bằng passkey (middleware). Tài liệu trong thư mục passkey riêng không có trong danh sách.
export async function GET(){
 try{
  const {items,chapters}=await loadForms();
  return NextResponse.json({generatedAt:new Date().toISOString(),forms:items,chapters},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:String(e)},{status:500});}
}
