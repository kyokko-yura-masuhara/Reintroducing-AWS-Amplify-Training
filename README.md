# Reintroducing AWS Amplify (Gen 3) 調査まとめ

2026/11/30 の AWS re:Invent 2026 で発表された、再設計された AWS Amplify(開発者ガイド上の呼称は **Amplify Gen 3**)について、従来の Amplify Gen 2 との違いを調べてまとめたものです。

- 調査日: 2026/12/02
- 情報源は末尾の「参考情報」に記載しています。Gen 2 側の記述は、公式ドキュメントと Gen 2 の一般的な構成(`amplify/` ディレクトリ、`ampx` CLI など)に基づきます。
- 「⚠️ 要確認」は、一次情報だけでは断定できない点です。

## 1. 一言でいうと

Gen 2 は「TypeScript で書いたコードから AWS のインフラ(Cognito / AppSync / DynamoDB など)を自動構築する」フレームワークでした。Gen 3 は方針が変わり、**ホスティング・PostgreSQL・認証・データ API を 1 つのマネージドサービスとして提供し、1 コマンドまたは Git push でデプロイする**形になっています。AI コーディングエージェント(Kiro、Claude Code、Codex、Cursor)から操作されることを前提に設計されています。

既存の Amplify アプリとバックエンドは、コード変更なしで従来どおり動作・デプロイできると AWS は説明しています。

## 2. Gen 2 と Gen 3 の比較

| 観点 | Gen 2 | Gen 3 |
| --- | --- | --- |
| 基本思想 | TypeScript でバックエンドを定義し、CDK ベースでインフラを生成 | マネージドサービスとして一式を提供。インフラ定義を書かない |
| バックエンド定義 | `amplify/backend.ts`、`amplify/auth/resource.ts`、`amplify/data/resource.ts` など | SQL マイグレーション(`migrations/`)と `amplify.jsonc` |
| データベース | DynamoDB(AppSync + `a.model()` で定義) | サーバーレス PostgreSQL(標準 PostgreSQL。psql、Prisma、Drizzle が使える) |
| データ API | AppSync(GraphQL)を自動生成 | PostgREST 互換の REST API をスキーマから自動生成 |
| 認可 | `a.allow.owner()` などのスキーマ内ルール | PostgreSQL の行レベルセキュリティ(RLS)。`auth.uid()` でユーザーを判定 |
| 認証 | Amazon Cognito(`defineAuth`) | Better Auth(OSS)をマネージドで提供。ログインページ付き。既存の Cognito ユーザープールもプロバイダーとして接続可能 |
| CLI | `npx ampx sandbox`、`npx ampx pipeline-deploy` など | `aws amplifygen3 ...`(AWS CLI のサブコマンド) |
| ローカル開発 | クラウド上のサンドボックス環境 | Docker(または Finch)でバックエンドをローカル実行(`local run`) |
| ビルド設定 | `amplify.yml` | フレームワークを自動検出(18 種)。設定は `amplify.jsonc` |
| 環境 | ブランチ単位のデプロイ | `preview` と `production` が最初から用意される。追加で最大 10 環境 |
| プレビュー | ブランチ/PR プレビュー | PR ごとにプレビュー。環境ごとに専用 DB ブランチを持ち、本番データはコピーされない |
| ロールバック | 再デプロイ中心 | 1 ステップでロールバック(デプロイは不変スナップショット) |
| 料金 | 利用した AWS リソースの従量課金 | 月額プラン(Basic $0 / Pro $20 / Pro Plus $45)。席数課金なし |
| AI エージェント対応 | 汎用 | 専用スキル(Agent Toolkit for AWS)と構造化 CLI 出力を提供 |

## 3. デプロイの変化

### Gen 2

- Git リポジトリを接続し、`amplify.yml` でビルドを定義してデプロイする。
- バックエンドは CloudFormation スタックとして生成される。
- 開発中は `npx ampx sandbox` で個人用のクラウド環境を作る。

### Gen 3

