# Amplify Gen 2 / Gen 3 検証 TIPS

同じ React(Vite)製テトリスを、従来の Amplify Hosting(Gen 2 世代)と新しい Amplify(Gen 3)の両方で公開し、違いを確かめた記録です。

- 検証日: 2026/12/02
- リージョン: 東京(`ap-northeast-1`)
- 対象はフロントエンドの Hosting だけです。バックエンド(DB や認証)は試していません。

## 検証環境

| | Gen 2(Amplify Hosting) | Gen 3 |
| --- | --- | --- |
| ブランチ | `Amplify-Gen2` | `Amplify-Gen3` |
| アプリ | `Reintroducing-AWS-Amplify-Training-Gen2`(`d1xxoj3co00hg3`) | `reintroducing-aws-amplify-training-gen3` |
| URL | https://amplify-gen2.d1xxoj3co00hg3.amplifyapp.com | https://reintroducing-aws-amplify-training-gen3.amplify.app |
| アプリの作成 | コンソール(Git 接続) | コンソール(Git 接続) |
| 管理用 CLI | `aws amplify ...` | `aws amplifygen3 ...` |

2 つのブランチのアプリのコードは同じです。違いは、Gen 3 側にだけ `amplify.jsonc` がある点です。

## 1. 同じコードはそのまま Gen 3 で動く

Gen 2 用に作ったブランチを、そのまま Gen 3 に接続しても、ビルドと公開ができました。コードの変更は不要でした。

## 2. ビルド設定ファイルが違う

| | Gen 2 | Gen 3 |
| --- | --- | --- |
| ファイル | `amplify.yml` | `amplify.jsonc` |
| ファイルがない場合 | コンソールの設定を使う | フレームワークを自動検出する(Vite なら `npm ci` → `npm run build` → `dist`) |
| ルーティング設定 | ファイルでは書けない(コンソールまたは API) | 同じファイルに `routes` や `spa_fallback` を書ける |

- Gen 3 は `amplify.yml` を読みませんでした。Node.js を 22 に固定するために `amplify.yml` に書いた `nvm` の行は、Gen 3 のビルドに出てきません。今回は自動で選ばれた Node.js でビルドできました。
- `aws amplifygen3 deploy` を実行すると、`amplify.jsonc` がないフォルダーではファイルが自動で作られます。中身はアプリ名とビルド設定です。
- `amplify.jsonc` は Gen 3 専用なので、`Amplify-Gen2` ブランチには入れていません。

## 3. Gen 3 はコミット前に preview で確認できる

`aws amplifygen3 deploy` は Git を通さず、手元のフォルダーをアップロードして Amplify 上でビルドします。デプロイ先は指定しなければ `preview` です。コミットや push をしなくても、変更を preview の URL で確認でき、production には影響しません。

```bash
aws amplifygen3 deploy --app reintroducing-aws-amplify-training-gen3   # preview へ
```

- **`--app` を必ず付けること。** `amplify.jsonc` がなく `--app` もないと、`package.json` の名前がアプリ名になり、別のアプリが新しく作られます(確認のプロンプトは出ます)。
- Git 接続したアプリでも、CLI からのデプロイは問題なくできました。
- Git 接続のデプロイは production に入ります。preview に入るのは CLI からのデプロイです。
- Gen 2 で同じことをするには、確認用のブランチを作って push する必要があります。

## 4. 反映までの速さ

| 操作 | Gen 2 | Gen 3 |
| --- | --- | --- |
| Git push から公開まで | ビルドジョブだけで約 2 分 18 秒(13:22:30 → 13:24:47) | 約 20 秒 |
| CLI から preview へ | なし | 約 9 秒(ビルド 約 4 秒) |
| ルーティング設定の変更 | ルール更新から約 40 秒 | `amplify.jsonc` の push から約 44 秒 |

- Gen 3 の時間は、5 秒おきに公開 URL を確認して計りました。実際は少し早い可能性があります。
- Gen 2 は、ジョブの開始から終了までの時間です。push からジョブ開始までの時間は計っていません。
- 小さな静的サイトでの値です。依存パッケージが多いアプリや SSR のアプリでは、もっと時間がかかります。

## 5. SPA のリロードで 404 になる問題(フォールバック)

React Router などでブラウザ側の画面遷移をすると、`/play` のような URL でリロードしたときに、サーバーにそのファイルがないため 404 になります。

### 設定前の挙動

| | Gen 2 | Gen 3 |
| --- | --- | --- |
| `/play` をリロード | `301` で `/play/` へ移動し、ステータス `404` のまま `index.html` が返る | `404` |
| 画面 | 表示される(URL の末尾に `/` が付く) | 表示されない |

- Gen 2 のアプリには、コンソールで作成した時点で既定のルール `/<*>` → `/index.html`(`404-200`)が入っていました。そのため、画面は出ますが、ステータスは 404 です。

