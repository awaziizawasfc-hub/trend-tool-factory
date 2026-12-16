# 設計書: Autonomous Trend-to-Tool Factory（Antigravity Web Remote Agents 版）

- **作成日**: 2026-12-16
- **仮称**: `trend-tool-factory`（公開ブランド名は実装時に決定・変更可能）
- **配置先（ローカル初期構築）**: `C:\Users\izawa\.gemini\antigravity\scratch\trend-tool-factory`
- **ステータス**: 設計レビュー済み・承認待ち

---

## 1. 概要・目的（Intent & Why）

PCの電源がオフの間もクラウド上で自律稼働し、グローバル（英語圏）の開発者・テック・実務・生産性コミュニティで急上昇している「困りごと（ペインポイント）」を継続的に収集し、それを即座に解決する **100%ブラウザ内完結の実用マイクロWebツール** を自動設計・実装・検証・公開し続ける仕組みを構築する。

単なるAI記事の自動量産ではなく、「実際に動く実用ツール」と「どの課題からどうAIが作ったかという透明な開発ログ」を1つの公開ポータルとパブリックGitHubリポジトリに積み上げることで、以下の2つを同時に狙う。

**1か月後の成功状態:**
1. 検索流入・SNS流入・スポンサー枠・広告・有料Pro版への拡張候補など、**収益化の芽を持つ実用ツールが継続的に積み上がっている状態**。
2. 「世の中の悩みを見つけて自動でツールを作り続ける自律AI工房」という**プロジェクト自体が多数の人を集め、話題・有名になっている状態**。

---

## 2. ゴール・非ゴール・アンチゴール（Goals / Non-Goals / Anti-Goals）

### Goals（達成すること）
- **PC電源オフでの定期自律稼働**: **Antigravity Web（Remote Agents ＋ Cloud Automations）** を用いて、PCの電源が切れていてもスケジュール通りにクラウド上で稼働する（別途の従量課金LLM APIキー不要）。
- **実用マイクロWebツールの継続生産**: 英語圏ユーザー向けの高速で実用的なクライアントサイド完結型Webツール（計算機、変換器、フォーマッター、解析ツール、可視化、シミュレーター、開発・AIワークフロー支援等）を単一の公開ハブサイトへ継続追加する。
- **透明な開発ログ（Provenance）の同時公開**: 各ツールについて「発見した悩み → 選定理由 → AIによる実装と検証内容」をハブサイトとGitHub PR/ログの両方で公開する。
- **フェーズA → フェーズB の段階的自律化**:
  - **フェーズA（初期デフォルト）**: トレンド収集 → 企画・採点 → 実装 → 自動検証 → PR作成 → Cloudflare Pages プレビューURL発行 → SNS告知案作成までを全自動で行う。人間はスマホやPCでプレビューを確認し、**1クリックでMerge** するだけで本番公開される。
  - **フェーズB（安定後）**: GitHubリポジトリ変数 `AUTO_MERGE_ENABLED=true` に切り替えるだけで、独立したCI品質ゲートとスコア基準を満たしたPRを自動マージし、完全無人で本番公開まで完結する。
- **収益化・グロース検証のフックを初期装備**: 当たったツールを早期に特定して収益化へつなげるため、Cloudflare Web Analytics、公式RSSフィード（`/rss.xml`）、スポンサー／支援CTA、フィードバック／機能要望リンク（GitHub Issuesテンプレート等）を最初から組み込む。

### Non-Goals（v1ではやらないこと）
- ツールごとのバックエンドサーバー、データベース、ユーザー認証、サーバー側決済処理。
- Reddit や Hacker News へのボットによる自動投稿（スパム判定による即BANリスクを避けるため、PR本文にコピペ用の告知案を生成する＋公式RSSフィードを自動更新する形にとどめる）。
- 多言語ローカライズ（v1はグローバル英語圏のみ）。
- 分単位のリアルタイムストリーミング監視。
- 生成ツール内からの外部API呼び出しや、ユーザーにAPIキーを入力させるBYOK（Bring Your Own Key）機能。

### Anti-Goals（技術的に動いても失敗とみなす状態）
- **「AIスロップ」の量産**: 中身のないブログ記事、レイアウト崩れや動かないUI、誰も使わない薄っぺらいラッパーを表に出すこと。
- **重複ツールの再生成**: 過去に作成済み・却下済みのツールとほぼ同じものを繰り返し作ること。
- **法務・信用リスク**: 商標侵害、既存有料サービスの丸コピー、ペイウォール記事のスクレイピング、医療・法律・金融に関する断定的アドバイスの提供。
- **運用・安全性の破綻**: `main` ブランチの破壊、複数PRのコンフリクトによる1クリック承認の破綻、フェーズBでのサイレント停止、予期せぬ追加課金の発生。

