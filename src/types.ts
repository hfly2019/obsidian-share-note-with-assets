import { TFile, TFolder } from 'obsidian';

export type ExportLinkFormat = 'auto' | 'wikilink' | 'markdown';
export type RelativePrefix = 'assets' | './assets';
export type ImportConflictStrategy = 'rename' | 'overwrite' | 'skip';
export type ImportLocationMode = 'active-folder' | 'vault-root' | 'custom-folder';

export interface ShareNoteSettings {
  // 导出设置 (Export)
  defaultExportPath: string;
  createSubfolder: boolean;
  exportLinkFormat: ExportLinkFormat;
  relativePrefix: RelativePrefix;
  attachmentFolderTemplate: string; // e.g. "assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}"
  attachmentNameTemplate: string; // e.g. "att_{{date:YYYYMMDDHHmmss}}_{{random:{length:6}}}"
  autoRenameNonconformingAttachments: boolean;
  preserveAssetSubpaths: boolean;
  recentExportPaths: string[];

  // 导入设置 (Import)
  importLocationMode: ImportLocationMode;
  customImportFolder: string;
  importConflictStrategy: ImportConflictStrategy;
  autoOpenImported: boolean;
}

export const DEFAULT_SETTINGS: ShareNoteSettings = {
  // 导出默认
  defaultExportPath: '',
  createSubfolder: false,
  exportLinkFormat: 'auto',
  relativePrefix: 'assets',
  attachmentFolderTemplate: 'assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}',
  attachmentNameTemplate: 'att_{{date:YYYYMMDDHHmmss}}_{{random:{length:6}}}',
  autoRenameNonconformingAttachments: true,
  preserveAssetSubpaths: true,
  recentExportPaths: [],

  // 导入默认
  importLocationMode: 'active-folder',
  customImportFolder: '',
  importConflictStrategy: 'rename',
  autoOpenImported: true
};

export interface ExportAttachmentInfo {
  originalLink: string;
  tfile: TFile;
  cleanName: string;
  alias?: string;
  isEmbed: boolean;
}

export interface ExportResult {
  success: boolean;
  noteFile: TFile;
  targetDir: string;
  exportedNotePath: string;
  exportedAssetsCount: number;
  assetsFolder: string;
  error?: string;
}

export interface FolderExportResult {
  success: boolean;
  folder: TFolder;
  targetDir: string;
  exportedNotesCount: number;
  exportedAssetsCount: number;
  assetsFolder: string;
  error?: string;
}

export interface ImportResult {
  success: boolean;
  importedNote?: TFile;
  importedAssetsCount: number;
  error?: string;
}
