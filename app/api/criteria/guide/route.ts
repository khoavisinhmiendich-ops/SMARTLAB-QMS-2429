import {NextRequest,NextResponse} from 'next/server';
import {getDocuments} from '@/lib/documents';
import {readReplaced} from '@/lib/backup';
import {isGatedName,isGatedRelPath} from '@/lib/gate';
import {canonicalId,relFromId} from '@/lib/docId';
import {CHAPTERS} from '@/lib/criteria';
import {criteriaByCode,factsFor,isSampleDoc} from '@/lib/formsIndex';
import {enteredRecords} from '@/lib/recordsIndex';
import {buildGuide} from '@/lib/formGuide';
export const dynamic='force-dynamic';
const codeOf=(t:string)=>/\bBM\s+(5(?:\.\d+)+)/i.exec(t)?.[1]||'';
// Hướng dẫn điền một biểu mẫu: cấu trúc thật của biểu mẫu + hướng dẫn theo loại + tiêu chí liên quan + quy trình liên quan.
export async function GET(req:NextRequest){
 const id=canonicalId(req.nextUrl.searchParams.get('id')||'');
 const docs=getDocuments(await readReplaced());
 const d=docs.find(x=>x.id===id);
 if(!d||isGatedName(d.chapter)||isGatedRelPath(relFromId(d.id)))return NextResponse.json({error:'Không tìm thấy biểu mẫu.'},{status:404});
 const code=codeOf(d.title);
 const rec=(await enteredRecords()).get(d.id);
 const {facts,level,source}=await factsFor(d,rec);
 const sample=isSampleDoc(d);
 const g=buildGuide(d.title,facts,sample?'sample':level);
 const proc=code?docs.find(x=>!isGatedName(x.chapter)&&new RegExp('QTQL\\s+'+code.split('.').slice(0,3).join('\\.')+'(?![\\d.])','i').test(x.title)):undefined;
 const ref=code?docs.find(x=>x.id!==d.id&&!isGatedName(x.chapter)&&codeOf(x.title)===code&&isSampleDoc(x)):undefined;
 const ch=Number(code.split('.')[1])||0;
 return NextResponse.json({
  id:d.id,title:d.title.replace(/^\d+\./,'').trim(),code,ext:d.ext,chapter:{ch,name:CHAPTERS.find(c=>c.ch===ch)?.name||''},
  level,source,sample,savedAt:rec?.savedAt||null,
  fill:{cells:facts?.tables.reduce((a,t)=>a+t.cells,0)||0,filled:facts?.tables.reduce((a,t)=>a+t.filled,0)||0,placeholders:facts?.placeholders||0},
  criteria:(criteriaByCode.get(code)||[]).map(({id,pts,mark,title})=>({id,pts,mark,title})),
  procedure:proc?{id:proc.id,title:proc.title}:null,reference:ref?{id:ref.id,title:ref.title}:null,
  guide:g,
 },{headers:{'Cache-Control':'no-store'}});
}
