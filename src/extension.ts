import * as vscode from 'vscode';
import { GitIntegration } from './gitIntegration';
import { ThemeApplier } from './themeApplier';
import { ExtensionSettings, Rule } from './types';
import { WasmModule, findColorWithWasm, loadWasmModule } from './wasmBridge';

function readSettings(): ExtensionSettings {
  const config = vscode.workspace.getConfiguration('gitBranchTheme');

  const rules = config
    .get<Rule[]>('rules', [])
    .filter((rule) => rule.pattern && rule.color);

  return {
    rules,
    applyStatusBar: config.get<boolean>('applyStatusBar', true),
    applyDebugStatusBar: config.get<boolean>('applyDebugStatusBar', true),
    applyNoFolderStatusBar: config.get<boolean>('applyNoFolderStatusBar', true),
  };
}

function createBranchThemeController(
  wasmModule: WasmModule,
  git: GitIntegration,
  theme: ThemeApplier,
  output: vscode.OutputChannel
): vscode.Disposable {
  const disposables: vscode.Disposable[] = [];
  let settings = readSettings();
  let currentBranch = git.getCurrentBranch();

  const applyTheme = async () => {
    const color = findColorWithWasm(wasmModule, currentBranch, settings.rules, output);
    await theme.apply(color, settings);

    const branchLabel = currentBranch ?? '(no branch)';
    const colorLabel = color ?? 'なし';
    output.appendLine(`[git-branch-theme] ${branchLabel} -> ${colorLabel}`);
  };

  disposables.push(
    git.onBranchChange((branch) => {
      currentBranch = branch;
      void applyTheme();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('gitBranchTheme')) {
        settings = readSettings();
        void applyTheme();
      }
    })
  );

  void applyTheme();

  return {
    dispose() {
      for (const disposable of disposables) {
        disposable.dispose();
      }
    },
  };
}

export async function activate(context: vscode.ExtensionContext) {
  const output = vscode.window.createOutputChannel('Git Branch Theme (Rust)');
  context.subscriptions.push(output);

  let wasmModule: WasmModule;
  try {
    wasmModule = await loadWasmModule(context, output);
  } catch {
    void vscode.window.showErrorMessage(
      'Git Branch Theme (Rust): WASMモジュールを読み込めませんでした。`wasm-pack build --target nodejs --out-dir ./out/wasm` を実行してください。'
    );
    return;
  }

  const git = new GitIntegration(output);
  await git.initialize();

  const theme = new ThemeApplier(output);
  const controller = createBranchThemeController(wasmModule, git, theme, output);

  context.subscriptions.push(git, theme, controller);
}

export function deactivate() {
  // Disposable で設定を戻すため特別な処理は不要
}
