// 洋書（books/）のチャンク分割ルール。
// 登録時の下書き生成（draftChunks）と、CIでの検査（lintChunks）が同じ規則を共有する。
// 規則の説明は docs/BOOK_CHUNKING_RULES.md を参照。

export const LIMITS={softMax:18,hardMax:24,shortSentence:12};

const TOKEN_RE=/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
export const countWords=s=>(String(s).match(TOKEN_RE)||[]).length;
const tokens=s=>(String(s).match(TOKEN_RE)||[]).map(w=>w.toLowerCase().replace(/’/g,"'"));

// チャンクの末尾に来てはいけない語（後ろの語と一体でないと意味を成さない語）
export const DANGLING_END=new Set((
  "a an the this that these those my your his her its our their whose "+
  "of to in on at for with by from into onto upon over under about above below across after before behind "+
  "between beyond during through toward towards within without among against along around like than "+
  "and or but nor so yet if as because though although unless until till while whether lest "+
  "be am is are was were been being have has had do does did shall should will would can could may might must "+
  "very quite too more most less least such no not every each some any all both either neither "+
  "who whom which what when where why how 'tis just even"
).split(/\s+/).filter(Boolean));

// 句読点がなくても、直前で切ってよい語（節・等位の始まり）
export const CLAUSE_STARTERS=new Set((
  "and but or nor yet so who whom whose which that when whenever while where wherever "+
  "as because since though although if unless until till before after than lest whether "+
  "how what why"
).split(/\s+/));

// 「前置詞＋関係詞・疑問詞」（from which / to whom / in what …）の直前も節の切れ目として認める
const RELATIVE_PREPOSITIONS=new Set("of in on at to from by with for into upon under through about over against without among between beyond".split(" "));
export function prepositionalRelative(chunk){
  const [a,b]=(chunk.trim().toLowerCase().match(/[a-z]+/g)||[]);
  return RELATIVE_PREPOSITIONS.has(a)&&["which","whom","whose","what"].includes(b);
}

