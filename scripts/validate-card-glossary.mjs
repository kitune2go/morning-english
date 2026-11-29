import fs from 'node:fs';

const glossary = JSON.parse(fs.readFileSync('cards-context-glossary.json', 'utf8'));
const cardFiles = fs.readdirSync('.').filter(name => /^cards(?:-extra-\d{8})?\.json$/.test(name));
const allCards = cardFiles.flatMap(name => JSON.parse(fs.readFileSync(name, 'utf8')));
const byNo = new Map(allCards.map(card => [String(card._no), card]));
const cards = Object.keys(glossary.cards || {}).map(no => byNo.get(no)).filter(Boolean);
const tokenRe = /[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu;
const errors = [];
let tokenCount = 0;

for (const no of Object.keys(glossary.cards || {})) {
  if (!byNo.has(no)) errors.push(`No.${no}: 対応するカード本文がない`);
}

for (const card of cards) {
  const no = String(card._no);
  const entry = glossary.cards?.[no];
  if (!entry) { errors.push(`No.${no}: 文脈単語帳がない`); continue; }
  if (entry.sentence !== card.sentence) errors.push(`No.${no}: sentenceが本文と一致しない`);
  const surfaces = card.sentence.match(tokenRe) || [];
  if (!Array.isArray(entry.tokens) || entry.tokens.length !== surfaces.length) {
    errors.push(`No.${no}: tokens ${entry.tokens?.length ?? 0}/${surfaces.length}`);
    continue;
  }
  entry.tokens.forEach((t, i) => {
    tokenCount++;
    if (t.index !== i) errors.push(`No.${no} token ${i}: index=${t.index}`);
    if (t.surface !== surfaces[i]) errors.push(`No.${no} token ${i}: ${t.surface} != ${surfaces[i]}`);
    for (const k of ['lemma','pos','ja','inflection']) if (typeof t[k] !== 'string' || !t[k].trim()) errors.push(`No.${no} token ${i}: ${k}が空`);
  });
  if (!Array.isArray(entry.phrases) || !entry.phrases.length) errors.push(`No.${no}: phrasesが空`);
  for (const [i,p] of (entry.phrases||[]).entries()) {
    for (const k of ['text','ja','note']) if (typeof p[k] !== 'string' || !p[k].trim()) errors.push(`No.${no} phrase ${i}: ${k}が空`);
    if (p.text && !card.sentence.includes(p.text)) errors.push(`No.${no} phrase ${i}: 本文にない表現 ${p.text}`);
  }
}

const tokenKeys = new Set();
for (const [no,entry] of Object.entries(glossary.cards||{})) for (const t of entry.tokens||[]) {
  const key = `${no}:${t.index}`;
  if (tokenKeys.has(key)) errors.push(`重複キー ${key}`);
  tokenKeys.add(key);
}

if (errors.length) {
  console.error('通常カード文脈単語帳の検査でエラー:\n- '+errors.join('\n- '));
  process.exit(1);
}
console.log(`通常カード文脈単語帳: ${cards.length}枚・${tokenCount}語、欠落・衝突・フォールバック0件`);
