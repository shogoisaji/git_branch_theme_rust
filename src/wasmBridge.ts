import * as vscode from 'vscode';
import { pathToFileURL } from 'url';
import { Rule } from './types';

export type WasmModule = {
  init_panic_hook?: () => void;
  find_color_for_branch?: (branch: string, rules_json: string) => string | null | undefined;
};

export async function loadWasmModule(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel
): Promise<WasmModule> {
  const wasmEntry = vscode.Uri.joinPath(
    context.extensionUri,
    'out',
    'wasm',
    'git_branch_theme_core.js'
  );

  try {
    const imported = (await import(
      pathToFileURL(wasmEntry.fsPath).href
    )) as WasmModule | undefined;

    if (!imported || typeof imported.find_color_for_branch !== 'function') {
      throw new Error('WASMモジュールに必要なエクスポートがありません。');
    }
    imported.init_panic_hook?.();
    output.appendLine('[git-branch-theme] WASMモジュールを読み込みました。');
    return imported;
  } catch (error) {
    const message = `[git-branch-theme] WASMの読み込みに失敗しました。wasm-pack build の実行を確認してください: ${String(
      error
    )}`;
    output.appendLine(message);
    throw error;
  }
}

export function findColorWithWasm(
  module: WasmModule,
  branch: string | undefined,
  rules: Rule[],
  output?: vscode.OutputChannel
): string | undefined {
  if (!branch) {
    return undefined;
  }

  const rulesJson = JSON.stringify({ rules });

  try {
    const result = module.find_color_for_branch?.(branch, rulesJson);
    return result ?? undefined;
  } catch (error) {
    if (output) {
      output.appendLine(`[git-branch-theme] WASM実行中にエラー: ${String(error)}`);
    } else {
      outputFallback(error);
    }
    return undefined;
  }
}

// wasm-bindgenのJSに標準で依存しないよう、ここでログにフォールバック。
function outputFallback(error: unknown) {
  // eslint-disable-next-line no-console
  console.error('[git-branch-theme] WASM実行中にエラー:', error);
}
