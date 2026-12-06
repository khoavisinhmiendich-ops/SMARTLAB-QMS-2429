'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {buildReview,CHAPTER_FOCUS,SEV_LABEL} from '@/lib/criteriaReview';
import type {Finding} from '@/lib/criteriaReview';
import type {CritResult} from '@/lib/criteria';
// "Cán bộ chấm điểm": điều kiện xếp mức, phát hiện cần chú ý, biểu mẫu đã điền/chưa điền theo chương (kèm hướng dẫn điền),
// tiêu chí có chữ "hoặc" đã chấm lại và kế hoạch ưu tiên. Chỉ đọc dữ liệu; không đổi cách lưu điểm/hồ sơ.
type Crit={id:string;ch:number;pts:number;mark:''|'*'|'***';title:string;site:boolean};
type AnyRev={id:string;title:string;pts:number;mark:string;groups:string[][];note:string;oldStatus:string;oldEarned:number;newStatus:string;newEarned:number};
type Level='filled'|'partial'|'setup'|'blank'|'unknown';
type Form={id:string;title:string;code:string;ch:number;ext:string;category:string;sample:boolean;level:Level;source:'file'|'app';savedAt?:number;hasNote:boolean;cells:number;filled:number;placeholders:number;criteria:{id:string;pts:number;mark:string}[]};
type ChSum={ch:number;name:string;total:number;filled:number;partial:number;setup:number;blank:number;unknown:number;sample:number};
type GuideData={id:string;title:string;code:string;ext:string;chapter:{ch:number;name:string};level:Level;source:string;sample:boolean;savedAt:number|null;fill:{cells:number;filled:number;placeholders:number};criteria:{id:string;pts:number;mark:string;title:string}[];procedure:{id:string;title:string}|null;reference:{id:string;title:string}|null;guide:{kindLabel:string;purpose:string;when:string;who:string;fields:string[];steps:string[];rules:string[];mistakes:string[];assessor:string[];extra:string[]}};
const ROMAN=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const LV:Record<Level,string>={filled:'Đã điền',partial:'Điền một phần',setup:'Mới có thông tin chung',blank:'Chưa điền',unknown:'Chưa phân tích được'};
const ST:Record<string,string>={'du':'Đủ hồ sơ','mot-phan':'Một phần','thieu':'Thiếu hồ sơ','tai-cho':'Kiểm tra tại chỗ'};
const fmt=(n:number)=>(Math.round(n*10)/10).toLocaleString('vi-VN');
const when=(t?:number)=>t?new Date(t).toLocaleDateString('vi-VN'):'';
type Tab='attention'|'forms'|'or'|'plan';
export default function CriteriaReview({criteria,results,pct,chapters,anyOfReview,stamp,onOpenChapter,onForms}:{criteria:Crit[];results:Record<string,CritResult>;pct:number;chapters:{ch:number;name:string}[];anyOfReview:AnyRev[];stamp:string;onOpenChapter:(ch:number)=>void;onForms?:(m:Record<string,Level>)=>void}){
 const [tab,setTab]=useState<Tab>('attention'),[sev,setSev]=useState<'all'|Finding['sev']>('all'),[more,setMore]=useState(false);
 const [forms,setForms]=useState<Form[]|null>(null),[chs,setChs]=useState<ChSum[]>([]),[ferr,setFerr]=useState(''),[openCh,setOpenCh]=useState<number|null>(null),[ff,setFf]=useState<'all'|'done'|'empty'>('all');
 const [guide,setGuide]=useState<GuideData|null>(null),[gErr,setGErr]=useState(''),[gLoad,setGLoad]=useState(false);
 const closeRef=useRef<HTMLButtonElement>(null);
 const loadForms=useCallback(()=>fetch('/api/criteria/forms',{cache:'no-store'}).then(async r=>{const j=await r.json().catch(()=>null);if(!r.ok||!j)throw new Error(j?.error||'Không tải được danh sách biểu mẫu.');setForms(j.forms);setChs(j.chapters);setFerr('');const m:Record<string,Level>={};for(const f of j.forms as Form[])m[f.id]=f.level;onForms?.(m)}).catch(e=>setFerr(e.message||'Lỗi tải biểu mẫu')),[onForms]);
 useEffect(()=>{void loadForms()},[loadForms,stamp]);
 const review=useMemo(()=>buildReview(criteria,results,pct,(forms||[]).map(f=>({id:f.id,title:f.title,code:f.code,ch:f.ch,sample:f.sample,level:f.level,criteria:f.criteria}))),[criteria,results,pct,forms]);
 const openGuide=(id:string)=>{setGuide(null);setGErr('');setGLoad(true);fetch('/api/criteria/guide?id='+encodeURIComponent(id),{cache:'no-store'}).then(async r=>{const j=await r.json().catch(()=>null);if(!r.ok||!j)throw new Error(j?.error||'Không tải được hướng dẫn.');setGuide(j)}).catch(e=>setGErr(e.message||'Lỗi')).finally(()=>setGLoad(false))};
 const closeGuide=()=>{setGuide(null);setGErr('');setGLoad(false)};
 const showGuide=gLoad||!!guide||!!gErr;
 useEffect(()=>{if(!showGuide)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')closeGuide()};document.addEventListener('keydown',k);document.body.classList.add('rv-lock');closeRef.current?.focus();return()=>{document.removeEventListener('keydown',k);document.body.classList.remove('rv-lock')}},[showGuide]);
 const e=review.eligibility,c=review.counts;
 const shown=review.findings.filter(f=>sev==='all'||f.sev===sev);
 const lvCls=(l:Level)=>'rv-lv rv-lv-'+l;
 const formRows=(ch:number)=>(forms||[]).filter(f=>f.ch===ch).filter(f=>ff==='all'||(ff==='done'?(f.level==='filled'||f.level==='partial'):(f.level==='blank'||f.level==='setup'||f.level==='unknown'))).sort((a,b)=>Number(a.sample)-Number(b.sample)||a.code.localeCompare(b.code,'vi',{numeric:true})||a.title.localeCompare(b.title,'vi'));
 const tot=chs.reduce((a,x)=>({t:a.t+x.total,f:a.f+x.filled,p:a.p+x.partial,b:a.b+x.blank+x.setup}),{t:0,f:0,p:0,b:0});
 const levelCls=e.ok&&e.level>=3?'ok':e.starMissing?'bad':'mid';
 return <section className="library-section rv" aria-label="Đánh giá của cán bộ chấm điểm">
  <div className="section-heading"><div><div className="eyebrow">CÁN BỘ CHẤM ĐIỂM 2429</div><h2>Nhận xét và việc cần làm trước khi đánh giá</h2><p>App rà soát như một cán bộ đi đánh giá: điều kiện xếp mức, tiêu chí bắt buộc, biểu mẫu đã điền và chưa điền, hồ sơ cần chú ý.</p></div></div>
  <div className={'rv-verdict rv-'+levelCls}><div className="rv-vlevel"><small>Mức đề nghị</small><strong>{e.ok||e.level?(e.level||'—'):'Chưa xếp'}</strong></div><div className="rv-vtext"><p>{e.text}</p><p className="rv-sub">Điểm theo hồ sơ {fmt(pct)}% → mức {e.byScore||'chưa xếp'} theo tỷ lệ điểm. Quy ước trong app: (*) phải đạt đủ mọi mức; (***) phải đạt đủ để lên mức 3 trở lên. Mức chính thức do đoàn đánh giá kết luận.</p></div></div>
  <div className="rv-tabs" role="tablist">{([['attention','Cần chú ý',c.critical+c.major],['forms','Biểu mẫu theo chương',tot.b],['or','Chấm lại “hoặc”',anyOfReview.length],['plan','Ưu tiên bổ sung',review.plan.length]] as [Tab,string,number][]).map(([k,l,n])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={'rv-tab'+(tab===k?' on':'')} onClick={()=>setTab(k)}>{l}<b>{n}</b></button>)}</div>

  {tab==='attention'&&<div className="rv-pane"><div className="rv-chips">{(['all','critical','major','minor','info'] as const).map(k=><button key={k} type="button" className={'rv-chip rv-s-'+k+(sev===k?' on':'')} onClick={()=>{setSev(k);setMore(false)}}>{k==='all'?'Tất cả':SEV_LABEL[k]} <b>{k==='all'?review.findings.length:c[k]}</b></button>)}</div>
   {!shown.length&&<p className="rv-empty">Không có phát hiện ở mức này.</p>}
   <div className="rv-list">{shown.slice(0,more?400:12).map(f=><article key={f.crit+f.sev+f.detail.slice(0,12)} className={'rv-find rv-s-'+f.sev}><div className="rv-find-head"><span className="rv-sev">{SEV_LABEL[f.sev]}</span><span className="crit-id">{f.crit}</span><button type="button" className="rv-link" onClick={()=>onOpenChapter(f.ch)}>Chương {ROMAN[f.ch]}</button></div><div className="rv-find-title">{f.title}</div><p>{f.detail}</p><p className="rv-act"><b>Cần làm:</b> {f.action}</p></article>)}</div>
   {shown.length>12&&<button type="button" className="btn" onClick={()=>setMore(!more)}>{more?'Thu gọn':`Xem tất cả ${shown.length} phát hiện`}</button>}</div>}

  {tab==='forms'&&<div className="rv-pane">
   {ferr&&<p className="rv-empty">{ferr} <button type="button" className="btn" onClick={()=>void loadForms()}>Thử lại</button></p>}
   {!forms&&!ferr&&<p className="rv-empty">Đang phân tích biểu mẫu…</p>}
   {forms&&<><p className="rv-intro">Trong {tot.t} biểu mẫu của PXN: <b className="rv-g">{tot.f} đã điền</b>, <b className="rv-a">{tot.p} điền một phần</b>, <b className="rv-r">{tot.b} chưa điền / mới có thông tin chung</b>. Mức độ điền do app <b>ước lượng tự động</b> từ nội dung tệp (và dữ liệu bạn đã nhập trong app); bản mẫu tham khảo không được tính. Hồ sơ giấy ngoài app vẫn phải chuẩn bị khi đánh giá.</p>
   <div className="rv-chips">{([['all','Tất cả'],['done','Đã có dữ liệu'],['empty','Chưa điền']] as const).map(([k,l])=><button key={k} type="button" className={'rv-chip'+(ff===k?' on':'')} onClick={()=>setFf(k)}>{l}</button>)}</div>
   <div className="rv-chaps">{chs.map(x=>{const open=openCh===x.ch,rows=open?formRows(x.ch):[];const done=x.filled+x.partial,w=(n:number)=>(x.total?n/x.total*100:0)+'%';
    return <div key={x.ch} className={'rv-chap'+(open?' open':'')}><button type="button" className="rv-chap-head" aria-expanded={open} onClick={()=>setOpenCh(open?null:x.ch)}><span className="rv-chap-name"><b>Chương {ROMAN[x.ch]}</b> {x.name}</span><span className="rv-chap-count">{x.total?<><b>{done}</b>/{x.total} đã có dữ liệu</>:x.sample?`Chỉ có ${x.sample} bản mẫu tham khảo — chưa có hồ sơ thực hiện`:'Chưa có biểu mẫu'}</span><span className="rv-bar" aria-hidden="true"><i className="g" style={{width:w(x.filled)}}/><i className="a" style={{width:w(x.partial)}}/><i className="s" style={{width:w(x.setup)}}/><i className="r" style={{width:w(x.blank+x.unknown)}}/></span></button>
     {open&&<div className="rv-chap-body"><div className="rv-focus"><b>Cán bộ đánh giá thường soát ở chương này:</b><ul>{(CHAPTER_FOCUS[x.ch]||[]).map(t=><li key={t}>{t}</li>)}</ul></div>
      {!rows.length&&<p className="rv-empty">Không có biểu mẫu nào ở bộ lọc này.</p>}
      {rows.map(f=><div key={f.id} className="rv-form"><div className="rv-form-main"><div className="rv-form-title">{f.title}</div><div className="rv-form-meta"><span className="rv-code">BM {f.code}</span><span className="rv-ext">{f.ext}</span>{f.sample?<span className="rv-lv rv-lv-sample">Mẫu tham khảo</span>:<span className={lvCls(f.level)}>{LV[f.level]}</span>}{!f.sample&&f.source==='app'&&<span className="rv-src">đã nhập trong app{f.savedAt?' · '+when(f.savedAt):''}</span>}{!f.sample&&f.level==='unknown'&&f.ext==='PDF'&&<span className="rv-src">PDF: không phân tích</span>}</div>{f.criteria.length>0&&<div className="rv-form-crit">Chứng minh tiêu chí: {f.criteria.map(k=><span key={k.id} className="rv-cc">{k.id}{k.mark&&<em>({k.mark})</em>}</span>)}</div>}</div><div className="rv-form-act"><button type="button" className="btn btn-primary" onClick={()=>openGuide(f.id)}>Hướng dẫn điền</button><a className="btn" href={'/documents/'+encodeURIComponent(f.id)}>Mở biểu mẫu</a></div></div>)}</div>}</div>})}</div></>}</div>}

  {tab==='or'&&<div className="rv-pane"><p className="rv-intro">Các tiêu chí có chữ <b>“hoặc”</b> và có từ 2 hồ sơ trở lên đã được <b>chấm lại</b> theo hướng <b>chỉ cần một trong các hồ sơ</b> là đạt. Các tiêu chí nhiều hồ sơ nhưng không có chữ “hoặc” vẫn yêu cầu đủ tất cả. Hãy đối chiếu thêm với bản gốc Bộ tiêu chí khi cần.</p>
   <div className="rv-list">{anyOfReview.map(a=>{const ch=Number(a.id.split('.')[0]),changed=a.oldEarned!==a.newEarned;return <article key={a.id} className={'rv-find'+(changed?' rv-changed':'')}><div className="rv-find-head"><span className="crit-id">{a.id}</span>{a.mark&&<span className="rv-sev">({a.mark}) bắt buộc</span>}<button type="button" className="rv-link" onClick={()=>onOpenChapter(ch)}>Chương {ROMAN[ch]}</button></div><div className="rv-find-title">{a.title}</div>{a.groups.map((g,i)=><p key={i}>Chỉ cần <b>một trong {g.length}</b> hồ sơ: {g.join('  —  hoặc  —  ')}</p>)}<p className="rv-score">Trước: <b>{fmt(a.oldEarned)}/{a.pts} đ</b> ({ST[a.oldStatus]}) → Nay: <b>{fmt(a.newEarned)}/{a.pts} đ</b> ({ST[a.newStatus]}){changed?<span className="rv-up"> · điểm đã được chấm lại</span>:<span className="rv-same"> · điểm không đổi</span>}</p><p className="rv-act"><b>Lưu ý khi đánh giá thực tế:</b> {a.note}</p></article>})}</div></div>}

  {tab==='plan'&&<div className="rv-pane"><p className="rv-intro">Thứ tự nên làm: tiêu chí bắt buộc (*) trước, rồi (***), sau đó theo số điểm có thể lấy lại. Bổ sung hết các mục dưới đây có thể thêm tối đa <b>{fmt(review.gain)} điểm</b>.</p>
   {!review.plan.length&&<p className="rv-empty">Không còn hồ sơ nào cần bổ sung.</p>}
   <div className="rv-list">{review.plan.slice(0,more?400:15).map((p,i)=><article key={p.crit} className="rv-find"><div className="rv-find-head"><span className="rv-num">{i+1}</span><span className="crit-id">{p.crit}</span>{p.mark&&<span className="rv-sev">({p.mark})</span>}<span className="rv-gain">+{fmt(p.gain)} đ</span><button type="button" className="rv-link" onClick={()=>onOpenChapter(p.ch)}>Chương {ROMAN[p.ch]}</button></div><div className="rv-find-title">{p.title}</div><ul className="rv-todo">{p.todo.map(t=><li key={t}>{t}</li>)}</ul></article>)}</div>
   {review.plan.length>15&&<button type="button" className="btn" onClick={()=>setMore(!more)}>{more?'Thu gọn':`Xem tất cả ${review.plan.length} mục`}</button>}</div>}

  {showGuide&&<div className="rv-modal" role="dialog" aria-modal="true" aria-label="Hướng dẫn điền biểu mẫu" onClick={ev=>{if(ev.target===ev.currentTarget)closeGuide()}}><div className="rv-sheet"><div className="rv-sheet-head"><div><small>HƯỚNG DẪN ĐIỀN BIỂU MẪU</small><h3>{guide?guide.title:'Đang tải…'}</h3></div><button ref={closeRef} type="button" className="btn" onClick={closeGuide}>Đóng</button></div>
   <div className="rv-sheet-body">{gLoad&&<p className="rv-empty">Đang phân tích biểu mẫu…</p>}{gErr&&<p className="rv-empty">{gErr}</p>}
   {guide&&<>
    <div className="rv-gmeta"><span className="rv-code">BM {guide.code}</span><span className="rv-ext">{guide.ext}</span><span className="rv-cc">Chương {ROMAN[guide.chapter.ch]}</span>{guide.sample?<span className="rv-lv rv-lv-sample">Mẫu tham khảo</span>:<span className={lvCls(guide.level)}>{LV[guide.level]}</span>}<span className="rv-src">{guide.guide.kindLabel}</span></div>
    {!guide.sample&&guide.fill.cells>0&&<p className="rv-sub">Hiện trạng: {guide.fill.filled}/{guide.fill.cells} ô dữ liệu đã có nội dung{guide.fill.placeholders?`, còn ${guide.fill.placeholders} chỗ để trống (……)`:''}{guide.source==='app'?' (theo nội dung bạn đã nhập trong app)':' (theo tệp trong thư viện)'}.</p>}
    {guide.criteria.length>0&&<div className="rv-gsec"><h4>Dùng để chứng minh tiêu chí</h4><ul>{guide.criteria.map(k=><li key={k.id}><b>{k.id}</b>{k.mark&&<em> ({k.mark})</em>} · {k.pts} đ — {k.title}</li>)}</ul></div>}
    <div className="rv-gsec"><h4>Mục đích</h4><p>{guide.guide.purpose}</p></div>
    <div className="rv-gsec"><h4>Điền khi nào — ai điền</h4><p><b>Khi nào:</b> {guide.guide.when}</p><p><b>Ai điền:</b> {guide.guide.who}</p></div>
    {guide.guide.fields.length>0&&<div className="rv-gsec"><h4>Biểu mẫu này cần điền những gì</h4><ul>{guide.guide.fields.map(t=><li key={t}>{t}</li>)}</ul></div>}
    {guide.guide.extra.length>0&&<div className="rv-gsec rv-gnote"><h4>Lưu ý riêng cho biểu mẫu này</h4><ul>{guide.guide.extra.map(t=><li key={t}>{t}</li>)}</ul></div>}
    <div className="rv-gsec"><h4>Các bước điền</h4><ol>{guide.guide.steps.map(t=><li key={t}>{t}</li>)}</ol></div>
    <div className="rv-gsec"><h4>Quy tắc ghi chép</h4><ul>{guide.guide.rules.map(t=><li key={t}>{t}</li>)}</ul></div>
    <div className="rv-gsec"><h4>Lỗi hay gặp (cán bộ đánh giá dễ phát hiện)</h4><ul>{guide.guide.mistakes.map(t=><li key={t}>{t}</li>)}</ul></div>
    <div className="rv-gsec"><h4>Cán bộ đánh giá sẽ kiểm tra</h4><ul>{guide.guide.assessor.map(t=><li key={t}>{t}</li>)}</ul></div>
    <p className="rv-sub">Hướng dẫn mang tính tham khảo (ISO 15189 / QĐ 2429). Khi khác với quy trình (QTQL/SOP) đã ban hành của PXN thì theo quy trình của PXN.</p>
    <div className="rv-gact"><a className="btn btn-primary" href={'/documents/'+encodeURIComponent(guide.id)}>Mở biểu mẫu để điền</a>{guide.procedure&&<a className="btn" href={'/documents/'+encodeURIComponent(guide.procedure.id)}>Quy trình liên quan</a>}{guide.reference&&<a className="btn" href={'/documents/'+encodeURIComponent(guide.reference.id)}>Xem bản mẫu đã điền</a>}</div>
   </>}</div></div></div>}
 </section>;
}
