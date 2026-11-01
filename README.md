# クロコレ — CLAWD COLLECTION

もしも Anthropic がソシャゲを出したら？　Clawd たちをエレベーターで呼び出すガチャと、チームが夜のオフィスでバグを直す放置ゲームの試作です。

[![PLAY](https://img.shields.io/badge/%E2%96%B6%20PLAY-tanuu5.github.io%2Fclawd--collection-f2b65a?style=for-the-badge)](https://tanuu5.github.io/clawd-collection/)
[![Made with Claude Opus 5.5 (MAX)](https://img.shields.io/badge/Made%20with-Claude%20Opus%205.5%20%28MAX%29-D97757?style=for-the-badge)](https://www.anthropic.com/claude)
[![License: MIT (code)](https://img.shields.io/badge/License-MIT%20%28code%29-a98bff?style=for-the-badge)](./LICENSE)
[![日本語 | English](https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-English-68b9e0?style=for-the-badge)](#english)

<p align="center">
  <img src="docs/screenshots/gameplay.webp" width="800" alt="プレイ映像：エレベーターの扉のすき間の紫の光が金に変わり、扉が開いて逆光のシルエットが歩いて出てくる。光がおさまると、ヘッドホンの Clawd（★5 OPUS）の名前の札が出る">
</p>

<p align="center"><b><a href="https://tanuu5.github.io/clawd-collection/">▶ ブラウザで今すぐ遊ぶ</a></b>（インストール不要）</p>

**Claude Code × Claude Opus 5.5（MAX）** で作りました。

62 階のオフィスで、Clawd と仲間のサブエージェントたちがバグを直してトークンを稼ぎ、そのトークンでエレベーターから新しい仲間を呼び出します。レア度は HAIKU（★3）・SONNET（★4）・OPUS（★5）、天井は「コンテキスト 200K」で、いっぱいになると auto-compact で ★5 が確定します。
キャラクター 17 体・部屋・演出・曲・効果音は、画像や音声のファイルを使わず、すべてコードで作っています。日本語と英語に対応しています（設定で切り替え）。English follows below.

> [!NOTE]
> 非公式のファンメイド作品です。Clawd は Anthropic の Claude Code のマスコットで、この作品は Anthropic とは関係ありません。

## スクリーンショット

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home.jpg" alt="夜景の見える 62 階のオフィス。机で Clawd がコードを書き、床ではヘルメットの Clawd たちとカメラドローンがピンクに光るバグを追っている"><br><sub>ホーム。Clawd が机でコードを書くと画面からバグが飛び出し、チームが追いかけて直す。直すとトークン。</sub></td>
    <td width="50%"><img src="docs/screenshots/reveal.jpg" alt="エレベーターの前に立つヘッドホンの Clawd と、OPUS ★★★★★ Clawd（ヘッドホン）の名前の札。もう1回呼ぶ・とじるのボタン"><br><sub>1 回召喚。扉のすき間の光の色とチャイムがレア度の予兆。★5 OPUS は金色。</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gacha.jpg" alt="エレベーターの壁と 62F のネオン。右にピックアップのバナーと、コンテキスト 42.5K / 200K のゲージ、1回呼ぶ・10回呼ぶのボタン"><br><sub>召喚の画面。天井は「コンテキスト 200K」。80 回でいっぱいになると auto-compact で ★5 確定。</sub></td>
    <td><img src="docs/screenshots/summon10.jpg" alt="光の輪郭だけのシルエットが並び、手前の 1 人が青い輪の中で正体を見せている"><br><sub>10 回召喚。並んだシルエットが、点呼で 1 人ずつ正体を見せる。10 人目は ★4 以上。</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/team.jpg" alt="机の前にチームが並び、右に編成の画面。5 つの枠と、持っているキャラのカード"><br><sub>編成は 5 人まで。かしこさ・はやさ・おてごろと特技で、1 分あたりの稼ぎが変わる。レベルはトークンで上げる。</sub></td>
    <td><img src="docs/screenshots/taskdone.jpg" alt="TASK #14 完了！ の文字と +2,318 トークン。チームがバグを追っている"><br><sub>42 匹直すとタスク完了で、ボーナスのトークン。タスクが進むほどバグは硬くなる。</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/detail.jpg" alt="夜景の前に浮かぶ、ピクセルでできた親エージェントのホログラムと、プロフィールの札"><br><sub>図鑑では、キャラの模型をドラッグで回して見られる。ホログラムの親エージェントも。</sub></td>
    <td><img src="docs/screenshots/limit.jpg" alt="利用上限に達しました。トークンが足りません。リセットまで 4:59:59 という窓と、いますぐリセットのボタン"><br><sub>トークンが尽きると「利用上限に達しました」。試作なので、すぐにリセットできる。</sub></td>
  </tr>
</table>

画像と動画は、すべて実際のゲーム画面です。

## 遊び方

| 操作 | マウス・タッチ | キーボード | ゲームパッド |
| --- | --- | --- | --- |
| 画面を切り替える | 下のナビ（ホーム・編成・召喚・図鑑） | ← → ↑ ↓ で選んで Enter / Space | 十字キー・左スティックで選んで A |
| バグを手伝う | バグをクリック・タップ | — | — |
| もどる・閉じる | 各画面のボタン | Esc / Backspace | B |
| 演出を飛ばす | SKIP | Esc | B |

- **ホーム**：Clawd が机でコードを書くと、画面からバグが飛び出します。編成したチームが追いかけて直すと、トークンがたまります。バグはタップでも手伝えます。メンバーはときどき休憩します（窓の外を眺める・うたた寝・飲み物・おしゃべりなど）。
- **タスク**：バグを 42 匹直すと 1 件完了で、ボーナスのトークンがもらえます。タスクが進むほどバグは硬くなり、ごほうびも増えます。
- **留守のあいだ**：閉じているあいだも、8 時間まで、6 割の速さで稼ぎます。タスクは、バグが手ごわくなる手前まで進めて待っています（レベルを上げると先へ進めます）。
- **召喚**：1 回 2,500 トークン、10 回 25,000 トークン。★5 OPUS 3%（半分はピックアップ）・★4 SONNET 14%・★3 HAIKU 83%。10 回召喚の 10 人目は ★4 以上。ときどき、ひとり多く出てくることも。
- **天井**：1 回ごとにコンテキストが 2,500 たまり、200K（80 回）でいっぱいになると auto-compact で ★5 が確定します。
- **編成**：5 人まで。キャラごとに、かしこさ（直す速さ）・はやさ（歩く速さ）・おてごろ（もらえるトークン）と、係にちなんだ特技があります。レベル（30 まで）はトークンで、ランク（◆、5 まで）は同じキャラを重ねて上がります。「おまかせ」で強い 5 人を選べます。
- トークン・持っているキャラ・編成は、ブラウザ（localStorage）に保存されます。設定の「記録を消してはじめから」で消せます。

## 制作について

企画・ディレクション：**たぬ**　／　開発：**Claude Code（Claude Opus 5.5・推論レベル MAX）**

ガチャの画面から作り始め、編成と、放置でバグを直すホームを足していきました。キャラクター 17 体の模型、62 階の部屋とエレベーター、召喚の演出、曲と効果音、画面までを Claude Code が実装しています。62 階の住まい・エレベーター・ロボットたちといった設定は、たぬのアニメ・ドラマの世界観をもとにしています。見た目と動きは、ヘッドレス Chrome（実 GPU）で撮って確かめました。

## 更新履歴

- **2026-11-01**：公開

## 開発

```bash
npm install
npm run dev      # 開発サーバー（http://127.0.0.1:5188/）
npm run build    # dist/ に公開用のファイル
```

- URL のパラメータ：`?lang=en`（英語）、`?quality=high`（画質を固定）、`?mute`（音なし）、`?dev`（公開版でも確認用の `window.__dev` を出す）
- 確認台：開発サーバーで `/dev/viewer.html?m=lineup`（17 体を横に並べる）、`/dev/audio.html`（効果音と曲）。

| ファイル | 中身 |
| --- | --- |
| `src/game/Game.js` | 状態（タイトル・ホーム・編成・召喚・図鑑）、カメラ、画面の切り替え、保存 |
| `src/game/gacha.js` / `roster.js` | 抽選・天井・ピックアップ、名簿とバナー |
| `src/game/idle.js` / `field.js` | 稼ぎの計算（レベル・特技・留守のあいだ）、ホームでのバグ取りと休憩の動き |
| `src/game/director.js` | 召喚の演出の台本 |
| `src/game/models/` | Clawd・ロボット・ホログラムなどの模型（すべてコードで組み立てる） |
| `src/game/scene/` | 62 階の部屋（エレベーターの壁・窓と夜の街・机） |
| `src/audio/` | Web Audio で合成する効果音と曲 |
| `src/ui/` | 画面（召喚・ホーム・編成・図鑑） |

## GitHub Pages で公開する

`main` に push すると、`.github/workflows/deploy.yml` がビルドして GitHub Pages に公開します。初回だけ、リポジトリの Settings → Pages → Source を「GitHub Actions」にします。

## クレジット・ライセンス

- コード：MIT License（[LICENSE](LICENSE)）© 2026 たぬ
- **Clawd について**：Clawd は Anthropic の Claude Code のマスコットです。この作品の Clawd は、公式アセットを使わずにコードで描き起こした二次創作（ファンアート）です。Clawd のキャラクターは MIT License の対象外で、名称とキャラクターの権利は Anthropic に帰属します。
- 3D 描画：[three.js](https://threejs.org/)（MIT License）
- フォント：[Instrument Serif](https://github.com/Instrument/instrument-serif)・[JetBrains Mono](https://github.com/JetBrains/JetBrainsMono)（どちらも SIL Open Font License。`src/fonts/` に同梱し、ライセンスの文書も入れています）
- MIT License の対象はこのリポジトリのコードと文章です。「Claude」の名前や商標、レア度に使っている Claude のモデル名（Haiku・Sonnet・Opus）の使用を許諾するものではありません。

---

## English

**▶ Play in your browser (no install): https://tanuu5.github.io/clawd-collection/**

What if Anthropic made a gacha game? A prototype starring Clawd, made with **Claude Code × Claude Opus 5.5 (MAX)**. Your team fixes bugs in a 62nd-floor office at night to earn tokens, and you spend them to call new teammates up the elevator. Switch the language to English in Settings (or open the page with `?lang=en`).

- Summons arrive by elevator: the color of the light in the door gap and the chime hint at the rarity (HAIKU ★3, SONNET ★4, OPUS ★5).
- The pity counter is your "context": 200K (80 pulls) triggers an auto-compact and a guaranteed ★5.
- Idle home: Clawd codes at the desk, bugs fly out of the screens, and your team of five chases them down. They take breaks, too.
- Build your team with stats, skills and levels; browse 3D models in the collection.
- Everything — 17 characters, the room, music and sound effects — is generated in code. No image or audio files.

Controls: mouse or touch for everything; or arrow keys + `Enter` (`Esc` to go back or skip); gamepads work too.

This is an unofficial fan project, not affiliated with Anthropic. Code is released under the MIT License; the Clawd character is not covered by it and belongs to Anthropic. Built with three.js (MIT).
