# Git Branch Theme (Rust)

VS Code の Git ブランチに応じてステータスバーの色を切り替える拡張機能です。  
純粋なロジックを Rust/WASM で実装し、VS Code とのやり取りは TypeScript で行います。

## 構成

- `rust-core/`: 正規表現によるマッチングと色決定のロジック (wasm-bindgen)
- `src/`: VS Code 拡張の TypeScript ホスト
- `out/wasm/`: `wasm-pack build` の出力先

## ビルド手順

1. Rust/WASM のビルド  
   ```bash
   cd rust-core
   wasm-pack build --target nodejs --out-dir ../out/wasm
   ```

2. TypeScript のビルド  
   ```bash
   npm install
   npm run build
   ```

3. VSIX の作成 (任意)  
   ```bash
   npm run package
   ```

## 設定

`settings.json` に以下のようなルールを追加して、ブランチごとの色を指定します。

```json
"gitBranchTheme.rules": [
  { "pattern": "^main$", "color": "#14b8a6" },
  { "pattern": "^release/", "color": "#f59e0b" },
  { "pattern": "feature", "color": "#3b82f6" }
]
```

適用対象 (ステータスバーやデバッグ中のステータスバー) は各種設定フラグで切り替えられます。
