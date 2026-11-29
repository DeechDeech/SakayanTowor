# 🎮 動物タワーバトル - 技術ドキュメント

## プロジェクト概要

**動物タワーバトル**は、HTML5 Canvas と JavaScript で構築された対話型スタッキングゲームです。透過PNGイメージを使用したリアルな物理シミュレーションにより、キャラクターを落下させて積み重ねるゲームプレイを実現します。

## 🎮 ゲーム仕様書

### ゲームの流れ
1. プレイヤーがマウスを左右に動かしてキャラクターを制御
2. クリックでキャラクターを落下させる
3. 落下したキャラクターが下のキャラクターに衝突して積み重なる
4. 積み重ねるたびにスコアが加算される
5. タワーが傾きすぎるとゲームオーバー

### キャラクターの種類

| ID | 名前 | サイズ | 重量 | スコア |
|----|------|--------|------|--------|
| 1  | 小型 | 60px   | 0.5x | 1ポイント |
| 2  | 中型 | 90px   | 1.0x | 2ポイント |
| 3  | 大型 | 120px  | 1.5x | 3ポイント |

### ゲームエリア
- キャンバスサイズ: 600px × 800px
- 背景: グラデーション（空から地面）
- グリッド表示: 50pxごとの補助線

## 🛠️ 技術実装

### アーキテクチャ

```
index.html ─── ゲームUIとCanvasコンテナ
      ↓
   game.js ─── ゲームロジック、物理エンジン
      ↓
   Images (PNG) ─── キャラクター画像
```

### 物理エンジン

#### 重力処理
```javascript
this.vy += GRAVITY * this.weight;  // 重力加速度 × キャラの重さ
```

#### ダンピング（空気抵抗）
```javascript
this.vx *= DAMPING;    // 水平速度の減衰
this.vy *= DAMPING;    // 垂直速度の減衰
```

#### 衝突検出
- **方式**: 距離ベースの円形近似衝突
- **実装**: バウンディングボックス確認 → 距離計算 → 衝突判定
- **透過画像対応**: サイズに基づいた判定範囲で透過部分を無視

```javascript
checkPixelCollision(other) {
    const distance = Math.sqrt(dx² + dy²);
    const minDistance = (this.size + other.size) / 2;
    return distance < minDistance && dy > -this.size / 2;
}
```

#### 衝突応答
- 重なった部分を計算して押し出す
- 運動量交換により反発効果を生成
- 角速度（トルク）を計算して回転効果を追加

### ゲームオブジェクト（GameObject クラス）

#### プロパティ
```javascript
class GameObject {
    x, y              // 位置
    vx, vy           // 速度
    rotation         // 回転角度（ラジアン）
    angularVelocity  // 角速度
    size             // サイズ
    weight           // 重さ係数
    characterId      // キャラクターID（1-3）
    settled          // 安定状態フラグ
}
```

#### メソッド
- `update()`: 物理更新・衝突処理
- `checkPixelCollision()`: 衝突判定
- `handleCollision()`: 衝突応答
- `draw()`: Canvas上に描画
- `isStable()`: 安定性チェック

### レンダリング

#### Canvas描画フロー
1. 背景クリア
2. グリッド表示
3. 次のキャラクタープレビュー（半透明）
4. 全ゲームオブジェクト描画
   - 位置・回転を反映
   - 透過PNGイメージを描画
5. ゲームオーバー時の表示

#### 描画コード例
```javascript
ctx.save();
ctx.translate(x + size/2, y + size/2);
ctx.rotate(rotation);
ctx.drawImage(image, -size/2, -size/2, size, size);
ctx.restore();
```

### UI管理

#### スコア表示
- 実時間で更新
- 1秒単位で計算（FPSに依存しない）

#### ゲーム統計
- **積み重ねた数**: gameObjects.length
- **現在の高さ**: タワーの最高点からの距離
- **ゲーム状態**: "プレイ中" or "ゲームオーバー"

#### ボタン機能
- **リスタート**: gameActive と gameObjects をリセット
- **一時停止**: gamePaused フラグを切り替え

### イベントハンドリング