---

## 3. 制約条件（Constraints）

- **PC電源オフ稼働**: ローカルPCの電源やスリープ状態に一切依存せず実行できること。
- **追加課金なし**: ユーザーの既存 Antigravity 対象プラン（Google AI Pro / Ultra 等）＋ GitHub（パブリックリポジトリ無料枠）＋ Cloudflare Pages 無料枠（帯域無制限・PRプレビューURL自動発行）の範囲内で完結させる。
- **Remote Agents 環境の制約への対応**:
  - ローカルPCにのみ導入されている MCP サーバー、プラグイン、ローカルスキルは Remote Agents 上では利用できない。そのため、ルール（`AGENTS.md`）、スキル（`.agents/skills/`）、実行環境定義（`.agents/environment.json`）、収集・検証スクリプト、永続データ（`data/`）は**すべて GitHub リポジトリ内に同梱**する。
  - Antigravity Web の Cloud Automations は毎回新しい会話（ステートレス）として起動する。過去の制作済みツール、却下トピック、実行履歴の記憶は**すべて Git 内のファイルとして永続化**する。
  - Remote Agents 内部での `gh` CLI 認証には依存しない。Remote Agents は GitHub OAuth 連携を用いたフィーチャーブランチ（`factory/**` / `factory-log/**`）への `git push` までを担当し、PR作成・CI検証・条件付き自動マージは GitHub Actions の組み込み `GITHUB_TOKEN` で実行する。

---

## 4. 検討したアプローチと選定理由（Approaches）

1. **アプローチ①: GitHub Actions ＋ Antigravity Python SDK（`google-antigravity`）＋ Cloudflare Pages / Vercel**
   - **利点**: 1つのCIワークフロー内で収集・開発・予算上限・品質ゲート・自動マージまで厳密にコード制御できる。
   - **欠点**: ヘッドレス実行のために別途従量課金の Gemini API キー（`GEMINI_API_KEY`）が必要になる。
2. **アプローチ②（ユーザー選定）: Antigravity Web（Remote Agents ＋ Cloud Automations）＋ GitHub Actions CI ガードレール ＋ Cloudflare Pages**
   - **利点**: 既存の Antigravity プラン枠内で追加のLLM API課金なしに動かせる。さらにブラウザやスマホから途中経過の確認・指示出しも可能。GitHub Actions を PR作成・品質検証・A→B切替の門番として組み合わせることで、完全無人移行時の安全性も担保できる。
   - **欠点**: Remote Agents 対象プランの契約と、初回のみ Antigravity Web でのリポジトリ接続・`/automation` 設定・権限承認が必要。
3. **アプローチ③: 常駐クラウドVM（VPS / Google Cloud Compute Engine）＋ Antigravity CLI / SDK**
   - **利点**: 実行時間制限がなく、数分おきの常時監視や独自DB連携まで自由度が高い。
   - **欠点**: 月額固定のサーバー費用とOS・セキュリティ保守が発生するため、v1では過剰。

---

## 5. システム設計と確定事項（Architecture & Decisions）

### ユーザー決定事項
- **プロジェクト路線**: 案2（ニッチ課題ハンター × 実用マイクロWebツール量産）。
- **ターゲット市場**: グローバル（英語圏）。
- **自律化ステップ**: フェーズA（1クリック承認で本番公開）→ フェーズB（設定フラグ1つで完全無人公開）。
- **実行基盤**: アプローチ②（Antigravity Web Remote Agents ＋ Cloud Automations、追加課金なし）。
- **前提条件確認済み**: Remote Agents 対象プランの契約および GitHub アカウントを保有済み。

### 設計側で決定した項目（Designer Calls）

#### ① クライアントサイド完全オフライン方針（方針A）
- 追加課金ゼロ、セキュリティ事故ゼロ、そして英語圏（Hacker News / Reddit）で強く好まれる **「100% Private, In-Browser Tools（入力データが一切外部送信されない）」** という明確な価値訴求を確立するため、生成するマイクロツール内での外部通信を全面禁止する。
- **技術的強制**:
  - Cloudflare Pages の `_headers` により厳格な CSP（`connect-src 'self'` 等）を適用する。
  - GitHub Actions CI の静的セキュリティ検査にて、`src/tools/**` 配下の `fetch` / `XMLHttpRequest` / `WebSocket` / `EventSource` / `eval` / `new Function` / 外部スクリプト読込を自動ブロックする（課題ソースへの出典リンク `<a href>` は許可）。