// 文末と見なさない略語：敬称（どこでも）と、段落先頭の話者ラベル（Prom. / Zeus. など）
const ABBREV=/(?:^|\s)(?:Mr|Mrs|Dr|St|Mt)\.$/;
const SPEAKER_LABEL=/^[A-Z][a-z]{0,5}\.$/;
const QUOTED_INITIAL=/(?:^|\s)[“"‘'][A-Z]\.$/;
const SIGNED_SURNAME=/^[A-Z][A-Z'-]+[”"’'](?=\s|[,.!?;:]|$)/;

const CLOSE=`["'”’)\\]]*`;
// 文末：.!? の後に閉じ引用符、空白、次が大文字か開き引用符
const SENT_END=new RegExp(`[.!?]${CLOSE}\\s+(?=[“"‘'(]?[A-Z])`,"g");
// 節の切れ目：, ; : -- — の直後
const CLAUSE_END=new RegExp(`(?:[,;:]${CLOSE}\\s+|--${CLOSE}\\s*|—${CLOSE}\\s*|[!?]${CLOSE}\\s+(?=[a-z“"‘']))`,"g");

/** 段落を文に分ける。話者ラベル（Prom. など）と敬称は文末と見なさない。 */
export function splitSentences(paragraph){
  const cuts=[];
  for(const m of paragraph.matchAll(SENT_END)){
    const before=paragraph.slice(0,m.index+1);
    if(ABBREV.test(before)||SPEAKER_LABEL.test(before))continue;
    // A quoted capital initial followed by an uppercase surname is one name (e.g. ‘W. RABBIT’).
    if(QUOTED_INITIAL.test(before)&&SIGNED_SURNAME.test(paragraph.slice(m.index+m[0].length)))continue;
    cuts.push(m.index+m[0].length);
  }
  const out=[];let from=0;
  for(const c of cuts){out.push(paragraph.slice(from,c));from=c;}
  if(from<paragraph.length)out.push(paragraph.slice(from));
  return out;
}

function lastToken(s){const t=tokens(s);return t[t.length-1]||"";}
function firstToken(s){return tokens(s)[0]||"";}
function endsWithPunct(s){return /(?:[,;:.!?]|--|—)["'”’)\]]*\s*$/.test(s);}

/** 文の内部で切ってよい位置を列挙する */
function clauseCuts(sentence){
  const cuts=new Set();
  for(const m of sentence.matchAll(CLAUSE_END))cuts.add(m.index+m[0].length);
  // 句読点なしで節が始まる位置（and / which / when ... の直前）
  for(const m of sentence.matchAll(/\s+(?=[A-Za-z])/g)){
    const at=m.index+m[0].length;
    const next=firstToken(sentence.slice(at));
    if(CLAUSE_STARTERS.has(next))cuts.add(at);
  }
  return [...cuts].filter(c=>c>0&&c<sentence.length).sort((a,b)=>a-b);
}

function cutOk(text,from,to){
  const piece=text.slice(from,to);
  if(DANGLING_END.has(lastToken(piece))&&!endsWithPunct(piece))return false;
  return true;
}

/** 1文が長すぎる場合に、節の切れ目で分割する（動的計画法で長さのばらつきを最小化） */
function splitLongSentence(sentence){
  if(countWords(sentence)<=LIMITS.softMax)return [sentence];
  const cuts=[0,...clauseCuts(sentence),sentence.length];
  const n=cuts.length;
  const best=new Array(n).fill(Infinity),prev=new Array(n).fill(-1);
  best[0]=0;
  for(let j=1;j<n;j++){
    for(let i=0;i<j;i++){
      if(best[i]===Infinity)continue;
      const piece=sentence.slice(cuts[i],cuts[j]);
      const w=countWords(piece);
      if(w===0)continue;
      if(j<n-1&&!cutOk(sentence,cuts[i],cuts[j]))continue;
      let cost=w>LIMITS.hardMax?1000+w:w>LIMITS.softMax?(w-LIMITS.softMax)*8:0;
      if(w<4)cost+=(4-w)*6;           // 極端に短い断片は避ける
      cost+=Math.pow(w-11,2)/10;      // 目安は1チャンク8〜14語
      const punct=endsWithPunct(piece);
      if(j<n-1&&!punct)cost+=4;       // 句読点での切断を優先
      if(best[i]+cost<best[j]){best[j]=best[i]+cost;prev[j]=i;}
    }
  }
  if(best[n-1]===Infinity)return [sentence];
  const out=[];let j=n-1;
  while(j>0){out.unshift(sentence.slice(cuts[prev[j]],cuts[j]));j=prev[j];}
  return out;
}

/** 登録時の下書き：文単位 → 長文のみ節で分割 → 短い文同士は結合 */
export function draftChunks(paragraph){
  const sentences=splitSentences(paragraph);
  // 各断片に「文全体かどうか」を付けておく
  const pieces=sentences.flatMap(s=>{const parts=splitLongSentence(s);return parts.map(text=>({text,whole:parts.length===1}));});
  // 短い文（相づち・呼びかけ等）は、続く短い文と合わせて読む（文全体どうしに限る）
  const out=[];
  for(const p of pieces){
    const last=out[out.length-1];
    if(last&&last.whole&&p.whole&&countWords(last.text)<=4&&countWords(last.text)+countWords(p.text)<=LIMITS.shortSentence){
      last.text+=p.text;
    }else out.push({...p});
  }
  return finish(paragraph,out.map(x=>x.text));
}
function finish(paragraph,out){
  if(out.join("")!==paragraph)throw new Error("draftChunks: 原文と一致しません");
  return out;
}

/**
 * 既存・新規のチャンク列を検査する。
 * 戻り値：[{level:"error"|"warn", chunk:index, rule, message}]
 */
export function lintChunks(paragraph,chunks){
  const issues=[];
  const add=(level,chunk,rule,message)=>issues.push({level,chunk,rule,message});
  if(chunks.join("")!==paragraph){add("error",-1,"R1","チャンクを連結しても原文と一致しない");return issues;}
  const sentences=splitSentences(paragraph);
  const sentStarts=new Set();let acc=0;
  for(const s of sentences){sentStarts.add(acc);acc+=s.length;}
  sentStarts.add(paragraph.length);
  let offset=0;
  chunks.forEach((c,i)=>{
    const start=offset,end=offset+c.length;offset=end;
    const w=countWords(c);
    const isLast=i===chunks.length-1;
    if(!c.trim()){add("error",i,"R1","空のチャンク");return;}
    if(w>LIMITS.hardMax)add("error",i,"R4",`長すぎる（${w}語 > ${LIMITS.hardMax}）`);
    else if(w>LIMITS.softMax)add("warn",i,"R4",`やや長い（${w}語 > ${LIMITS.softMax}）`);
    if(!isLast){
      const last=lastToken(c);
      const next=firstToken(chunks[i+1]);
      if(DANGLING_END.has(last)&&!endsWithPunct(c))
        add("error",i,"R3",`機能語「${last}」で切れている（次の語と一体で読む語）`);
      else if(!endsWithPunct(c)&&!CLAUSE_STARTERS.has(next)&&!prepositionalRelative(chunks[i+1]))
        add("error",i,"R2",`句読点でも節の切れ目でもない位置で切れている（…${c.trim().split(/\s+/).slice(-2).join(" ")} / ${chunks[i+1].trim().split(/\s+/).slice(0,2).join(" ")}…）`);
    }
    // 文をまたぐチャンク：文の途中から始まり次の文へ入る、または長い複数文
    const inner=[...sentStarts].filter(x=>x>start&&x<end);
    if(inner.length){
      const startsAtSentence=sentStarts.has(start);
      if(!startsAtSentence)add("error",i,"R5","前の文の末尾と次の文の頭が同じチャンクに入っている");
      else if(!sentStarts.has(end)){
        // 「Alas! I have…」のような、文頭の短い感嘆・呼びかけ（3語以内）は続く文と同じチャンクでよい
        const lead=countWords(paragraph.slice(start,Math.max(...inner)));
        if(lead>3)add("error",i,"R5","文の途中で終わるのに、別の文を抱えている");
      }
      else if(w>LIMITS.shortSentence)add("error",i,"R5",`複数の文を含み長い（${w}語。結合は${LIMITS.shortSentence}語以内の短文のみ）`);
    }
    if(w<3&&!sentStarts.has(start)&&chunks.length>1)add("warn",i,"R6",`断片が短すぎる（${w}語）`);
  });
  return issues;
}
