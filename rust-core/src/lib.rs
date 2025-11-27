//! Git Branch Theme のWASMコア。
//!
//! このファイルは、Rustで書かれたロジックをWebAssembly (WASM) としてコンパイルし、
//! JavaScript/TypeScriptから呼び出せるようにするためのものです。
//! 主な機能は、ブランチ名と設定（ルール）を受け取り、マッチする色コードを返すことです。

// `use` キーワードは、他のモジュールやクレート（ライブラリ）から機能を取り込むために使います。
// ここでは正規表現を使うための `Regex`、JSONの変換に使う `Deserialize`、
// そしてJavaScriptとの連携に必須な `wasm_bindgen` を取り込んでいます。
use regex::Regex;
use serde::Deserialize;
use wasm_bindgen::prelude::*;

// `#[derive(...)]` は、構造体に自動的に機能を追加する「アトリビュート（属性）」です。
// - `Debug`: `println!("{:?}", rule)` のようにデバッグ出力できるようにします。
// - `Deserialize`: JSONなどのデータからこの構造体に変換できるようにします（serdeクレートの機能）。
#[derive(Debug, Deserialize)]
struct Rule {
    // `String` は所有権を持つ文字列型です。
    pattern: String,
    color: String,
}

#[derive(Debug, Deserialize)]
struct Config {
    // `Vec<T>` は可変長配列（ベクタ）です。ここでは `Rule` 構造体のリストを持ちます。
    rules: Vec<Rule>,
}

// 内部で使用するヘルパー関数です。`pub` がついていないので、外部（JS側）からは見えません。
// 引数の `&str` は「文字列スライス」と呼ばれ、文字列への参照（借用）を表します。
// 戻り値の `Option<String>` は、値が存在するか分からない場合に使います。
// - `Some(String)`: 値がある場合
// - `None`: 値がない場合（nullの代わり）
fn find_color(branch_name: &str, rules: &[Rule]) -> Option<String> {
    // `for` ループでルールのリストを順番に処理します。
    for rule in rules {
        // `match` 式は、パターンマッチングを行います。Rustの強力な制御構文です。
        // `Regex::new` は正規表現オブジェクトを作成しますが、失敗する可能性があるので `Result` 型を返します。
        let regex = match Regex::new(&rule.pattern) {
            Ok(regex) => regex, // 成功したら正規表現オブジェクトを取り出す
            Err(_) => continue, // 失敗したら（不正な正規表現なら）このループをスキップして次へ
        };

        // 正規表現でブランチ名がマッチするか確認します。
        if regex.is_match(branch_name) {
            // マッチしたら、そのルールの色を返します。
            // `clone()` はデータを複製します。`rule.color` は借用中なので、所有権を持つ `String` として返すために複製が必要です。
            return Some(rule.color.clone());
        }
    }

    // どのルールにもマッチしなかった場合は `None` を返します。
    None
}

// JSON文字列を解析して `Vec<Rule>` に変換する関数です。
fn parse_rules_json(rules_json: &str) -> Option<Vec<Rule>> {
    // `serde_json::from_str` でJSON文字列をRustの構造体に変換します。
    // ここでは2つのパターンを試しています。

    // 1. `{ "rules": [...] }` という形式（Config構造体）としてパースを試みる
    serde_json::from_str::<Config>(rules_json)
        .map(|cfg| cfg.rules) // 成功したら `rules` フィールドを取り出す
        // 2. 失敗したら、`[...]` という配列形式（Vec<Rule>）としてパースを試みる
        .or_else(|_| serde_json::from_str::<Vec<Rule>>(rules_json))
        .ok() // 最終的に `Result` を `Option` に変換（成功ならSome、失敗ならNone）
}

// `#[wasm_bindgen]` アトリビュートをつけることで、この関数がJavaScriptから呼び出せるようになります。
#[wasm_bindgen]
pub fn init_panic_hook() {
    // `#[cfg(...)]` はコンパイル時の条件分岐です。
    // `Cargo.toml` で `console_error_panic_hook` 機能が有効な場合のみ、このブロックがコンパイルされます。
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();
}

/// ブランチ名とJSON化されたルールを受け取り、最初にマッチした色を返す関数です。
/// これがJavaScriptから直接呼び出されるメインの関数です。
#[wasm_bindgen]
pub fn find_color_for_branch(branch_name: String, rules_json: String) -> Option<String> {
    // `.trim()` で前後の空白を除去します。
    let branch_name = branch_name.trim();
    
    // ルールのパースに失敗したら、即座に `None` を返して終了します。
    let rules = match parse_rules_json(&rules_json) {
        Some(rules) => rules,
        None => return None,
    };

    // ヘルパー関数を呼び出して結果を返します。
    find_color(branch_name, &rules)
}

// `#[cfg(test)]` は、テスト実行時（`cargo test`）のみコンパイルされるモジュールであることを示します。
#[cfg(test)]
mod tests {
    // 親モジュール（`lib.rs`のトップレベル）の全ての要素を使えるようにします。
    use super::*;

    // テスト用のヘルパー関数
    fn rule(pattern: &str, color: &str) -> Rule {
        Rule {
            pattern: pattern.to_string(),
            color: color.to_string(),
        }
    }

    // `#[test]` アトリビュートがついた関数はテストケースとして実行されます。
    #[test]
    fn returns_first_matching_rule() {
        // `vec!` マクロでベクタを簡単に作成できます。
        let rules = vec![
            rule("^main$", "#00ff00"),
            rule("^feature", "#0000ff"),
        ];
        let color = find_color("feature/login", &rules);
        // `assert_eq!` マクロで、期待値と実際の値が等しいか検証します。
        assert_eq!(color, Some("#0000ff".to_string()));
    }

    #[test]
    fn skips_invalid_regex_patterns() {
        let rules = vec![
            rule("(*)invalid", "#ff0000"), // 不正な正規表現
            rule("^release/", "#111111"),
        ];
        let color = find_color("release/v1.2.3", &rules);
        assert_eq!(color, Some("#111111".to_string()));
    }

    #[test]
    fn returns_none_when_no_match() {
        let rules = vec![rule("^main$", "#00ff00")];
        let color = find_color("hotfix/urgent", &rules);
        assert_eq!(color, None);
    }

    #[test]
    fn parses_both_config_and_array_json() {
        // `r#...#` は「生文字列リテラル」です。エスケープシーケンス（\nなど）を無視してそのまま文字列として扱います。
        // JSONを書くときにダブルクォートのエスケープが不要になるので便利です。
        let config_json = r##"{"rules":[{"pattern":"^dev$","color":"#123456"}]}"##;
        let array_json = r##"[{"pattern":"^dev$","color":"#123456"}]"##;

        assert_eq!(
            parse_rules_json(config_json).unwrap().len(),
            1
        );
        assert_eq!(
            parse_rules_json(array_json).unwrap().len(),
            1
        );
    }
}
