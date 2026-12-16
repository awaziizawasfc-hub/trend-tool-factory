# Trend Tool Factory セットアップ & 運用ガイド (`SETUP.md`)

本ドキュメントは、ローカルで構築済みの `trend-tool-factory` を **GitHub + Cloudflare Pages + Antigravity Web（Remote Agents / Cloud Automations）** に接続し、**フェーズA（スマホ1クリックMerge運用）** から **フェーズB（完全無人公開）** まで立ち上げるための手順書です。

---

## 0. 事前確認（リポジトリ設定のカスタマイズ）

公開前に、リポジトリ内のプレースホルダー（`OWNER` や仮ドメイン）をご自身の環境に合わせて更新しておくとスムーズです。

1. `src/config/site.ts`:
   - `siteUrl`: Cloudflare Pages 公開後の URL（例: `https://trend-tool-factory.pages.dev` または独自ドメイン）
   - `githubRepoUrl`: ご自身の GitHub リポジトリ URL（例: `https://github.com/<YOUR_USER>/trend-tool-factory`）
   - `sponsorUrl`: GitHub Sponsors 等の支援リンク
   - `feedbackUrl`: `https://github.com/<YOUR_USER>/trend-tool-factory/issues/new`
2. `scripts/collect-trends.mjs`:
   - `USER_AGENT` 内の `OWNER/trend-tool-factory` をご自身のリポジトリ名へ変更（推奨）

---

## 1. GitHub リポジトリ作成 & `main` マージ・Push

1. GitHub で新しい **Public リポジトリ**（例: `trend-tool-factory`）を作成します。
   - *Public 推奨理由*: GitHub Actions の無料枠が無制限になり、さらに Antigravity Remote Agents が認証不要の公開 GitHub REST API でオープン PR 上限を確認できます。
2. ローカルの作業ブランチの内容を `main` に統合し、GitHub へ Push します：

```bash
git checkout main
# 作業ブランチがある場合: git merge feat/autonomous-tool-factory
git remote add origin https://github.com/<YOUR_USER>/trend-tool-factory.git
git push -u origin main
```

---

## 2. GitHub Actions 権限・ブランチ保護・`AUTO_MERGE_ENABLED` 設定

GitHub リポジトリの **Settings** から以下を順番に設定します。

### 2-1. Actions の PR 作成・自動マージ権限
1. **Settings -> Actions -> General** を開く。
2. **Workflow permissions** で **`Read and write permissions`** を選択する。
3. **`Allow GitHub Actions to create and approve pull requests`** にチェックを入れる。
4. **Save** をクリックする。

### 2-2. Repository Variable（フェーズA 初期設定）
1. **Settings -> Secrets and variables -> Actions** -> **Variables** タブを開く。
2. **New repository variable** をクリックして以下を登録する：
   - **Name**: `AUTO_MERGE_ENABLED`
   - **Value**: `false`

> `AUTO_MERGE_ENABLED=false` が **フェーズA（初期デフォルト）** です。ツール PR はすべて `ready-for-review` ラベルで止まり、人間の確認後に 1クリックでマージします。なお、記録用ブランチ `factory-log/**` はフェーズAでも全ハードゲート通過後に自動マージされます。

### 2-3. `main` ブランチ保護ルール（重要）
**Settings -> Branches**（または **Settings -> Rules -> Rulesets**）で `main` ブランチを保護します：
- **推奨設定**:
  - `Allow force pushes` を無効化（履歴破壊防止）
  - `Restrict deletions` を有効化
  - `Require a pull request before merging` を有効にする場合：
    - **重要**: `Require approvals`（人間による事前承認数）を `1` 以上にすると、`factory-log/**` の自動マージおよび将来のフェーズB自動マージ（`GITHUB_TOKEN` による `pulls.merge`）が GitHub API 側で拒否されます。
    - そのため、**Required approvals は `0`（または Ruleset の Bypass list で自動化を阻害しない構成）** にして運用してください。品質担保は `.github/workflows/factory-pr.yml` のハードゲートが担当します。

---