### 修正方法

**Gen 2**: アプリの「書き換えとリダイレクト」に、SPA 用のルールを先頭に追加します。設定はアプリ側に保存され、リポジトリには残りません。

```json
[
  {
    "source": "</^[^.]+$|\\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>",
    "target": "/index.html",
    "status": "200"
  },
  { "source": "/<*>", "target": "/index.html", "status": "404-200" }
]
```

```bash
aws amplify update-app --app-id <アプリID> --custom-rules file://rules.json
```

`update-app --custom-rules` は、ルールの一覧をまるごと置き換えます。既存のルールも含めて指定してください。

**Gen 3**: `amplify.jsonc` に 1 行追加して push します。設定はコードと一緒に Git で管理できます。

```jsonc
{
  "name": "reintroducing-aws-amplify-training-gen3",
  "spa_fallback": "/index.html"
}
```

### 修正後

どちらも `/`、`/play`、`/how-to` が `200` になりました。存在しないファイル(`/assets/missing.js`)は、どちらも `404` のままです。

### 注意: ローカルでは気づけない

`npm run dev` や `vite preview` には SPA フォールバックが標準で入っているので、手元ではどのパスも 200 になります。404 はデプロイして初めて出ます。

## 6. Gen 3 のキャッシュ

Gen 3 の HTML と JS には、`cache-control: public, max-age=3, s-maxage=31536000, stale-while-revalidate=31536000` が付いていました。

- ブラウザのキャッシュは 3 秒だけです。デプロイ後に普通にリロードすれば、新しい版が表示されます。
- CDN 側は長くキャッシュしますが、デプロイのたびに切り替わります。
- 開いたままのページが自動で更新される仕組みはありません。

Gen 2 のキャッシュヘッダーは確認していません。

## 7. Gen 2 でバックエンドを使うと CDK のブートストラップが必要

- Gen 2 でバックエンド(`amplify/` フォルダー、`npx ampx pipeline-deploy`)を入れると、デプロイの前に CDK のブートストラップ(`CDKToolkit` スタック)が必要になります。
- Hosting だけなら不要です。`amplify/` フォルダーと `amplify.yml` の `backend` フェーズを外せば、ブートストラップは走りません。
- 今回、IAM ユーザーに `iam:PutRolePolicy` の権限がない状態でブートストラップが走り、`CDKToolkit` が `UPDATE_ROLLBACK_FAILED` で止まりました。エラーは `Error updating stack: UPDATE_ROLLBACK_IN_PROGRESS The following resource(s) failed to update: [DeploymentActionRole].` です。
- `CDKToolkit` はリージョン内で共有されるスタックなので、壊れると同じアカウントの他の CDK や Gen 2 のデプロイにも影響します。
- Gen 3 の Hosting では CDK を使わないので、この問題は起きません。

## 8. CLI のメモ

### パスキー(MFA)必須のアカウントで CLI を使う

MFA がないと操作を拒否するポリシー(今回は `Allow_MFA`)があると、アクセスキーだけでは何もできません。MFA がパスキーだけの場合、6 桁コードを使う `aws sts get-session-token` も使えません。

新しい AWS CLI の `aws login` を使えば、コンソールと同じサインイン(パスキーを含む)で一時的な認証情報を取得でき、MFA 必須のポリシーも通りました。

```bash
aws login --remote --profile amplify-gen3   # 表示された URL をブラウザで開き、表示されたコードを貼る
aws sts get-caller-identity --profile amplify-gen3
```

- 認証情報は最大 12 時間、自動で更新されます。
- `--remote` は、ブラウザを自動で開けない環境(WSL など)向けのオプションです。

### `aws amplifygen3`

- 古い AWS CLI(2.27.14)には入っていません。2.43.1 で使えました。
- `aws amplifygen3 help` が `list index out of range` で失敗する場合は、`PAGER=cat` を付けると表示されます。
- 初回実行時に、利用データ(テレメトリ)収集の通知が出ます。止めるには `aws amplifygen3 telemetry disable` か、環境変数 `AWS_AMPLIFY_TELEMETRY=0` を使います。

```bash
aws amplifygen3 app get --app <アプリ名>          # アプリと環境の概要
aws amplifygen3 deployment list --app <アプリ名>  # デプロイの履歴
aws amplifygen3 logs get --app <アプリ名> --env production --log-type access  # アクセスログ
```

静的サイトにはサーバーのコードがないので、ランタイムログはありません。アクセスログは `--log-type access` で取得します。

## 未確認のこと

- Gen 3 のロールバック(`aws amplifygen3 rollback`)
- Gen 3 のバックエンド(PostgreSQL、Better Auth、Data API)
- Gen 2 のキャッシュヘッダーと、push からビルド開始までの時間
- 画面での見た目と操作(確認は主に curl で行いました)
