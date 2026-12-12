#!/usr/bin/env node
// 洋書（books/）の対訳・文脈単語帳の構造検査。docs/BOOK_TRANSLATION_QA.md の自動検査部分。
// 意味の正しさ（誤訳・話者の取り違え・否定や条件の逆転）はこの検査では分からない。公開前の意味監査を省略しないこと。
import fs from "node:fs";
import path from "node:path";

const root=path.resolve(import.meta.dirname,"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const TOKEN_RE=/[\p{L}]+(?:['’\-][\p{L}]+)*/gu;
const keyOf=w=>String(w).toLowerCase().replace(/’/g,"'");
const errors=[];
const fail=msg=>errors.push(msg);

// 2026-12-05 時点の既存作品の未対応件数（上限）。件数は減らすのは自由、増やすとCIが失敗する。
// ここに載っていない作品（今後の新作）はすべて 0 件が合格条件。
const LEGACY_BASELINE={
  "happy-prince":{listingGloss:0,missingPosForm:0,dictionaryFallback:0},
  "lucian-dialogues-of-the-gods":{listingGloss:0,missingPosForm:0,dictionaryFallback:0}
};

// 一般辞書の語義を並べただけの訳（「・」が2個以上）
const isListing=ja=>(String(ja).match(/・/g)||[]).length>=2;

const summary=[];
for(const book of read("books-manifest.json")){
  const days=read(book.data);
  const stats={chunks:0,tokens:0,contextual:0,listingGloss:0,missingPosForm:0,dictionaryFallback:0};
  const context=new Map();
  if(book.contextGlossaryData)
    for(const e of read(book.contextGlossaryData).entries||[])
      context.set(e.day+":"+e.paragraph+":"+keyOf(e.word)+":"+e.occurrence,e);
  const dialogue=!!book.chunkTranslationBase&&!!book.glossaryData||book.dialogue===true;

  for(const day of days){
    let paragraphsChunks;
    if(book.chunkTranslationBase){
      const p=book.chunkTranslationBase+"/day-"+String(day.day).padStart(2,"0")+".json";
      if(!fs.existsSync(path.join(root,p))){fail(`${book.id} Day ${day.day}: ${p} がありません`);continue;}
      paragraphsChunks=read(p).paragraphs;
    }else if(Array.isArray(day.paragraphDetails))paragraphsChunks=day.paragraphDetails.map(d=>d?.chunks||[]);
    else{fail(`${book.id} Day ${day.day}: チャンク対訳がありません`);continue;}

    day.paragraphs.forEach((paragraph,pi)=>{
      const chunks=paragraphsChunks[pi]||[];
      const label=`${book.id} Day ${day.day} 段落${pi+1}`;
      const occ=new Map();
      chunks.forEach((c,ci)=>{
        stats.chunks++;
        const where=`${label} チャンク${ci+1}`;
        const ja=typeof c==="string"?c:c?.ja;
        const en=typeof c==="string"?"":c?.en||"";
        // T1 訳がある・英文の写しではない・英単語が残っていない・解説を混ぜない
        if(typeof ja!=="string"||!ja.trim())fail(`${where}: 日本語訳が空`);
        else{
          if(ja.trim()===en.trim())fail(`${where}: 英文がそのまま入っている`);
          if(/[A-Za-z]{4,}/.test(ja))fail(`${where}: 訳に英単語が残っている「${ja.slice(0,30)}」`);
          if(/語句：|＝|\(=|（=/.test(ja))fail(`${where}: 訳に語注・言い換え（＝ 等）を混ぜている。解説は hint / words に書く`);
        }
        // T2 隣のチャンクと同じ訳（ずれ・コピーの典型）
        const next=chunks[ci+1];
        const nextJa=typeof next==="string"?next:next?.ja;
        const nextEn=typeof next==="object"?next?.en||"":"";
        const repeatedSource=en.trim()&&en.trim()===nextEn.trim();
        if(ja&&nextJa&&ja.trim()===nextJa.trim()&&!repeatedSource)fail(`${where}: 次のチャンクと訳が同一`);
        // 熟語（idioms）：本文の連続した語と一致し、訳を一つに絞る
        const tokens=en.match(TOKEN_RE)||[];
        for(const idiom of Array.isArray(c?.idioms)?c.idioms:[]){
          const parts=String(idiom.en||"").trim().split(/\s+/).map(keyOf);
          const norm=tokens.map(keyOf);
          const found=parts.length>1&&norm.some((_,s)=>parts.every((p,n)=>norm[s+n]===p));
          if(!found)fail(`${where}: 熟語「${idiom.en}」が本文の連続した語と一致しない`);
          if(!idiom.ja||isListing(idiom.ja))fail(`${where}: 熟語「${idiom.en}」の訳が空か列挙になっている`);
        }
        const words=Array.isArray(c?.words)?c.words:null;
        if(words&&words.length!==tokens.length)fail(`${where}: words の数（${words.length}）が英単語数（${tokens.length}）と一致しない`);
        tokens.forEach((tok,ti)=>{
          stats.tokens++;
          const k=keyOf(tok);const o=(occ.get(k)||0)+1;occ.set(k,o);
          const w=words?.[ti];
          if(w){
            if(w.word!==tok)fail(`${where}: words[${ti}] が本文の語順と違う（${w.word} ≠ ${tok}）`);
            if(!w.ja||!String(w.ja).trim())fail(`${where}: ${tok} の訳が空`);
            if(isListing(w.ja))stats.listingGloss++;
            if(!w.pos||!w.form)stats.missingPosForm++;
            stats.contextual++;
          }else{
            // 章別対訳＋共通辞書の作品：文脈注釈がなければ一般辞書へのフォールバック
            const speakerLabel=ti===0&&ci===0&&/^[A-Z][a-z]{0,5}\.(?:\s|$)/.test(en)&&en.startsWith(tok+".");
            if(context.has(day.day+":"+(pi+1)+":"+k+":"+o)||speakerLabel)stats.contextual++;
            else stats.dictionaryFallback++;
            stats.missingPosForm++;
          }
        });
      });
      // T3 対話作品の話者表記：最初のチャンクは「話者名「」、最後は「」」で閉じる
      if(dialogue&&chunks.length){
        const first=typeof chunks[0]==="string"?chunks[0]:chunks[0].ja;
        const last=typeof chunks.at(-1)==="string"?chunks.at(-1):chunks.at(-1).ja;
        if(!/^[^「」\s]{1,12}「/.test(first||""))fail(`${label}: 最初のチャンクが「話者名「」で始まっていない`);
        if(!/」\s*$/.test(last||""))fail(`${label}: 最後のチャンクが「」」で閉じていない`);
      }
    });
  }
  const base=LEGACY_BASELINE[book.id]||{listingGloss:0,missingPosForm:0,dictionaryFallback:0};
  for(const k of ["listingGloss","missingPosForm","dictionaryFallback"])
    if(stats[k]>base[k])fail(`${book.id}: ${k} が ${stats[k]} 件（上限 ${base[k]} 件）。新しく登録する語は文脈訳・品詞・原形と活用を必ず付ける`);
  summary.push(`${book.id}: ${stats.chunks}チャンク / ${stats.tokens}語、文脈訳 ${stats.contextual}、一般辞書フォールバック ${stats.dictionaryFallback}、訳語の列挙 ${stats.listingGloss}、品詞・活用未記入 ${stats.missingPosForm}`);
}

console.log(summary.join("\n"));
console.log("NOTE: 構造検査のみ。誤訳・話者の取り違え・条件の逆転は検出できないため、docs/BOOK_TRANSLATION_QA.md の意味監査を必ず行うこと。");
if(errors.length){console.error("洋書対訳の検査に失敗：\n"+errors.map(e=>" - "+e).join("\n"));process.exitCode=1;}
else console.log("Book translation structural validation passed.");
