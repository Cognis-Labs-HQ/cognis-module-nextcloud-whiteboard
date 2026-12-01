# エラーログのハードコードを検査

**機能ブランチ:** fix-diagnostic-event-review

## プルリクエストで新しいエラーログを検査

自動検査で、文章を直接記述した新しいエラーおよび致命的エラーのログを検出します。診断には安定したイベント ID と構造化されたメタデータを使用します。

## 診断ログ検査を更新

ログメッセージとロガーの別名を、それぞれのスコープ内で解決します。Git やチェックアウトの履歴が利用できない場合は、CI が比較の省略を通知し、ビルドを続行します。

## Cognis の開発ブランチを参照

共通検査は Cognis の `development` ブランチを参照します。

## コミット

- [81c3688](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/81c3688efa5a4bb786e2be62feddbb94118db7e6)
- [2eb94e8](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/2eb94e856ea4949c2d5fb7cd21172d1f1077c51f)
- [12220d7](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/12220d78b01b7a8ce6702a6bcebdba614362c46c)
