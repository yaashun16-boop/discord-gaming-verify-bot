# Discord Gaming + CAPTCHA Verification Bot

Node.js / discord.js v14 / Express。Render の Web Service 1つで Discord Bot と Web 認証ページを同時起動します。

## 機能
- Discord参加時にDMでWeb認証URLを送信（DMを受け取れない場合はサーバー管理者に案内）
- `/verify-setup` で認証ロールを設定
- `/verify` で認証リンクを再発行
- Webページ `/verify?code=...` でCAPTCHA画像を解いて認証
- ゲームコマンド21個（スラッシュ + `!` Prefix）
- 管理コマンド25個（スラッシュ + `!` Prefix）
- Prefixは `!`。例: `!coinflip`
- `/help` または `!help` でコマンド一覧

## Renderデプロイ
1. このZIPを展開してGitHubリポジトリにpush。
2. Renderで **New > Web Service** からリポジトリを接続。
3. Runtime: Node、Build Command: `npm install`、Start Command: `npm start`。
4. Environment に `BOT_TOKEN` だけを追加。
5. Discord Developer PortalでBotを作成し、`bot` と `applications.commands` のスコープで招待。
6. Botに必要な権限（Manage Roles、Moderate Members、Kick Members、Ban Members、Manage Messages、Manage Channels、View Channels、Send Messages、Read Message History、Attach Files）を付与。
7. Botロールを認証ロールより上に配置。管理コマンドは実行者のDiscord権限も確認します。

Renderの `PORT` はプラットフォームが自動設定するため、環境変数に追加不要です。アプリは `process.env.PORT` を読み取ります。

## 初期設定
認証を使うサーバー内で `/verify-setup role:@認証済み` を実行します。認証対象ロールはBotのロールより下、認証前メンバーが閲覧できるチャンネル権限も適切に設定してください。
参加者にはBotから認証URLがDMされます。DMが閉じられている場合はDMを開けるよう案内してください。

## セキュリティ・運用上の注意
- `BOT_TOKEN` は絶対に公開しないでください。漏えいした場合はDeveloper Portalで再発行してください。
- CAPTCHAは自動化を抑止する簡易認証であり、強固な本人確認ではありません。
- 認証リンクは短時間で失効する使い捨てコードです。コードはURLに含まれるため、共有しないでください。
- このサンプルは単一インスタンス向けで、コード/設定/ゲームデータはローカルJSONに保存します。Renderの無料インスタンスは再起動・スリープでローカルデータが消える可能性があります。永続運用にはRender Persistent Disk等を設定してください（その場合も環境変数はBOT_TOKENのみで構いません）。
- Slash command登録は起動時にグローバル登録され、Discord側への反映に時間がかかる場合があります。