#### ② `package.json` 凍結 ＋ 事前導入ツールボックス
- 自律実行ブランチ（`factory/**`）による `package.json` や lockfile の勝手な改変を CI で全面禁止し、サプライチェーンリスクや依存関係破壊を防止する。
- 代わりに、汎用性の高い主要クライアントライブラリ（例: `lucide-react`, `recharts`, `papaparse`, `js-yaml`, `marked`, `diff`, `zod`, `lz-string` 等）を初期構築時に厳選して事前導入しておく。ツールごとの動的インポート構成にすることで、未使用ライブラリによるバンドル肥大化を防ぐ。

#### ③ コンフリクトゼロのファイル単位ステート管理（共有JSON廃止）
- 複数の `factory/*` PR が同時に開いている状態で PR #1 をマージすると、共有ファイル（`data/registry.json` や `data/rejected.json`）を編集する方式では PR #2・#3 に Git コンフリクトが発生し、フェーズAのスマホ1クリックMergeやフェーズBの自動Mergeが壊れる。
- これを構造的に防ぐため、共有ミュータブルファイルを廃止し、**完全追記・ファイル分離型**とする：
  - **新ツールPR（ブランチ `factory/YYYY-MM-DD-<slug>`）**: 変更許可範囲を `src/tools/<slug>/**`、`data/tools/<slug>.json`、`public/previews/<slug>/**` のみに厳格限定する。
  - **ビルド時インデックス生成**: ポータルの一覧・検索インデックス・`dist/registry.json`・`/rss.xml` は、ビルド時に `data/tools/*.json` を走査して自動生成する。ツールごとのルーティングも動的ローダー（`import.meta.glob` / `src/pages/tools/[slug].astro`）で解決し、共有ルーティングファイルへの追記を不要にする。
  - **スキップ／却下ログの永続化（ブランチ `factory-log/YYYY-MM-DD`）**: 基準スコア未達や上限超過でツール制作を見送った実行でも記憶を失わないよう、`data/rejected/YYYY-MM-DD-<slug>.json` および `data/runs/YYYY-MM-DD.json` のみを書き出して専用ブランチへ push する。CI はパス許可リストとJSONスキーマを検証した上で（フェーズAであっても）自動マージし、翌日以降の重複検討を防ぐ。

#### ④ 2段階スコアリング ＋ フェーズB停止防止ルール（75〜84デッドゾーンの解消）
Remote Agent の自己採点だけで完全無人マージを行わず、また中間スコアのPRが滞留してオープンPR上限に引っかかり工場がサイレント停止する問題を構造的に解消する。

```
[Cloud Automation 毎日06:00 UTC起動]
   ├─ オープン中の ready-for-review PR が 3件以上 → ログ記録のみ行い終了
   ├─ トレンド収集 (HN / Reddit / GitHub / Web検索) & 過去ツール/却下ログと重複除外
   ├─ 企画採点 (ideation_score 0〜100)
   │     └─ 75未満 → data/rejected/ & data/runs/ を factory-log/* へpush (CIで自動マージ)
   └─ 75以上 → factory/YYYY-MM-DD-<slug> で実装・ローカル検証 → git push
                   ↓
[GitHub Actions: .github/workflows/factory-pr.yml]
   ├─ ハードゲート (パス許可 / スキーマ＆重複 / 静的セキュリティ / typecheck / build / Playwright基本動作)
   ├─ 独立自動採点: ci_quality_score (0〜100)
   ├─ PR自動作成 (Cloudflare Pages プレビューURL ＋ 出典ログ ＋ SNS告知案を添付)
   └─ A → B 分岐 (AUTO_MERGE_ENABLED)
         ├─ false (フェーズA): ready-for-review ラベル付与 → 人間が1クリックでMerge
         └─ true  (フェーズB):
               ├─ ハードゲート合格 ＆ ideation_score >= 80 ＆ ci_quality_score >= 85 → 自動Squash Merge
               ├─ ハードゲート合格だが中間帯 (ideation 75〜79 または ci_quality 70〜84)
               │     → needs-human-review ラベル付与 (上限3件カウントから除外・7日放置で自動Close＋ログ記録)
               └─ ハードゲート不合格 または ci_quality_score < 70 → ci-failed ラベル付与 (マージ不可)
```