1 コマンドでアプリを作り、デプロイできます。

```bash
# 前提: Node.js 22.12 以上、npm 10 以上、最新の AWS CLI v2、AWS 認証情報
aws amplifygen3 create --name my-app   # amplify.jsonc を生成
aws amplifygen3 deploy                 # preview 環境へデプロイ
aws amplifygen3 deploy --env production  # 本番へデプロイ
```

- GitHub.com / GitLab.com への push で自動デプロイもできます。Bitbucket などは未対応です。
- フロントエンドとバックエンドを同時にデプロイし、**DB の変更は新バージョンが公開される前に適用**されます。
- マイグレーションが失敗した場合は、ロールバックされて直前の正常なバージョンが配信され続けます。
- Next.js、Nuxt、Astro、SvelteKit は専用アダプターで SSR に対応します。
- 全アプリに AWS WAF のマネージドルールと AWS Shield Standard が追加費用なしで付きます。
- 日常の操作は同じコマンドで行えます。

```bash
aws amplifygen3 logs get         # ランタイムログ
aws amplifygen3 env create --name staging
aws amplifygen3 var set KEY value  # 環境変数・シークレット
aws amplifygen3 domain add www.example.com --env production
```

## 4. コードの書き方の変化

### Gen 2: TypeScript でバックエンドを定義

```ts
// amplify/data/resource.ts(Gen 2 の一般的な書き方)
import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

const schema = a.schema({
  Todo: a.model({ content: a.string() }).authorization((allow) => [allow.owner()]),
});
export type Schema = ClientSchema<typeof schema>;
export const data = defineData({ schema });
```

### Gen 3: SQL マイグレーションでテーブルと権限を定義

バックエンドの追加とローカル実行、テーブル作成は次のコマンドで行います。

```bash
aws amplifygen3 local backend add                      # backend を有効化し migrations/ を作成
aws amplifygen3 local migration create --description "create notes"
aws amplifygen3 local migration apply
aws amplifygen3 local run                              # Docker 上でバックエンドとアプリを起動
```

マイグレーションにはテーブル、権限(grant)、RLS ポリシーを SQL で書きます。以下は仕組みを示すための概念的な例で、公式のサンプルではありません。

```sql
create table notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  body text not null
);
alter table notes enable row level security;
create policy "own notes" on notes
  using (user_id = auth.uid());
```

- 新しいテーブルは、権限を付与するまで API に公開されません(デフォルトで非公開)。
- テーブルやカラムを追加すると、次のデプロイ後に API へ反映されます。エンドポイントを書く必要はありません。
- ブラウザ用の publishable key でできる操作は、RLS ポリシーが許可する範囲に限られます。
- サーバー側で全ユーザーのデータを扱う場合は AWS IAM 認証を使います。長期有効なシークレットキーは不要です。
- `aws amplifygen3` のコマンドで DB から TypeScript の型を生成できます。

### コミットするファイル

| ファイル | コミット |
| --- | --- |
| `amplify.jsonc` | する(ビルド設定。環境変数・シークレットは入れない) |
| `migrations/` | する(バックエンドがある場合) |
| `.amplify/`、`.secrets/`、`amplify.local.json` | しない(`.gitignore` に自動追加される) |

## 5. 連携の変化

- **AWS サービス連携(Integrations)**: S3 などを接続すると、Amplify が必要最小限の権限を付与し、接続情報を環境変数として渡します。IAM ポリシーを自分で書く必要はありません。環境ごとに別のバケットを指定できます。
- **カスタム連携**: 他の AWS サービスやサードパーティ製品の API キーをシークレットとして保存できます。値は CLI の出力やダウンロードに現れません。
- **AI エージェント連携**: Agent Toolkit for AWS でスキルを入れると、エージェントがデプロイ、バックエンド追加、ログ確認、ロールバックを実行できます。

```bash
aws agent-toolkit add-skill --skill-name aws-amplify
```

