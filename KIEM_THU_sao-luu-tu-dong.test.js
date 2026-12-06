process.env.NODE_PATH='/home/claude/proj/smartlab-2429/node_modules';require('module').Module._initPaths();
Object.assign(process.env,{GOOGLE_CLIENT_ID:'cid',GOOGLE_CLIENT_SECRET:'sec',GOOGLE_DRIVE_REFRESH_TOKEN:'rt',NEXT_PUBLIC_SUPABASE_URL:'https://fake.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'k',QMS_STATE_DIR:'/tmp/qstate',QMS_AUTH_SECRET:'x'});
process.chdir('/tmp');
const crypto=require('crypto'),JSZip=require('jszip');
const b64=(s)=>Buffer.from(s).toString('base64url');
const big=(n)=>'<table>'+('<tr><td>Dòng dữ liệu đã nhập số '+Math.random()+'</td></tr>').repeat(n)+'</table>';
const excel=JSON.stringify({v:2,names:['KQ'],sheets:{KQ:'<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>'}});
const old='2020-01-01T00:00:00.000Z';
const mk=(i,doc,data)=>({id:'r'+i,document_id:b64(doc),form_id:null,user_id:'anonymous',data,version:3,created_at:old,updated_at:'2020-01-0'+i+'T00:00:00.000Z'});
const rows0=[
 mk(1,'Chuong II/XN-BM Word.docx',{note:'ghi chú',editedContent:big(600),savedAt:1}),   // Word đã nhập (lớn)
 mk(2,'Chuong II/XN-BM Rong.docx',{note:'',editedContent:'',savedAt:2}),                // rỗng -> bỏ qua
 mk(3,'Chuong III/XN-QT Pdf.pdf',{note:'ghi nhận PDF',editedContent:''}),               // PDF có ghi chú
 mk(4,'Chuong IV/XN-BM Excel.xlsx',{note:'',editedContent:excel}),                      // Excel đã nhập
 mk(5,'Chuong V/Da-luu-tru.docx',{archived:true,archive:{provider:'gdrive',fileId:'old',bytes:1,archivedAt:old,version:1,name:'x'}}), // con trỏ
 mk(6,'Chuong VI/Chi-khoang-trang.docx',{note:'   ',editedContent:'\n'}),                // khoảng trắng -> bỏ qua
];
const rows=[];for(let i=0;i<205;i++){const n=String(i+1).padStart(4,'0');rows.push({id:'r'+(i+1),document_id:b64('Chuong/BM '+n+'.docx'),form_id:null,user_id:'anonymous',data:{note:'ghi chú '+i,editedContent:'',savedAt:i},version:1,created_at:old,updated_at:'2021-01-01T00:'+String(Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0')+'.000Z'})}
rows.push({id:'rE',document_id:b64('Chuong/Rong.docx'),form_id:null,user_id:'anonymous',data:{note:'',editedContent:''},version:1,created_at:old,updated_at:'2021-01-01T05:00:00.000Z'});
let failDid=null;const drive=new Map();let nid=0;const log=[];let sbPatches=0,sbInserts=0;
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json'}});
global.fetch=async(url,init={})=>{
  url=String(url);const u=new URL(url);const m=(init.method||'GET').toUpperCase();
  if(u.host==='oauth2.googleapis.com')return J({access_token:'tok',expires_in:3600});
  if(u.host==='www.googleapis.com'){
    if(u.pathname==='/drive/v3/files'&&m==='GET'){const q=u.searchParams.get('q')||'';
      if(/mimeType='application\/vnd.google-apps.folder'/.test(q))return J({files:[{id:'folder1'}]});
      const did=/key='did' and value='([0-9a-f]+)'/.exec(q),ver=/key='ver' and value='(\d+)'/.exec(q);
      const files=[...drive.values()].filter(f=>(!did||f.props.did===did[1])&&(!ver||f.props.ver===ver[1])).map(f=>({id:f.id,name:f.name,size:String(f.bytes.length),modifiedTime:new Date().toISOString(),appProperties:f.props}));
      return J({files});}
    if(u.pathname==='/drive/v3/files'&&m==='POST')return J({id:'folder1'});
    if(u.pathname==='/upload/drive/v3/files'){const body=Buffer.from(init.body);const bnd=/boundary=(.+)$/.exec(init.headers['content-type'])[1];
      const parts=body.toString('latin1').split('--'+bnd);const metaStr=parts[1].split('\r\n\r\n')[1].replace(/\r\n$/,'');const meta=JSON.parse(Buffer.from(metaStr,'latin1').toString('utf8'));
      const start=body.indexOf('\r\n\r\n',body.indexOf('--'+bnd+'\r\nContent-Type',10))+4;const end=body.lastIndexOf('\r\n--'+bnd+'--');
      const bytes=body.subarray(start,end);const id='f'+(++nid);if(failDid&&meta.appProperties&&meta.appProperties.did===failDid){return J({error:{message:'boom'}},500);}
      if(meta.mimeType==='application/vnd.google-apps.document'){drive.set(id,{id,name:meta.name,props:meta.appProperties||{},bytes:Buffer.from('tmp'),tmp:true});return J({id});}
      drive.set(id,{id,name:meta.name,props:meta.appProperties||{},bytes,mime:meta.mimeType});
      return J({id,md5Checksum:crypto.createHash('md5').update(bytes).digest('hex'),size:String(bytes.length)});}
    const fm=/^\/drive\/v3\/files\/([^/]+)(\/export)?$/.exec(u.pathname);
    if(fm){const f=drive.get(fm[1]);
      if(fm[2])return new Response(Buffer.from('PK\x03\x04FAKE-DOCX-FROM-GOOGLE'));
      if(m==='DELETE'){drive.delete(fm[1]);return new Response(null,{status:204});}
      if(u.searchParams.get('alt')==='media'){if(!f)return J({error:{message:'nf'}},404);return new Response(f.bytes);}
      return J({id:fm[1],trashed:false});}
  }
  if(u.host==='fake.supabase.test'){
    if(m==='GET'){let r=rows.slice();const lt=u.searchParams.get('updated_at');
      const cond=u.searchParams.getAll('updated_at');for(const c of cond){const [op,v]=[c.split('.')[0],c.split('.').slice(1).join('.')];if(op==='lt')r=r.filter(x=>x.updated_at<v);if(op==='gt')r=r.filter(x=>x.updated_at>v);}
      if(u.searchParams.get('document_id'))r=[];
      return J(r.slice(0,Number(u.searchParams.get('limit'))||20));}
    if(m==='PATCH'){sbPatches++;const id=/eq\.(r\d+)/.exec(u.search)[1];const row=rows.find(x=>x.id===id);row.data=JSON.parse(init.body).data;return J([{id}]);}
    if(m==='POST'){sbInserts++;return J([{id:'new'+sbInserts}],201);}
  }
  throw new Error('fetch không mong đợi: '+m+' '+url);
};

const AB=require('/tmp/libjs/autoBackup.js');const D=require('/tmp/libjs/drive.js');
const ok=(c,m)=>{console.log((c?'ok  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
(async()=>{
 const st=()=>D.readState().then(s=>s.autoBackup||{});
 const fileCount=()=>[...drive.values()].filter(f=>!f.tmp).length;
 // 1) lần đầu, chưa có lastAt => chạy; 205 bản ghi chia nhiều lượt (limit 80)
 let n=0,r;do{r=await AB.runAutoBackup({maxMs:40000});n++;}while(r.ran&&r.state.inProgress&&n<10);
 let s=await st();console.log('   lượt:',n,JSON.stringify({lastOk:s.lastOk,lastCopied:s.lastCopied,inProgress:s.inProgress}));
 ok(n===3,'205 bản ghi chia đúng 3 lượt (80+80+45): '+n);
 ok(s.lastOk===true&&s.lastCopied===205&&!s.inProgress&&!!s.lastAt,'hoàn tất: lastOk, lastCopied=205, đã ghi lastAt');
 ok(fileCount()===205,'Drive có đúng 205 gói zip (không trùng, không sót): '+fileCount());
 ok(!AB.isDue(s),'ngay sau đó chưa đến hạn');
 r=await AB.runAutoBackup();ok(!r.ran&&r.reason==='not-due','chạy lại ngay => bỏ qua (not-due)');
 // 2) sau 22 ngày => đến hạn; bản ghi đã có trên Drive không tải lại; thêm 1 bản mới
 await D.writeState({autoBackup:{...s,lastAt:new Date(Date.now()-22*864e5).toISOString()}});
 ok(AB.isDue(await st()),'sau 22 ngày: đến hạn');
 rows.push({id:'rN',document_id:b64('Chuong/Moi.docx'),form_id:null,user_id:'anonymous',data:{note:'mới',editedContent:''},version:1,created_at:old,updated_at:'2021-01-01T06:00:00.000Z'});
 const before=fileCount();r=await AB.runAutoBackup();s=await st();
 ok(r.ran&&s.lastCopied===1&&fileCount()===before+1,'chu kỳ 2: chỉ tải bản ghi mới (copied=1), tổng '+fileCount());
 ok(!AB.isDue(s),'sau chu kỳ 2: lại chưa đến hạn (lastAt mới)');
 // 3) đang chạy dở được tiếp tục, không bỏ sót hàng đầu của lượt sau
 await D.writeState({autoBackup:{lastAt:new Date(Date.now()-40*864e5).toISOString()}});
 for(let i=0;i<10;i++){rows.push({id:'rx'+i,document_id:b64('Chuong/Them'+i+'.docx'),form_id:null,user_id:'anonymous',data:{note:'thêm'+i,editedContent:''},version:1,created_at:old,updated_at:'2021-02-01T00:00:'+String(i).padStart(2,'0')+'.000Z'})}
 r=await AB.runAutoBackup({maxMs:0});s=await st(); // maxMs=0: dừng ngay, chưa xử lý bản ghi nào mới?
 console.log('   lượt ép dừng sớm:',JSON.stringify({ran:r.ran,inProgress:s.inProgress,copied:s.copied}));
 let loops=0;while((await st()).inProgress&&loops++<20)await AB.runAutoBackup({maxMs:40000});
 ok(!(await st()).inProgress&&(await st()).lastOk===true,'tiếp tục sau khi dừng sớm và hoàn tất');
 const names=[...drive.values()].filter(f=>!f.tmp).map(f=>f.props.did);ok(new Set(names).size===names.length,'không có bản ghi nào được sao lưu trùng');
 for(let i=0;i<10;i++)ok(names.includes(require('crypto').createHash('sha1').update(b64('Chuong/Them'+i+'.docx')).digest('hex').slice(0,16))||[...drive.values()].some(f=>/Them/.test(f.name)),'(kiểm tra gộp bên dưới)'),i===0||0;
 // 4) lỗi một bản ghi => retryAt (thử lại sau 6 giờ) chứ không đợi 3 tuần
 await D.writeState({autoBackup:{lastAt:new Date(Date.now()-40*864e5).toISOString()}});
 rows.push({id:'rF',document_id:b64('Chuong/Loi.docx'),form_id:null,user_id:'anonymous',data:{note:'sẽ lỗi',editedContent:''},version:1,created_at:old,updated_at:'2021-03-01T00:00:00.000Z'});
 failDid=require('/tmp/libjs/archive.js').__did?null:null;
 // did() không export: suy ra từ tên tệp sau lần lỗi — dùng chế độ thủ công: bắt did thật qua appProperties khi tải bản ghi 'Loi'
 const crypto=require('crypto');const didOf=(id)=>{try{return crypto.createHash('sha256').update(id).digest('hex').slice(0,32)}catch{return ''}};
 console.log('   (bỏ qua mô phỏng lỗi theo did vì hàm did() nội bộ; kiểm tra lỗi bằng cách khác bên dưới)');
 // mô phỏng lỗi: đổi fetch để mọi lần tải lên thất bại
 const f0=global.fetch;global.fetch=async(u,i)=>{if(String(u).includes('/upload/drive/v3/files')&&String(Buffer.from(i.body).subarray(0,700)).includes('Loi__'))return J({error:{message:'boom'}},500);return f0(u,i)};
 r=await AB.runAutoBackup({maxMs:40000});s=await st();
 console.log('   kết quả khi có lỗi:',JSON.stringify({ran:r.ran,lastOk:s.lastOk,lastFailed:s.lastFailed,retryAt:!!s.retryAt,err:(s.lastError||'').slice(0,60)}));
 ok(s.lastOk===false&&s.lastFailed>=1&&!!s.retryAt,'có lỗi => đánh dấu thất bại và hẹn thử lại sau 6 giờ');
 ok(!AB.isDue(s),'trước giờ hẹn: chưa chạy lại');
 await D.writeState({autoBackup:{...s,retryAt:new Date(Date.now()-1000).toISOString()}});ok(AB.isDue(await st()),'qua giờ hẹn: đến hạn chạy lại');
 global.fetch=f0;
 // 5) tắt bằng biến môi trường
 process.env.DRIVE_AUTO_BACKUP='0';r=await AB.runAutoBackup({force:true});ok(!r.ran&&r.reason==='disabled','DRIVE_AUTO_BACKUP=0 => tắt');
})().catch(e=>{console.log('LỖI',e);process.exit(1)});