- **`ideation_score`（100点満点・Remote Agent による企画採点）**:
  - 実在の悩み（25点）／ブラウザ完結適性（20点）／独自性（20点）／共有性・SEO需要（20点）／収益ポテンシャル（15点）。
  - `>= 75` でツール実装へ進む。
- **`ci_quality_score`（100点満点・GitHub Actions CI による決定論的採点）**:
  - **ハードゲート（必須合格）**: パス許可リスト違反なし、JSONスキーマ＆スラッグ/タイトル重複なし、静的セキュリティ検査合格、`typecheck` / `build` 成功、Playwright によるコンソール・ランタイムエラー0件、非空DOM描画、基本インタラクション成功。
  - **品質加点（100点）**: `axe-core` アクセシビリティ（30点）、PC/モバイル横スクロール崩れなし（20点）、ツールチャンクサイズ予算内（20点）、ワンクリックサンプル＆出力状態変化の確認（15点）、SEOメタデータ・出典ログ完備（15点）。

#### ⑤ 技術スタック・構成・運用仕様
- **リポジトリ配置（初期構築）**: `C:\Users\izawa\.gemini\antigravity\scratch\trend-tool-factory`
- **Webスタック**: Astro ＋ React ＋ TypeScript ＋ Tailwind CSS（SSGハブ ＋ ツール単位のReactアイランド）。
- **ホスティング**: Cloudflare Pages（無料枠・帯域無制限・PRプレビュー自動発行・Web Analytics）。
- **実行頻度**: 1日1回（例: 毎日 `06:00 UTC` = 日本時間 15:00）の Cloud Automation、1回の実行につき最大1本のツールPR。
- **無料公開トレンド収集源（`scripts/collect-trends.mjs`）**:
  - Hacker News 公式 Firebase API（Top / Ask HN / Show HN）
  - Reddit 公開 JSON フィード（`r/webdev`, `r/SideProject`, `r/productivity`, `r/LocalLLaMA`, `r/excel`, `r/selfhosted` 等。レート制限時は Remote Agent の標準 Web 検索へフォールバック）
  - GitHub Search API（急上昇中のリポジトリ・課題Issue）
  - Remote Agent 標準の Web 検索による補足調査
- **リポジトリ同梱アセット一式**:
  - `.agents/environment.json`: Node.js LTS、`npm`、Playwright Chromium のセットアップ定義
  - `AGENTS.md`: クライアント完結原則、1クリックサンプル必須、レスポンシブUI、商標・法務・医療・金融NGルール、変更許可パス規範
  - `.agents/skills/factory-cycle/SKILL.md`: 1回分の自律サイクル手順（同期 → 上限確認 → 収集＆重複除外 → 企画採点 → 実装 → 検証 → push）
  - `scripts/collect-trends.mjs`, `scripts/verify-tool.mjs`, `scripts/ci-validate.mjs`
  - `.github/workflows/factory-pr.yml`（PR生成・CI検査・自動採点・A→B分岐・`factory-log/*` 自動取り込み）
  - `.github/workflows/factory-cleanup.yml`（`needs-human-review` PRの7日経過自動クローズ＆ログ化）
  - **シードツール第1号**: 初期デプロイと同時にポータルを実用状態で公開し、ビルド・Playwright検証・プレビューの全パイプラインを事前疎通確認するための最初の1本。

---

## 6. 実装者（Builder）に委ねる領域（What's Left to the Builder）

- 具体的なビジュアルデザインシステム、配色パレット、タイポグラフィ、ポータル全体のレイアウト設計（実装時に `ui-ux-pro-max` / `hallmark` の基準に従って設計）。
- Astro の動的ローダー（`src/pages/tools/[slug].astro` 等）によるツール自動登録と `/rss.xml`・`dist/registry.json` 生成の具体実装。
- Playwright ＋ `axe-core` 検証スクリプト（`scripts/verify-tool.mjs`）、JSONスキーマ・静的セキュリティ・パス許可リスト検証スクリプト（`scripts/ci-validate.mjs`）の具体実装と単体テスト。
- 初回セットアップ手順書（`SETUP.md`）の作成：GitHub リポジトリ作成とブランチ保護・`AUTO_MERGE_ENABLED` 変数設定、Cloudflare Pages 接続、Antigravity Web でのリポジトリ連携・`/env-setup`・`/automation` 作成および初回権限記録の手順。
- シードツール第1号の具体的な題材選定と実装。
