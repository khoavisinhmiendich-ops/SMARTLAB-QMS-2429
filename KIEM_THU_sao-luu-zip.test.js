process.env.NODE_PATH='/home/claude/proj/smartlab-2429/node_modules';require('module').Module._initPaths();
Object.assign(process.env,{GOOGLE_CLIENT_ID:'cid',GOOGLE_CLIENT_SECRET:'sec',GOOGLE_DRIVE_REFRESH_TOKEN:'rt',NEXT_PUBLIC_SUPABASE_URL:'https://fake.supabase.test',SUPABASE_SERVICE_ROLE_KEY:'k',QMS_STATE_DIR:'/tmp/qstate',QMS_AUTH_SECRET:'x'});
process.chdir('/tmp');
const crypto=require('crypto'),JSZip=require('jszip');
const b64=(s)=>Buffer.from(s).toString('base64url');
const big=(n)=>'<table>'+('<tr><td>Dòng dữ liệu đã nhập số '+Math.random()+'</td></tr>').repeat(n)+'</table>';
const excel=JSON.stringify({v:2,names:['KQ'],sheets:{KQ:'<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>'}});
const old='2020-01-01T00:00:00.000Z';
const mk=(i,doc,data)=>({id:'r'+i,document_id:b64(doc),form_id:null,user_id:'anonymous',data,version:3,created_at:old,updated_at:'2020-01-0'+i+'T00:00:00.000Z'});
const rows=[
 mk(1,'Chuong II/XN-BM Word.docx',{note:'ghi chú',editedContent:big(600),savedAt:1}),   // Word đã nhập (lớn)
 mk(2,'Chuong II/XN-BM Rong.docx',{note:'',editedContent:'',savedAt:2}),                // rỗng -> bỏ qua
 mk(3,'Chuong III/XN-QT Pdf.pdf',{note:'ghi nhận PDF',editedContent:''}),               // PDF có ghi chú
 mk(4,'Chuong IV/XN-BM Excel.xlsx',{note:'',editedContent:excel}),                      // Excel đã nhập
 mk(5,'Chuong V/Da-luu-tru.docx',{archived:true,archive:{provider:'gdrive',fileId:'old',bytes:1,archivedAt:old,version:1,name:'x'}}), // con trỏ
 mk(6,'Chuong VI/Chi-khoang-trang.docx',{note:'   ',editedContent:'\n'}),                // khoảng trắng -> bỏ qua
];
const drive=new Map();let nid=0;const log=[];let sbPatches=0,sbInserts=0;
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
      const bytes=body.subarray(start,end);const id='f'+(++nid);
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
const A=require('/tmp/libjs/archive.js');
(async()=>{
 const ok=(c,msg)=>{console.log((c?'ok  ':'FAIL')+' '+msg);if(!c)process.exitCode=1};
 // 1) chế độ copy
 let r=await A.runArchive({mode:'copy',limit:50});
 console.log('run copy:',JSON.stringify({scanned:r.scanned,copied:r.copied,skipped:r.skipped,failed:r.failed,errors:r.errors,bytes:r.bytes}));
 const files=[...drive.values()].filter(f=>!f.tmp);
 ok(r.copied===3,'copy: 3 bản ghi đã nhập được sao lưu (Word, PDF-ghi chú, Excel); thực tế '+r.copied);
 ok(r.skipped===2+0||r.skipped>=2,'copy: bản ghi rỗng/khoảng trắng/con trỏ bị bỏ qua (skipped='+r.skipped+')');
 ok(files.every(f=>f.name.endsWith('.zip')&&f.mime==='application/zip'),'mọi tệp tải lên đều là .zip: '+files.map(f=>f.name).join(' | '));
 ok(files.every(f=>f.props.fmt==='zip'),'appProperties fmt=zip');
 const listing=async(f)=>Object.keys((await JSZip.loadAsync(f.bytes)).files);
 for(const f of files)console.log('   ',f.name,'=>',await listing(f),f.bytes.length+'B');
 ok(!(await Promise.all(files.map(listing))).flat().some(n=>/\.pdf$/i.test(n)),'không có tệp PDF trong gói');
 const w=files.find(f=>/Word/.test(f.name)),x=files.find(f=>/Excel/.test(f.name)),p=files.find(f=>/Pdf/.test(f.name));
 ok((await listing(w)).some(n=>/\.docx$/.test(n))&&(await listing(w)).includes('record.json'),'gói Word: record.json + .docx đã nhập');
 ok((await listing(x)).some(n=>/\.xlsx$/.test(n)),'gói Excel: có .xlsx đã nhập');
 ok(JSON.stringify(await listing(p))===JSON.stringify(['record.json']),'gói PDF: chỉ record.json (ghi chú), không có PDF/bản gốc');
 const rec=JSON.parse(await (await JSZip.loadAsync(w.bytes)).file('record.json').async('string'));
 ok(rec.schema==='smartlab-qms-archive-v1'&&rec.data.note==='ghi chú','record.json giữ đúng dữ liệu đã nhập');
 // 2) chạy lại: không tải trùng
 const before=drive.size;r=await A.runArchive({mode:'copy',limit:50});
 ok(r.copied===0&&drive.size===before,'chạy lại copy: không tải trùng (copied=0)');
 // 3) chế độ due (lưu trữ + giải phóng Supabase) -> con trỏ -> khôi phục
 r=await A.runArchive({mode:'due',limit:50,afterDays:30});
 console.log('run due:',JSON.stringify({archived:r.archived,skipped:r.skipped,failed:r.failed,errors:r.errors}));
 ok(r.archived===1&&sbPatches===1,'due: chỉ bản ghi Word lớn được chuyển (các bản nhỏ giữ nguyên) archived='+r.archived);
 const stub=rows[0].data;ok(A.isStub(stub),'Supabase chỉ còn con trỏ');
 const back=await A.rehydrate(stub);ok(back.note==='ghi chú'&&back.editedContent.length>8000,'rehydrate: lấy lại đúng nội dung từ gói zip');
 // 4) md5 hỏng -> từ chối
 const f=drive.get(stub.archive.fileId);f.bytes=Buffer.concat([f.bytes,Buffer.from('x')]);
 let err='';try{await A.rehydrate(stub)}catch(e){err=e.code}ok(err==='corrupt','zip bị sửa -> báo corrupt (MD5)');
 // 5) nạp ngược từ Drive vào Supabase
 const zid=[...drive.values()].find(f=>/Excel/.test(f.name)).id;const imp=await A.importFromDrive({fileIds:[zid]});
 ok(imp.imported===1&&imp.failed===0,'importFromDrive đọc được gói zip: '+JSON.stringify(imp));
})().catch(e=>{console.log('LỖI',e);process.exit(1)});