## 3. Cloudflare Pages 連携（無料枠・PRプレビュー・Web Analytics）

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) にログインし、**Workers & Pages -> Create -> Pages -> Connect to Git** を開く。
2. 先ほど作成した GitHub リポジトリ（`trend-tool-factory`）を選択する。
3. ビルド設定を以下の通り入力して保存・デプロイする：
   - **Production branch**: `main`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variables**（Node 24 LTS を明示する場合）: `NODE_VERSION` = `24`
4. デプロイ完了後、`https://<project>.pages.dev` でシードツール第1号（`cron-human-lab`）を含むポータルが公開されます。
5. 以後、`factory/**` ブランチの PR が作成されるたびに Cloudflare Pages が自動で **PR プレビューURL** を生成し、PR の Checks / Deployments からスマホでも実機確認できるようになります。

### （任意）Cloudflare Web Analytics を有効化する場合の CSP 注意事項
`src/layouts/BaseLayout.astro` には `SITE_CONFIG.cfWebAnalyticsToken` が設定されている場合に Cloudflare Web Analytics のビーコンを読み込むスロットが用意されています。

> **注意 (`public/_headers`)**: 本リポジトリの `public/_headers` はセキュリティと完全オフライン保証のため、既定で `script-src 'self' 'unsafe-inline'` と `connect-src 'self'` を強制しています。`cfWebAnalyticsToken` を設定して Web Analytics を有効にする場合のみ、`public/_headers` の `Content-Security-Policy` を以下のように拡張してください：
> - `script-src`: `https://static.cloudflareinsights.com` を追記
> - `connect-src`: `https://cloudflareinsights.com` を追記

---

## 4. Antigravity Web（Remote Agents）接続 & 毎日 `/automation` 設定

PCの電源オフ状態でも毎日自律稼働させるため、Antigravity Web の **Remote Agents** と **Cloud Automations** を設定します。

