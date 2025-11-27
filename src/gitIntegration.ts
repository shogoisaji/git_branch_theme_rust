import * as vscode from 'vscode';
import { API, GitExtension, Repository } from './gitTypes';

export class GitIntegration implements vscode.Disposable {
  private api: API | undefined;
  private disposables: vscode.Disposable[] = [];
  private repoListeners = new Map<Repository, vscode.Disposable>();
  private branchChangeEmitter = new vscode.EventEmitter<string | undefined>();

  public readonly onBranchChange = this.branchChangeEmitter.event;

  constructor(private output: vscode.OutputChannel) {}

  async initialize(): Promise<void> {
    const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
    const gitExtension = extension?.exports;

    if (!gitExtension) {
      this.output.appendLine('[git-branch-theme] Git拡張機能が見つかりません。');
      return;
    }

    if (!gitExtension.enabled) {
      this.output.appendLine('[git-branch-theme] Git拡張機能の有効化を待機しています。');
      this.disposables.push(
        gitExtension.onDidChangeEnablement((enabled) => {
          if (enabled) {
            this.hookApi(gitExtension);
          }
        })
      );
      return;
    }

    this.hookApi(gitExtension);
  }

  private hookApi(gitExtension: GitExtension) {
    this.api = gitExtension.getAPI(1);

    this.disposables.push(
      this.api.onDidOpenRepository((repo) => this.watchRepository(repo)),
      this.api.onDidCloseRepository((repo) => this.unwatchRepository(repo))
    );

    for (const repo of this.api.repositories) {
      this.watchRepository(repo);
    }
  }

  private watchRepository(repo: Repository) {
    if (this.repoListeners.has(repo)) {
      return;
    }

    const listener = repo.state.onDidChange(() => this.emitBranch(repo));
    this.repoListeners.set(repo, listener);
    this.emitBranch(repo);
  }

  private unwatchRepository(repo: Repository) {
    const disposable = this.repoListeners.get(repo);
    if (disposable) {
      disposable.dispose();
      this.repoListeners.delete(repo);
    }
  }

  private emitBranch(repo: Repository) {
    const branch = repo.state.HEAD?.name;
    this.branchChangeEmitter.fire(branch);
  }

  getCurrentBranch(): string | undefined {
    const repo = this.api?.repositories[0];
    return repo?.state.HEAD?.name;
  }

  dispose() {
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    for (const disposable of this.repoListeners.values()) {
      disposable.dispose();
    }
    this.repoListeners.clear();
    this.branchChangeEmitter.dispose();
  }
}
