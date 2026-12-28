# 技術情報

Whiteboardは認可されたボードとシーンのスナップショットをCognisに保存し、設定されたNextcloud WhiteboardのSocket.IOサーバーでリアルタイム更新を送ります。連携側はルートやセッションを組み立てず、公開キャンバス契約を使用します。

## インターフェース

テキスト要素は書式の範囲を UTF-16 の位置で `textRuns` に保存します。保存した幅で折り返し、本文には改行を追加しません。長い単語は行末の空きに収まるところまで表示してから折り返します。保存時や幅の変更時も、右から左に読む文字の順序を維持します。ハイフンの後で改行できます。新しいテキストボックスでは、入力した最初の文字から下線や取り消し線が表示されます。

キャンバスは描画色と選択中の要素の線の色を別々に保持します。カラーピッカーとスポイトは、選択した要素に対して同じ取り消し可能な操作を使用します。

Nextcloud Whiteboard モジュールは、独立した Nextcloud Whiteboard Socket.IO サーバーを利用し、Cognis ユーザーにネイティブな共同描画キャンバスを提供します。構成、認可、永続化、共有、UI は Cognis が所有し、外部サーバーは認可済みのリアルタイムシーン更新だけを転送します。

### API ルート

ルートの基点は `/api/v1/modules/nextcloud-whiteboard` です。

- `GET` / `PUT` / `DELETE /config` は管理者構成を取得・更新します。
- `GET /ping` はモジュールの稼働状態を返します。
- `POST /admin/enable-test` は管理者向け有効化検査を実行します。
- `GET /whiteboards` はアクセス可能なボードを返し、管理者 scope では全件を返します。
- `POST /whiteboards/spawn` はボードを作成し、`GET /whiteboards/launch` は起動データを返します。
- `POST /whiteboards/preflight` は外部サーバーを検査します。
- `GET /whiteboards/session` はボードを認可して接続情報を返します。
- `POST /whiteboards/elements` はシーンスナップショットを保存します。
- `GET` / `POST /whiteboards/presence` はプレゼンスを取得・更新します。
- `POST /whiteboards/rename` は所有ボードの名前を変更します。
- `GET` / `POST /whiteboards/images` は名前空間付き画像を取得・アップロードします。
- `GET /share`、`POST /share`、`POST /share/delete` はボードアクセスを一覧・作成・削除します。

境界検証はリクエストサイズを制限し、識別子を正規化してからビジネスロジックの前に認可します。依存関係が利用不能なら service unavailable を返し、運用障害は安全な構造化メタデータで記録します。

### インストール済みコマンドの構文

```text
cognisctl modules:nextcloud-whiteboard:ping
cognisctl modules:nextcloud-whiteboard:whiteboards
```

### サーバーのキャンバス契約

信頼されたサーバー連携は次の機能をctxから取得します。メタデータ取得やURL作成だけでは利用者のアクセス権は付与されません。

- `whiteboard:enableTest()` は保存済み設定とHTTP接続を確認して `{ok, code, message, data?}` を返します。キャンバス接続時のWebSocket事前確認を置き換えるものではありません。
- `whiteboard:getEmbedUrl(whiteboardId, options?)` はローカルのキャンバスURLを返し、空のIDにはnullを返します。
- `whiteboard:fetchBoardData(whiteboardId)` は正規の `createdByAccountId` と `resourceReference` を含む情報を返し、存在しない場合はnullです。
- `whiteboard:spawnWhiteboardWindow({createdBy, title?, participants?, resourceType?, resourceId?, disposable?})` はキャンバスを作成・解決し、`whiteboardId`、`launchUrl`、権限、ウィンドウ設定を返します。関数自体はブラウザーのウィンドウを開きません。
- `whiteboard:membership.add/remove({whiteboardId, actorAccountId, userAccountId})` は保存ボードの参加者を一人ずつ変更します。操作するのは所有者で、一時ボードの参加者変更や所有者の除外は拒否します。
- `whiteboard:sourceBinding.bind/release({whiteboardId, actorAccountId, sourceType, sourceId})` は検証済み所有者か管理者が正確な連携先への関連付けを取得・解除します。
- `whiteboard:deleteCanvas({whiteboardId, actorAccountId})` は所有者、管理者、単独の参加者に削除を許可し、共有リソースを整理してから記録を消去します。

## 設定

対応する設定と依存関係はモジュールのマニフェストで宣言します。Administration では担当モジュールまたは宣言された認証アダプターだけを設定します。有効時と無効時の入口はマニフェストに従います。

### 構成と検証