- CLI の出力は構造化されており、エラーには原因となったポリシー、カラム、制約の名前が含まれます。
- 次の操作は、エージェントがユーザーの明示的な承認を待つようにスキルで定められています。
  - 本番へのデプロイ
  - アプリやバックエンドの削除
  - 環境のアクセス制御の無効化
  - Git リポジトリの切断
  - 本番ユーザーの変更
  - publishable key の失効
- 課金の上限(overage cap)を設定でき、エージェントが何をデプロイしても請求を制限できます。

## 6. 提供状況と料金

- 対応リージョン(9): バージニア北部、オハイオ、オレゴン、アイルランド、ロンドン、ストックホルム、ムンバイ、シドニー、東京
- Basic プラン($0/月)は期間制限なしで、アプリ 25 個とバックエンド 2 個まで。クレジットカード不要。
- Pro は $20/月、Pro Plus は $45/月。ホスティングとバックエンドはチーム全員が席数課金なしで使えます。
- Basic はリソースを使い切ると、次の請求サイクルまで一時停止します。Pro / Pro Plus の超過利用は既定でオフです。有効にして上限を設定できます。
- Enterprise プランは「coming soon」です(SOC、ISO、PCI DSS、HIPAA、FedRAMP 対応予定)。
- S3 や Bedrock など、アプリが使う他の AWS サービスは別途課金されます。

## 7. 注意点・未確認事項

- ⚠️ 要確認: Gen 2 から Gen 3 への移行ツールや手順は、今回の調査範囲では確認できませんでした。AWS の説明は「既存アプリは変更なしで動き続ける」までです。
- ⚠️ 要確認: Gen 3 は DynamoDB / AppSync / Cognito を前提とした Gen 2 の `defineData` / `defineAuth` とは別のモデルです。Gen 2 のコードをそのまま Gen 3 に流用することはできないと考えられます。
- ⚠️ 要確認: 「Gen 3」という名称は開発者ガイドの CLI(`amplifygen3`)で使われています。AWS のお知らせ記事の見出しは「Reintroducing AWS Amplify」です。
- バックエンドは 1 アプリにつき 1 つです。
- 本リポジトリ名の "Reintroducing" は、AWS の発表タイトルに合わせたものです。

## 参考情報

- [Reintroducing AWS Amplify for web apps that go live in under a minute(AWS What's New)](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)
- [AWS Amplify features](https://aws.amazon.com/amplify/features/)
- [Deploy with AI coding agents(Amplify 開発者ガイド)](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md)
- [AWS Redesigns Amplify Around AI Coding Agents and Managed Backends(Unite.AI)](https://www.unite.ai/aws-redesigns-amplify-around-ai-coding-agents-and-managed-backends/)
- [Fullstack TypeScript: Reintroducing AWS Amplify(Gen 2 GA、2024)](https://aws.amazon.com/blogs/mobile/amplify-gen2-ga/)
- [AWS Amplify Gen 2 Documentation](https://docs.amplify.aws/nextjs/how-amplify-works/concepts/)

※ 本文は上記の情報を要約・言い換えたものです(Content was rephrased for compliance with licensing restrictions)。

---

## 検証用アプリ(Amplify Gen 2 対応テトリス)

このブランチ(`Amplify-Gen2`)には、Gen 2 構成の React 製テトリスが入っています。

```bash
npm install
npm run dev          # ローカルで遊ぶ(バックエンドなしでも動作)
npm test             # ゲームロジックのテスト
npx ampx sandbox     # Gen 2 のサンドボックスを作成。amplify_outputs.json が生成され、ログインとスコア保存が有効になる
```

- `amplify/auth/resource.ts`: メールアドレスでのログイン(Cognito)
- `amplify/data/resource.ts`: `Score` モデル(本人が読み書き、ログイン済みユーザー全員がランキングを参照)
- `src/tetris.ts`: ゲームロジック。`src/App.tsx`: 画面
- `amplify.yml`: Amplify Hosting 用のビルド設定(Gen 2 の標準形)