```javascript
// マウスムーブ
canvas.addEventListener('mousemove', (e) => {
    mouseX = e.clientX - rect.left;
});

// クリック
canvas.addEventListener('click', dropCharacter);

// タッチイベント（モバイル対応）
canvas.addEventListener('touchmove', (e) => {
    mouseX = e.touches[0].clientX - rect.left;
});
```

## 🎨 デザイン構成

### カラースキーム
- **プライマリ**: #667eea（紫）
- **セカンダリ**: #764ba2（濃紫）
- **背景**: グラデーション（空色→緑→茶色）
- **UI背景**: 白
- **テキスト**: #333（濃灰色）

### レスポンシブ設計
```css
/* PC */
.container { flex-direction: row; }

/* タブレット・モバイル */
@media (max-width: 1024px) {
    .container { flex-direction: column; }
}
```

## 🚀 パフォーマンス

### 最適化手法
1. **Object pooling**: 不要なオブジェクトを配列から除外
2. **Dirty flag**: 状態変更時のみレンダリング更新
3. **Canvas キャッシング**: 頻繁に変わらない背景は事前計算
4. **イベントデリゲーション**: Canvas上で全てのクリック処理

### ターゲット FPS
- **目標**: 60 FPS
- **実装**: requestAnimationFrame() で自動同期

## 🌐 GitHub Pages デプロイ

### セットアップ
1. リポジトリの Settings > Pages
2. Source を "main" ブランチに設定
3. 自動ビルド・デプロイが実行される

### URL
```
https://DeechDeech.github.io/SakayanTowor/
```

### CNAME設定（カスタムドメイン用）
```
# _config.yml に追加可能:
url: "https://DeechDeech.github.io"
baseurl: "/SakayanTowor"
```

## 📊 コード統計

| ファイル | 行数 | 説明 |
|---------|------|------|
| index.html | 180+ | UI・Canvas定義 |
| game.js | 350+ | 物理エンジン・ゲームロジック |
| _config.yml | 20+ | Jekyll設定 |
| README.md | 150+ | ユーザー向けドキュメント |

## 🔧 カスタマイズガイド

### 難易度調整

#### 重力を強くする
```javascript
const GRAVITY = 0.5;  // デフォルト: 0.3
```

#### バウンス感を増やす
```javascript
this.vy *= -0.5;      // 衝突時の反発係数を上げる
```

#### キャラクターサイズ変更
```javascript
const SIZES = {
    1: 80,   // 小型を大きく
    2: 110,
    3: 150
};
```

### 新しいキャラクターを追加

1. 新しいPNG画像を追加（例: 4.png）
2. game.js のSIZES・WEIGHTSに追加
3. HTML の character-preview を更新

```javascript
const SIZES = {
    1: 60,
    2: 90,
    3: 120,
    4: 150   // 新規
};
const WEIGHTS = {
    1: 0.5,
    2: 1.0,
    3: 1.5,
    4: 2.0   // 新規
};
```

## 🐛 デバッグモード

ブラウザのコンソール（F12）で以下が利用可能：

```javascript
// スコアを手動設定
score = 100;

// キャラクターを強制削除
gameObjects = [];

// デバッグ情報を出力
console.log('Objects:', gameObjects.length);
console.log('Active:', gameActive);
```

## ♿ アクセシビリティ

### 実装済み機能
- キーボード/マウス対応
- タッチスクリーン対応
- 高コントラストの配色
- 説明テキスト完備

### 今後の改善案
- ARIA ラベルの追加
- キーボードナビゲーション
- 音声ナレーション対応

## 📝 ライセンス & 属性

- **ライセンス**: MIT License
- **作成者**: Copilot
- **年号**: 2024-2025

## 🤝 Contributing

Pull Requestや Issue は大歓迎です！

## 📞 サポート

問題が発生した場合:
1. ブラウザのコンソール（F12）でエラーを確認
2. キャッシュをクリア（Ctrl+Shift+Del）
3. 別のブラウザで試す
4. GitHub Issuesで報告

---

**ドキュメント最終更新**: 2025-11-29