マニフェストは、ローカライズされたラベルを持つ `serverUrl`、`imageUploadMaxBytes`、`apiKey` を宣言します。URL は HTTP または HTTPS でなければなりません。アップロード上限は非負数に正規化されます。指定する API キーは 16 文字以上が必要で、更新時に省略すると保存済み秘密が維持されます。不正なフィールドには内部情報を含まない安全な検証応答を返します。

preflight エンドポイントはセッション開始前に構成、HTTP 到達性、WebSocket 認可を検査します。enable-test は管理者専用で、必要な依存関係と外部サービスが利用可能かを報告します。

### 開発者向け構成とホストの責任範囲

Marketplace バナーは Cognis とプロバイダーのブランドを中央の切り抜きに強いレイアウトで組み合わせ、既存のプロバイダーアイコンを維持します。

### 宣言された管理者用フィールド

| 項目                  | 型         |
| --------------------- | ---------- |
| `serverUrl`           | `string`   |
| `imageUploadMaxBytes` | `number`   |
| `apiKey`              | `password` |

## 動作

### Provider が所有する表示とアクション Flow

ブラウザーはホストが初期化した ctx から `whiteboard:uiGateway` を取得します。`createCanvas({resourceType, resourceId, title, participantHandles})` と `createDisposableCanvas({resourceType, resourceId, title, participantHandles})` は `{whiteboardId}` を返します。`requestCanvasPage({signal})` は Component Page の記述子を、`openCanvas({whiteboardId, elementId, signal})` はウィンドウハンドルを返します。呼び出し元は自身のマウント先を指定し、終了時にハンドルを破棄します。Whiteboard がルート識別、表示設定、通信トークンと寿命を管理し、連携側はそれらを再構成しません。各マウントには正確なキャンバス ID が必要です。 プロバイダーはホストの生成契約の直下で枠なし表示を指定し、キャンバスのコンテキストには識別情報とモードだけを渡します。

有効なモジュールの非同期 Store アクションは、ctx を通じて所有する `nextcloud-whiteboard:*` Flow の `initialize-store` と `execute-action` 段階を実行します。結果の欠落と無効な Flow はエラーになります。ホストは無効なモジュールの Flow を登録しないため、無効時の設定は注入された Store を直接使います。変更前に認証と検証を行い、内部 Store 呼び出しはトランザクションを維持します。ボード削除と全データ削除は子テーブル優先の共通カタログを使用し、全削除は失敗時にロールバックします。

画面移動は通信検査と保留中のシーン処理を中止します。古いセッションやスクリプト応答は離れたキャンバスを再表示できません。検査は成功、失敗、中止のいずれでも Socket、Listener、Timer とスクリプトハンドルを解放します。Page Composer のスタイルはホストが管理します。

Whiteboard は Manifest のインストール済みパッケージリビジョンを登録するブラウザー入口 URL に付けます。Cognis のビルドが同じでも、Whiteboard の更新後は Provider とキャンバスの入口に新しい URL が与えられます。ブラウザー契約テストは実際のローカルモジュールグラフをリンクし、名前付き Export の欠落をリリース前に検出します。有効なモジュールを更新した後、開いているページを再読み込みしてブラウザーコンテキストに新しい Provider を読み込んでください。

埋め込みキャンバスは、コンテンツのスクロールを無効にした枠なしのコンポーザー表示領域を使います。キャンバス固有の大きさを埋め込み領域のサイズ計算から切り離し、会議ウィンドウの縮小・拡大後もツールバーと描画領域がコンテナー内に収まるようにします。マウスの中央ボタンでドラッグするとローカルの表示位置だけが変わり、シーン変更の配信、スナップショット保存、同期状態の変更は行いません。

### アーキテクチャとライフサイクル

`bootstrap.js` は UI と API を登録し、公開 Capability を提供して `bootstrap-platform` を拡張します。UI はホストの Page Composer とルーターを使用し、API はボードメタデータ、スナップショット、プレゼンス、構成、セッション生成を所有します。有効化時に `/whiteboards`、`/whiteboard`、静的アセット、ナビゲーション、API、Capability、共有 Flow フックが登録され、無効化時にモジュールスコープの登録が削除されます。

ブラウザーは認可された単一ボード用の短時間 JWT を受け取り、構成済み Socket.IO エンドポイントへ直接接続します。管理者 API キーはサーバー内に留まります。Cognis は再接続後の復元用にシーンスナップショットを保存し、Socket.IO はライブ更新とプレゼンスを配信します。

### 永続化とリアルタイム動作

Cognis は `db:executor` Capability を通じて構成、ボード、アクセス、プレゼンス、スナップショットを保存します。画像は Files Capability から得たモジュール名前空間を使用します。ボード ID とトークンは暗号学的に安全に生成され、`Math.random` は使用しません。

