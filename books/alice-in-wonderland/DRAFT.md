# 不思議の国のアリス — 未公開の作業データ

## 現状
- 原本: `source.txt`（GITenberg 11-0.txt をヘッダー・ライセンス含めて保存）
- 底本: https://www.gutenberg.org/ebooks/11
- 全12章、38 Day、805段落相当、26,483トークン（画面と同じ正規表現）。
- `days.json` は章内で段落を単位に概ね400〜850語に区分した下書き。原文から章見出しと末尾 THE END を除き、空白正規化後の全文一致を確認済み。
- 詩や視覚的配置（第3章の鼠の尾など）の改行・字下げは原本に保存してある。現在の閲覧用下書きでは改行を空白に置換しており、表示上の扱いは要確認。
- 日本語訳、チャンク境界、文脈単語帳、品詞・活用、熟語、独立した意味監査は未実施。全3種の検証コマンドも未実行。
- **main の books-manifest.json には登録しない。** 下記の候補は全件校閲と検査後にのみ登録する。

## 次の工程
1. AGENTS.md、README.md、docs/BOOK_CHUNKING_RULES.md、docs/BOOK_TRANSLATION_QA.md と既存 time-machine の実データ・表示実装を再確認。
2. Dayごとに文単位の境界を確認し、`chunk-translations/day-NN.json` を作成。全チャンクの独自訳、全トークンの文脈訳・品詞・原形と活用・必要な熟語注を付す。段落全訳も days.json に対応付ける。キャロルの言葉遊び、詩、発話者、古風な表現を個別に校閲。
3. 原文一致、全トークン一致、別視点からの意味監査。全38 Dayが完成してから候補を manifest に追加、README を実測件数で更新。
4. `node scripts/draft-book-chunks.mjs --book alice-in-wonderland --lint`、`node scripts/validate-books.mjs`、`node scripts/validate-book-translations.mjs` のエラー0件を確認。可能なら実画面確認。合格時のみ既存のオーナー承認ルールに従いmainへ反映。

## manifest 候補（未登録）

```json
{
  "id": "alice-in-wonderland",
  "title": "Alice’s Adventures in Wonderland",
  "titleJa": "不思議の国のアリス",
  "author": "Lewis Carroll (1865)",
  "description": "ルイス・キャロル『不思議の国のアリス』全12章を38回に分割。",
  "data": "books/alice-in-wonderland/days.json",
  "sourceUrl": "https://www.gutenberg.org/ebooks/11",
  "source": "Project Gutenberg eBook #11; Millennium Fulcrum Edition 3.0 (GITenberg 11-0.txt, updated 2016-10-06; source blob 0f25e9af379233267a09623e0c650472f9e463ea)",
  "chunkTranslationBase": "books/alice-in-wonderland/chunk-translations"
}
```
