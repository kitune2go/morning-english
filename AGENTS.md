# MorningEnglish — エージェント運用規則

作業前に [README.md](README.md) と [対訳品質監査](docs/DAILY_ESSAY_TRANSLATION_QA.md)（洋書は [洋書の対訳品質監査](docs/BOOK_TRANSLATION_QA.md)）を必ず読み、既存テンプレート・validator・表示実装に従う。本文、索引、辞書、音声、演出を混同しない。日次更新では既存の重複防止・停止禁止規則を維持する。

## 全単語の文脈訳・公開ゲート（2026-11-29改訂）

通常版・文学版の日次教材と、洋書（books/）の新規登録・修正に適用する。新規生成、修正、レビューを担当する全エージェントは以下を必須とする。

1. 確定した英文を画面と同じトークン化規則で原文順に照合し、冠詞・助動詞・前置詞・代名詞を含む全出現箇所について、語形・品詞・文脈訳・原形と活用（単複、時制、分詞、比較級など）を確定する。活用なしの場合も文法機能を記す。
2. 辞書の先頭語義を流用しない。例：carry the task＝役目を担う、inherited property＝相続財産、liability＝経済的負担、longer lives の lives＝life の複数形（寿命）、support＝扶養、may＝可能性。訳語の羅列で逃げない。冠詞等は無理に直訳せず機能を説明する。
3. 熟語・構文のまとまりと構成語の両方を注釈する。照応先、否定、条件、比較、専門用語を前後の文から確定する。同じ語形でも出現位置により語義・品詞が異なる場合は区別する。現行形式で区別できない場合は誤った共通訳で上書きせず、未対応として報告し必要な互換改修を別途提案する。
4. 文学版は literature/essay-context-glossary.json の card.id → chunk index → words / phrases を使用する。通常版は現行テンプレート・表示実装を確認し、実際に読まれる既存互換の保存先を使う。未使用フィールドの追加や一般辞書のみの登録を文脈訳の完成とみなさない。
5. 公開前に全語の照合表を作り、対象語数、文脈訳の参照成功数、品詞・活用の確認数、欠落・誤訳・衝突・一般辞書への意図しないフォールバック数を集計する。新規教材の欠落・誤訳・衝突・未対応は0件を合格条件とする。既存validatorを実行し、可能なら実画面で単語表示を確認する。構造テストだけで意味監査や画面確認の合格を宣言しない。
6. 毎回、最新公開日を優先し過去7日分も可能な範囲で監査・修正する。既存の本文・索引・学習機能を壊さない。新規教材が不合格なら公開を見送り、定期タスク自体は継続する。
7. 完了報告に対象カード、全語数、文脈訳・品詞・活用の照合件数、残件、修正した既存カード、検査結果、実画面の確認可否、コミットを記載する。未実施は未実施と明示する。

## 洋書（books/）のチャンク登録（2026-12-05制定）

洋書の追加・修正では [docs/BOOK_CHUNKING_RULES.md](docs/BOOK_CHUNKING_RULES.md) に従う。

1. チャンクは文単位を基本とし、18語を超える文だけを節（; : -- , や and/which 等の前）で分ける。文をまたぐ、前置詞・冠詞・所有格の直後で切る、名詞の並列や熟語を割る分割は禁止。
2. 境界は画面の自動分割に任せず、`{en, ja}` としてデータに保存する。下書きは `node scripts/draft-book-chunks.mjs` で作り、目視で手直しする。
3. 境界を変えたチャンクの `ja` は必ず書き直す。訳を隣のチャンクへずらして流用しない。
4. 対訳と単語帳は [docs/BOOK_TRANSLATION_QA.md](docs/BOOK_TRANSLATION_QA.md) に従う。新作は各チャンクに `words`（全トークンの文脈訳・品詞 pos・原形と活用 form）を付け、訳語の列挙や一般辞書だけの登録を完成とみなさない。
5. `node scripts/draft-book-chunks.mjs --book <slug> --lint`、`node scripts/validate-books.mjs`、`node scripts/validate-book-translations.mjs` のエラー0件を公開条件とする。既存作品の未対応件数は validator の上限値を超えて増やさない。
6. 反映方法（2026-12-06 オーナー承認）：洋書の追加・修正は、5. の検査がすべて通ったら日次エッセイと同じく `main` に直接コミットして公開する（PR不要）。検査に1件でも落ちた場合は `main` に入れず、作業ブランチに置いてオーナーに報告する。

詳細なデータ形式、対訳監査、既存検証コマンドは品質監査文書を参照する。

<!-- drive-index:start -->
## Google Drive のファイル（モデルの重み・データ・実験結果）

大きいファイルは GitHub ではなく Google Drive に置いてある。どこに何があるかは目録で調べること。

- 目録の要約: AIDO（`kitune2go/ai-development-orchestrator`、非公開）の `data/drive-index/SUMMARY.md`。全件は同じ場所の `drive_index.json`
- Colab では `/content/drive/MyDrive/_drive_index/` に同じ目録と `drive_lookup.py` がある。パスは直書きせず、`exec(open("/content/drive/MyDrive/_drive_index/drive_lookup.py").read())` のあと `find_weight("名前")` で引く
- 新しいものを Drive に置いたり消したりしたら、目録の作り直しを提案する（マイドライブの `AIDO_Drive目録更新.ipynb` を実行）
- 目録の中身（Drive のファイル名・id の一覧）をこのリポジトリにコピーしない
<!-- drive-index:end -->