クライアントは上限付き遅延で再接続し、タブが非表示の間はリアルタイム処理を停止し、シーンバージョンをマージし、非一時的変更を永続化し、プレゼンスを個別更新します。画像はバイト上限に従います。アンマウント時に Socket、Observer、イベントハンドラー、キャンバス資源を解放します。

### キャンバス統合のライフサイクル

ブラウザーの提供スクリプトは`mountProvider(ctx)`内でのみ`whiteboard:uiGateway`を公開します。`nextcloud-whiteboard:requestCanvasPage`、`openCanvas`、`createCanvas`、`createDisposableCanvas`の各フローはスコープ付きUIコンテキストを通じて実行します。無効化すると作成中の通信を中断し、古いゲートウェイ参照を拒否します。再有効化では同じキャッシュ済みスクリプトを再マウントします。埋め込みキャンバスのマークアップは`ui/templates/`に置き、Playwrightを使わずChromium/CDPでサイズを検証します。

### ナビゲーション項目なしで直接開く Whiteboard ページ

Whiteboards のナビゲーションメニューへのリンクを削除しました。保護された `/whiteboards` ギャラリーと `/whiteboard` キャンバスの URL、表示ゲートウェイ、管理セクション、検索できるページとキャンバスの項目は引き続き利用できます。ナビゲーションのプラグインは検索インデックスだけを管理し、終了時に解除します。

### 汎用のキャンバス不存在回復

提供元のボード情報は resourceType と resourceId を持つ汎用の resourceReference を公開します。連携先は保存方式を知らずにこの公開識別情報を使います。削除すると参照キーも解除され、その後の認可された作成または解決要求で空の置換先を作ります。ログイン済みの単独ページでセッションの実際の not_found 応答を受けた場合は、汎用キャンバス参照から置換先を作り、一度読み込んでアクティブ ID と URL を更新します。共有や埋め込みの表示では独立した置換先を作りません。権限とサービスのエラーは維持し、再度の不存在で無限再試行しません。成功はトーストで通知し、提供元での解決を認証情報なしで記録します。

キャンバス管理には、すべてのキャンバス、使用中のキャンバス、問題のあるキャンバスの各フィルターと専用の空状態メッセージがあります。問題のあるビューには、所有者や所有者のアクセス権がないもの、不完全な参照元の関連付け、重複した汎用の参照元の関連付けやリソース参照を表示します。小さな問題ピルで各問題を説明します。診断はWhiteboard自身のデータのみを使用します。管理者権限は引き続き必須で、キャンバスの認証情報は返しません。

キャンバスの実装は `api/canvas/` と `ui/canvas/` にまとめ、`source-binding.js`、`events.js`、`snapshot.js` のような短いファイル名を使用します。実行時の有効化チェックは `api/configuration/enablement.js` で、単体テストは `api/tests/` に置きます。共有ページは通常ルートと同じリビジョン付きアセットURLを使用します。管理画面は非アクティブな参加状態を除き、不正な削除JSONには `invalid_json` を返します。標準リソースパスに一つだけ存在するアクセス可能なキャンバスには、内容を変更せず不変の参照を割り当てます。複数存在する場合は自動選択せず、競合と問題のあるキャンバスとして表示します。

プロバイダーテストでは公開契約、4 言語の翻訳、利用条件、失敗時の後処理、未対応ホストバージョンの拒否を確認します。

キャンバス削除の説明では、表示中の削除ボタンを強調します。チュートリアルのセクション内で利用可能な最初の対象を選び、対象がない場合はステップを飛ばします。

Whiteboard のホームで新規ボードまたは保存済みボードを選びます。この操作で描画の分岐が始まり、キャンバスの読み込み完了を待ちます。その後に描画ツール、キャンバスと履歴、保存と共有を説明します。開かずに「次へ」を選ぶと分岐を飛ばし、既に開いている場合はツールから始めます。非表示または読み込みに失敗したキャンバスは準備完了としません。ボードの作成者と編集者には描画ツールと履歴の使い方を案内します。閲覧専用の場合に限り、ナビゲーションのみの案内が表示されます。

管理画面の設定ガイドはホストのセクションを探索範囲として維持し、サーバー URL、API キー、アップロード上限を含むモジュール自身のフォームを強調します。コンポーザーのレイアウト ID はチュートリアルの対象にしません。

### キャンバスの管理と参照元

