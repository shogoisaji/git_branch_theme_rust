export interface Rule {
  pattern: string;
  color: string;
}

export interface ExtensionSettings {
  rules: Rule[];
  applyStatusBar: boolean;
  applyDebugStatusBar: boolean;
  applyNoFolderStatusBar: boolean;
}
