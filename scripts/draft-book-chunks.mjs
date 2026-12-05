#!/usr/bin/env node
// 洋書のチャンク分割の下書き・検査ツール。
// 規則は docs/BOOK_CHUNKING_RULES.md、実装は scripts/lib/book-chunk-rules.mjs。
//
// 使い方：
//   node scripts/draft-book-chunks.mjs --text 原文.txt            段落（空行区切り）ごとに {en, ja:""} の下書きを出力
//   node scripts/draft-book-chunks.mjs --book <id> --day <N>       登録済み作品の Day N を下書き（既存の訳は en が同じなら引き継ぐ）
//   node scripts/draft-book-chunks.mjs --book <id> --lint          登録済み作品の全チャンクを規則で検査（エラーがあれば終了コード1）
//   --write を付けると --book --day の結果を chunk-translations/day-NN.json に書き込む（chunkTranslationBase を持つ作品のみ）
import fs from "node:fs";
import path from "node:path";
import {draftChunks,lintChunks,countWords} from "./lib/book-chunk-rules.mjs";

const root=path.resolve(import.meta.dirname,"..");
const args=process.argv.slice(2);
const opt=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined;};
const has=name=>args.includes(name);
const readJson=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));

function report(label,paragraph,chunks){
  const issues=lintChunks(paragraph,chunks);
  for(const x of issues){
    const at=x.chunk>=0?` chunk ${x.chunk+1}「${chunks[x.chunk].trim().slice(0,60)}」`:"";
    console.error(`${x.level==="error"?"ERROR":"warn "} ${x.rule} ${label}${at}: ${x.message}`);
  }
  return issues.filter(x=>x.level==="error").length;
}

function storedChunks(book,day){
  if(book.chunkTranslationBase){
    const p=book.chunkTranslationBase+"/day-"+String(day.day).padStart(2,"0")+".json";
    if(!fs.existsSync(path.join(root,p)))return null;
    return readJson(p).paragraphs.map(list=>Array.isArray(list)&&list.every(x=>x&&typeof x.en==="string")?list:null);
  }
  if(Array.isArray(day.paragraphDetails))return day.paragraphDetails.map(d=>(d?.chunks||[]).map(c=>({en:c.en,ja:c.ja})));
  return null;
}

if(opt("--text")){
  const text=fs.readFileSync(opt("--text"),"utf8").replace(/\r\n/g,"\n");
  const paragraphs=text.split(/\n\s*\n/).map(p=>p.replace(/\s*\n\s*/g," ").trim()).filter(Boolean);
  // 新作は docs/BOOK_TRANSLATION_QA.md に従い、全単語に文脈訳・品詞・原形と活用を付ける（words の雛形を出力）
  const TOKEN_RE=/[\p{L}]+(?:['’\-][\p{L}]+)*/gu;
  const out=paragraphs.map(p=>draftChunks(p).map(en=>({en,ja:"",words:(en.match(TOKEN_RE)||[]).map(word=>({word,ja:"",pos:"",form:"",note:""}))})));
  let errors=0;
  out.forEach((list,i)=>{errors+=report(`段落${i+1}`,paragraphs[i],list.map(x=>x.en));});
  console.log(JSON.stringify({paragraphs:out},null,2));
  console.error(`下書き：${paragraphs.length}段落・${out.flat().length}チャンク（平均${(out.flat().reduce((s,x)=>s+countWords(x.en),0)/Math.max(1,out.flat().length)).toFixed(1)}語）。規則エラー${errors}件。ja と words（ja・pos・form）を埋めてから登録してください。`);
  process.exit(errors?1:0);
}

const id=opt("--book");
if(!id){console.error("--text または --book を指定してください（使い方はファイル先頭のコメント）");process.exit(2);}
const book=readJson("books-manifest.json").find(b=>b.id===id);
if(!book){console.error("books-manifest.json に作品がありません: "+id);process.exit(2);}
const days=readJson(book.data);

if(has("--lint")){
  let errors=0,chunks=0;
  for(const day of days){
    const stored=storedChunks(book,day);
    if(!stored){console.error(`Day ${day.day}: チャンクが保存されていません`);errors++;continue;}
    day.paragraphs.forEach((p,i)=>{
      if(!stored[i]){console.error(`Day ${day.day} 段落${i+1}: {en, ja} 形式ではありません`);errors++;return;}
      chunks+=stored[i].length;
      errors+=report(`Day ${day.day} 段落${i+1}`,p,stored[i].map(x=>x.en));
    });
  }
  console.error(`${id}: ${chunks}チャンクを検査、規則エラー${errors}件`);
  process.exit(errors?1:0);
}

const dayNo=Number(opt("--day"));
const day=days.find(d=>d.day===dayNo);
if(!day){console.error("Day が見つかりません: "+opt("--day"));process.exit(2);}
const stored=storedChunks(book,day)||[];
const out=day.paragraphs.map((p,i)=>{
  const previous=new Map((stored[i]||[]).map(x=>[x.en,x.ja]));
  return draftChunks(p).map(en=>({en,ja:previous.get(en)||""}));
});
let errors=0;
out.forEach((list,i)=>{errors+=report(`Day ${dayNo} 段落${i+1}`,day.paragraphs[i],list.map(x=>x.en));});
const empty=out.flat().filter(x=>!x.ja).length;
if(has("--write")){
  if(!book.chunkTranslationBase){console.error("--write は chunkTranslationBase を持つ作品だけに使えます");process.exit(2);}
  const p=book.chunkTranslationBase+"/day-"+String(dayNo).padStart(2,"0")+".json";
  fs.writeFileSync(path.join(root,p),JSON.stringify({day:dayNo,paragraphs:out},null,2)+"\n");
  console.error("書き込み: "+p);
}else console.log(JSON.stringify({day:dayNo,paragraphs:out},null,2));
console.error(`Day ${dayNo}: ${out.flat().length}チャンク、訳未入力${empty}件、規則エラー${errors}件`);
process.exit(errors?1:0);