管理 → ホワイトボードでは、すべてのキャンバスと所有者、参照元、使用中のユーザー、更新日時を表示します。「すべてのキャンバス」「使用中のキャンバス」「問題のあるキャンバス」のフィルターで絞り込めます。管理者による削除は確認が必要で、共有を取り消してから保存内容、参加状態、参加者のアクセス権、ユーザーのコピーを削除します。アクセストークンは一覧に公開しません。`whiteboard:sourceBinding` は `{whiteboardId, actorAccountId, sourceType, sourceId}` を受け取る `bind` と `release` を提供します。参照元を変更できるのは所有者だけです。条件付き更新により別の参照元は `source_conflict` で拒否し、同じ参照元の再設定は成功します。解除は指定の参照元に一致する場合だけ行い、古い重複参照の整理にも使用します。登録済みの保存処理フローを使用します。連携側は独自の参照元IDを渡し、Whiteboardの内部保存や描画機構を参照しません。

キャンバスの参照元変更と削除は、公開契約 `auth:accountStore` で検証された管理者も実行できます。キャンバスの記録を削除する前に、すべての共有所有者の共有を取り消します。登録済みサーバー操作の名前は、変更されないモジュールプレフィックス以降をcamel caseにします。

### 再利用できるキャンバス参照

`createCanvas` と `createDisposableCanvas` は汎用の `resourceType` と `resourceId` を受け取ります。両方を指定すると保存された参照を解決し、繰り返しや同時のリクエストでも内容やメンバーをリセットせず、同じアクセス可能なキャンバスを返します。データベースで参照キーの一意性を保証します。既存キャンバスの保持モードが異なる場合は競合となり、権限のない呼び出し元は再利用できません。永続キャンバスを参照なしで作成すると、独立した新しいキャンバスを作ります。削除すると参照も消え、後で再作成できます。

### ゲストのライブセッション

Whiteboard は `share:guestSessionStatus` の `resolve` ステージに `nextcloud-whiteboard:resolveSharedSessionStatus` を登録します。 モジュールは現在の参加状況を確認し、ゲストだけが残った場合に共有セッションの終了を報告します。Cognis Share がログインとアカウント作成を案内します。

## セキュリティ

リソースルートは `share:getGuestClaims` で検証済みのゲスト情報を取得し、対象と操作の権限を確認します。アカウントと管理のルートにはアカウントセッションが必要です。ホストは Share のゲスト認証契約を提供する必要があります。 共有ホワイトボードは、接続を確認する前に対象の利用を許可されたセッションを取得します。リアルタイムの認証情報で書き込めるのは、書き込み権限が付与された場合だけです。

所有者と保存済みアクセス情報がボードの閲覧・編集・共有を管理します。外部サーバーのキーはサーバー側に保持し、ブラウザーには短期間のボード用セッション資格情報を渡します。WebSocket の接続元とプロキシ設定は設定済みサービスに合わせます。診断には ui:log と安全なエラー名を使い、画面の失敗表示は翻訳済みの文言にします。

### 認可と共有

すべてのボード操作は `auth:requireAuth` で認証します。所有者はボード名と参加者リストを管理でき、参加者は保存されたロールに応じたアクセス権を得ます。比較前にプロフィールハンドルを正規化し、非公開プロフィールを暗黙に公開しません。

利用可能な場合、モジュールは `mint-share-token`、`resolve-share-token`、`construct-share-page`、`revoke-share-token` を拡張します。トークン発行者を認可する前にリソースを検証し、共有ゲストによる共有の作成・取消を拒否し、`whiteboard` リソースだけを解決し、ホストの公開共有レンダラー契約を使用します。

### セキュリティと運用条件

本番環境では Whiteboard サーバーを HTTPS で提供し、API キーを秘密として保護してください。構成した origin は Cognis とユーザーのブラウザーの両方から到達可能で、リバースプロキシは WebSocket upgrade を許可する必要があります。セッション JWT には有効期限があるため時刻同期も必要です。

マニフェスト記載の公開 `ctx` Capability と Flow だけを使用してください。Cognis の Gateway・Adapter 内部をインポートせず、API キーをブラウザーへ公開せず、ホストルーターを迂回せず、未認証のモジュール API 呼び出しを作成しないでください。パッケージファイル変更後は `manifest.files` を再生成し、4 言語の文書とロケールを同期してください。

## リファレンス

- [manifest.json](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/blob/HEAD/manifest.json)
- [bootstrap.js](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/blob/HEAD/bootstrap.js)
- [Cognis](https://github.com/Cognis-Labs-HQ/Cognis/blob/HEAD/src/docs/modules/external/TECHNICAL.en.md)

- [ホストのモジュール・文書標準](https://github.com/Cognis-Labs-HQ/Cognis/blob/HEAD/src/docs/standard/TECHNICAL.ja.md)
