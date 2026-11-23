'use client';
import {useEffect} from 'react';
// Điện thoại: theo dõi bàn phím ảo. Khi bàn phím mở: gắn lớp "kb-open" (CSS ẩn các thanh cố định để không che ô nhập),
// cập nhật --vvh (chiều cao vùng nhìn thấy thật) và cuộn ô đang nhập vào vùng nhìn thấy. Không đọc/ghi dữ liệu nào.
export default function ViewportFix(){
 useEffect(()=>{
  const root=document.documentElement,vv=window.visualViewport;
  const isField=(t:EventTarget|null)=>t instanceof HTMLElement&&(t.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),textarea,select')||t.isContentEditable);
  const update=()=>{
   const h=vv?vv.height:window.innerHeight;root.style.setProperty('--vvh',Math.round(h)+'px');
   const kb=!!vv&&window.innerHeight-vv.height>120&&isField(document.activeElement);
   root.classList.toggle('kb-open',kb);
  };
  const onFocus=(e:FocusEvent)=>{if(!isField(e.target))return;const el=e.target as HTMLElement;
   window.setTimeout(()=>{update();if(root.classList.contains('kb-open')&&!el.closest('.preview-content'))el.scrollIntoView({block:'center',behavior:'smooth'})},320)};
  const onBlur=()=>window.setTimeout(update,120);
  update();vv?.addEventListener('resize',update);window.addEventListener('resize',update);
  document.addEventListener('focusin',onFocus);document.addEventListener('focusout',onBlur);
  return()=>{vv?.removeEventListener('resize',update);window.removeEventListener('resize',update);document.removeEventListener('focusin',onFocus);document.removeEventListener('focusout',onBlur);root.classList.remove('kb-open')};
 },[]);
 return null;
}
