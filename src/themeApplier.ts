import * as vscode from 'vscode';
import { ExtensionSettings } from './types';

const MANAGED_KEYS = [
  'statusBar.background',
  'statusBar.noFolderBackground',
  'statusBar.debuggingBackground',
  'statusBar.foreground',
] as const;

export class ThemeApplier implements vscode.Disposable {
  private originalValues: Map<string, string | undefined> | null = null;

  constructor(private readonly output: vscode.OutputChannel) {}

  private captureOriginal(colors: Record<string, string | undefined>) {
    if (this.originalValues) {
      return;
    }

    this.originalValues = new Map();
    for (const key of MANAGED_KEYS) {
      this.originalValues.set(key, colors[key]);
    }
  }

  private restoreBase(
    colors: Record<string, string | undefined>,
    defaults: Map<string, string | undefined> | null
  ) {
    for (const key of MANAGED_KEYS) {
      const value = defaults?.get(key);
      if (value === undefined) {
        delete colors[key];
      } else {
        colors[key] = value;
      }
    }
  }

  async apply(color: string | undefined, settings: ExtensionSettings): Promise<void> {
    const config = vscode.workspace.getConfiguration('workbench');
    const current = { ...(config.get<Record<string, string | undefined>>('colorCustomizations') ?? {}) };

    this.captureOriginal(current);
    this.restoreBase(current, this.originalValues);

    const applyTargets: string[] = [];

    if (color && settings.applyStatusBar) {
      applyTargets.push('statusBar.background');
    }
    if (color && settings.applyNoFolderStatusBar) {
      applyTargets.push('statusBar.noFolderBackground');
    }
    if (color && settings.applyDebugStatusBar) {
      applyTargets.push('statusBar.debuggingBackground');
    }

    for (const key of applyTargets) {
      current[key] = color;
    }

    if (color && applyTargets.length > 0 && current['statusBar.foreground'] === undefined) {
      current['statusBar.foreground'] = '#ffffff';
    }

    await config.update('colorCustomizations', current, vscode.ConfigurationTarget.Workspace);
  }

  async reset(): Promise<void> {
    if (!this.originalValues) {
      return;
    }

    const config = vscode.workspace.getConfiguration('workbench');
    const current = { ...(config.get<Record<string, string | undefined>>('colorCustomizations') ?? {}) };
    this.restoreBase(current, this.originalValues);
    await config.update('colorCustomizations', current, vscode.ConfigurationTarget.Workspace);
  }

  dispose() {
    void this.reset();
  }
}