### 4-1. リポジトリ接続と `/env-setup` 確認
1. [Antigravity Web](https://antigravity.google) を開き、**GitHub OAuth** で GitHub アカウントを連携して `trend-tool-factory` リポジトリを接続する。
2. リモートチャットで `trend-tool-factory` を開いた状態で **`/env-setup`** コマンドを実行する。
3. リポジトリ同梱の `.agents/environment.json` が読み込まれ、**Node 24 LTS（`>=22.23.4`）確認 → `npm ci` → `npx playwright install chromium`** がエラーなく完了することを確認する。

### 4-2. Remote Agent 権限設定（`unsandboxed(git push)`）
Remote Agents はブランチ作成後に GitHub へ `git push` する必要があるため（`gh` CLI 認証は不要）、無人実行で権限待ち停止しないように設定します：
1. Antigravity Web の **Settings -> General -> Permissions -> Remote**（または CLI の `/config -> Remote Agent`）を開く。
2. コマンド権限ルールに **`unsandboxed(git push)`** を許可ルールとして追加する（または初回テスト実行時の確認プロンプトで許可・記録する）。

### 4-3. 初回テスト実行（権限記録 & パイプライン疎通）
定期スケジュールを登録する前に、リモートチャットで手動1回だけ以下を指示して動作確認と初回権限記録を行います：
- `Read AGENTS.md and .agents/skills/factory-cycle/SKILL.md, then run one full factory-cycle.`
- GitHub 側に `factory/YYYY-MM-DD-<slug>`（または `factory-log/YYYY-MM-DD`）が push され、`.github/workflows/factory-pr.yml` が自動起動して PR と Cloudflare Pages プレビューURL が生成されることを確認します。

### 4-4. 毎日の `/automation` 作成（`CRON_TZ=`）
1. Antigravity Web のチャットで **`/automation`** を実行する。
2. スケジュールを毎日1回に設定する（例：UTC 06:00 = 日本時間 15:00 の場合）：
   - `CRON_TZ=UTC 0 6 * * *`
   - （日本時間基準で指定する場合は `CRON_TZ=Asia/Tokyo 0 15 * * *`）
3. 自動実行プロンプトとして以下をそのままコピー＆ペーストして保存する：

```text
Follow AGENTS.md and .agents/skills/factory-cycle/SKILL.md strictly to execute one daily factory-cycle.

Summary of required steps:
1. Sync main (`git checkout main && git pull origin main`).
2. Check open `ready-for-review` PR count via the public GitHub REST API (exclude `needs-human-review`). If >= 3, log `status: "skipped"` (`reason: "open-pr-cap-reached"`) to `data/runs/YYYY-MM-DD.json` on `factory-log/YYYY-MM-DD`, validate with `npx tsx scripts/ci-validate.mjs`, commit, and `git push origin factory-log/YYYY-MM-DD`.
3. Otherwise run `npx tsx scripts/collect-trends.mjs --out .tmp/trend-candidates.json` (supplement with web search if needed), deduplicate against `data/tools/*.json` and `data/rejected/*.json`, and score the top 5 candidates on the 100-point rubric.
4. If top ideation_score < 75, log rejected topic + run log on `factory-log/YYYY-MM-DD`, validate with `npx tsx scripts/ci-validate.mjs`, commit, and push.
5. Otherwise create `factory/YYYY-MM-DD-<slug>`, implement one 100% client-side English micro-tool in `src/tools/<slug>/index.tsx` and metadata in `data/tools/<slug>.json`, run `npm test`, `npm run typecheck`, `npm run build`, `npx tsx scripts/verify-tool.mjs <slug> --out .tmp/<slug>-verify.json`, and `npx tsx scripts/ci-validate.mjs`, fix until all hard gates pass (target score >= 85), clean `.tmp/`, commit ONLY allowed files, and `git push`.
```

---

## 5. フェーズA（1クリック承認）→ フェーズB（完全無人公開）への切り替え

### フェーズA の日常運用（`AUTO_MERGE_ENABLED=false`）
1. 毎日定刻に Antigravity Cloud Automation が稼働し、新ツールを `factory/YYYY-MM-DD-<slug>` へ push します。
2. `.github/workflows/factory-pr.yml` が独立 CI 検証（パス許可・JSONスキーマ・静的セキュリティ・typecheck・build・Playwright + axe-core）を実行し、PR に `ready-for-review` ラベルを付与します。
3. スマホまたは PC で PR を開き、以下を確認します：
   - `ideation_score` および `ci_quality_score`
   - Cloudflare Pages プレビューURL（実機での見た目・操作性）
   - `launch_drafts`（X / Hacker News / Reddit 告知用コピペ下書き）
4. 問題なければ GitHub の **Squash and merge** を 1クリックするだけで、`main` に反映され Cloudflare Pages が自動デプロイします。

### フェーズB への切り替え条件と手順（`AUTO_MERGE_ENABLED=true`）
フェーズAで **5〜10本ほど連続して問題なく CI とプレビューを通過** し、運用が安定したら完全無人モードへ切り替えられます。

1. GitHub リポジトリの **Settings -> Secrets and variables -> Actions -> Variables** を開く。
2. `AUTO_MERGE_ENABLED` の値を `false` から **`true`** に編集して保存する。

### フェーズB 稼働時の自動ルール
- **自動公開 (`auto-merge`)**: ハードゲート全合格 ＆ `ideation_score >= 80` ＆ `ci_quality_score >= 85` → GitHub Actions が自動で Squash Merge ＆ ブランチ削除（Cloudflare Pages が自動で本番更新）。
- **中間帯保留 (`needs-human-review`)**: ハードゲート合格だが `ideation_score` 75〜79 または `ci_quality_score` 70〜84 → 自動マージせず `needs-human-review` ラベルを付与（3件上限カウントから除外。7日間未レビューの場合は `.github/workflows/factory-cleanup.yml` が理由コメントを付けて自動クローズ）。
- **失敗隔離 (`ci-failed`)**: ハードゲート不合格 または `ci_quality_score < 70` → `ci-failed` ラベル付与 ＋ 失敗詳細を PR にコメントして停止。

> **即座のロールバック**: 品質傾向を見直したくなった場合は、`AUTO_MERGE_ENABLED` を `false` に戻すだけで即座にフェーズA（手動 1クリックMerge）へ戻せます。
