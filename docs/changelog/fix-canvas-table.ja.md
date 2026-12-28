# ホワイトボード管理

**機能ブランチ:** fix-canvas-table

## キャンバス一覧

列見出しと操作ボタンの読みやすさを改善しました。長い ID は折り返し、狭い画面では表を横にスクロールできます。

## テキストの書式設定

キャンバスの上端付近ではツールバーがテキストの下に表示されます。幅が狭い場合は操作ボタンが折り返されます。

## プロフィールのイニシャル

参加者一覧と Cognis のヘッダーでイニシャルとサイズを統一しました。プロフィールリンクでは表示名とハンドルの両方が読み上げられます。

## テキストボックスと描画色

左右のハンドルをドラッグすると、文字が折り返され、ボックスが縦に伸びます。書式は選択した部分に、選択がなければ全体に適用されます。外側をクリックして保存します。編集中も文字色を維持します。カラーピッカーには選択中のオブジェクトの色が表示されます。別のオブジェクトに切り替えても、選択を解除すると元の描画色に戻ります。スポイトで取得した色は選択中のオブジェクトに適用され、何も選択していない場合は描画色になります。長い単語は行末の空きに収まるところまで表示してから折り返します。保存時や幅の変更時も、右から左に読む文字の順序を維持します。ハイフンの後で改行できます。新しいテキストボックスでは、入力した最初の文字から下線や取り消し線が表示されます。

## コミット

- [4fb84e0](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4fb84e04bf7b98c8f441bf8e855ce22d840bf9e8)
- [0eb0f8d](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/0eb0f8d8c410faf3199b0693b43ff6c41a22a371)
- [beeeb8f](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/beeeb8f9fe59f7a2697beefcf32a28c98fb5901f)
- [da3747a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/da3747a77265a63d17e18c16dbc538f3e88b59f2)
- [04ca897](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/04ca8975d2ab4d4574b72af2da9813a41d64f07a)
- [fc0ede9](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/fc0ede947d29a76bac05dc8192c83878768b5a0f)
- [464736a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/464736a54ec3c3be1a4ecccf33a447911e3668f9)
- [56690b4](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/56690b444ace2942e9acfc44fedd2230d1bbf6f1)
- [fc1030d](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/fc1030d1de4bf5ab8ef89c6b7f5003be7b65d70e)
- [ebc6d76](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/ebc6d7689ad03c497e54ab2699d82d199a3ef100)
