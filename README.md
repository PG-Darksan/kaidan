# 百鬼夜話 — 日本怪談アーカイブ (Japanese Kaidan Archive)

日本の古典怪談・現代都市伝説・実話系怪談・世界の比較怪異、怪談の歴史年表、怪異モチーフ辞典、百物語体験、怪談検定をひとつにまとめた静的 Web サイトです。

- **公開URL（GitHub Pages）**: https://pg-darksan.github.io/kaidan/
- **スポンサー / 関連アプリ**: [HisatorNotebook（hisator-notebook.com）](https://hisator-notebook.com/)

## 主な機能

- **厳選怪談アーカイブ（全24話）**: 古典怪談（10話）・現代都市伝説（8話）・実話系／現代怪談（4話）・世界の怪談比較（2話）を収録。キーワード検索・系統フィルタ・恐怖度フィルタ・しおり・読了進捗管理に対応。
- **怪談リーダー（縦書き / 横書き対応）**: 日本語の雰囲気を味わえる縦書き閲覧モード、文字サイズ切替、民俗・文学解説、怪談の構造分析、関連怪談ジャンプ、URL共有に対応。
- **百物語の儀（インタラクティブ和蝋燭体験）**: 10本の和蝋燭を1本ずつ吹き消すと座敷の明かりが落ち、江戸の百物語の作法や語りの断片が浮かび上がります。
- **日本怪談の歴史年表（奈良〜令和）**: 8つの時代区分で怪談文化の変遷を解説。
- **怪異・モチーフ辞典（12項目）**: 幽霊と妖怪の違い、丑三つ時、逢魔が時、禁忌の構造、実話怪談・ネットロアなどを検索可能。
- **日本怪談検定（全10問）**: 解説付き4択クイズと称号認定。
- **来客数カウンター**: Abacus API による累計来訪者数（6桁オドメーター表示）・本日来訪者数（JST基準）・累計消灯蝋燭数の共有集計（オフライン／ブロック時はローカル自動フォールバック）。
- **HisatorNotebook 広告枠**: ヘッダー・記事中・ページ下部に `https://hisator-notebook.com/` への広告バナーを掲載（HisatorNotebook UID による広告非表示にも対応）。
- **宵闇（ダーク）／和紙（ライト）テーマ切替**: 好みに応じてワンクリックで切替可能。

## 構成

ビルド不要の純粋な HTML / CSS / JavaScript で構成されています。

```text
kaidan/
├── .nojekyll
├── favicon.svg
├── index.html
├── assets/
│   ├── hero-andon.webp
│   ├── hisator-logo.webp
│   ├── hyakumonogatari.webp
│   └── yokai-scroll.webp
├── css/
│   └── styles.css
└── js/
    ├── ads.js
    ├── app.js
    ├── counter.js
    ├── data-knowledge.js
    └── data-stories.js
```
