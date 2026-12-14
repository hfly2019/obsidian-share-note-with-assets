import { App, TFile, TFolder, normalizePath, moment } from 'obsidian';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Common attachment file extensions recognized in Obsidian
 */
export const ATTACHMENT_EXTENSIONS = new Set([
  // Images
  'png', 'jpg', 'jpeg', 'gif', 'bmp', 'svg', 'webp', 'ico', 'tiff', 'tif',
  // Audio
  'mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac', 'opus',
  // Video
  'mp4', 'mov', 'webm', 'ogv', 'mkv', 'avi',
  // Documents & Data
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'tsv', 'json', 'txt', 'zip', 'tar', 'gz', '7z'
]);

/**
 * Check if a file is an attachment (i.e. not a markdown note or canvas)
 */
export function isAttachmentFile(file: TFile): boolean {
  if (!file) return false;
  const ext = file.extension.toLowerCase();
  if (ext === 'md' || ext === 'canvas') return false;
  return true;
}

/**
 * Access internal vault configuration safely
 */
export function getVaultConfig(app: App, key: string): any {
  try {
    if (typeof (app.vault as any).getConfig === 'function') {
      return (app.vault as any).getConfig(key);
    }
  } catch (e) {
    console.debug(`Failed to get vault config ${key}:`, e);
  }
  return undefined;
}

export interface DetectedObsidianSettings {
  pathTemplate: string;
  nameTemplate: string;
  useMarkdownLinks: boolean;
  linkFormat: 'relative' | 'shortest' | 'absolute';
  sourcePlugin: string;
}

/**
 * Automatically read attachment path and naming settings from Obsidian and active plugins
 */
export function detectObsidianAttachmentSettings(app: App): DetectedObsidianSettings {
  let pathTemplate = '';
  let nameTemplate = '';
  let sourcePlugin = 'Obsidian Default';

  const basePath = (app.vault.adapter as any)?.getBasePath?.() || '';

  // 1. Try reading from obsidian-custom-attachment-location plugin
  try {
    const livePlugin = (app as any).plugins?.plugins?.['obsidian-custom-attachment-location'];
    if (livePlugin?.settings) {
      if (livePlugin.settings.attachmentFolderPath) {
        pathTemplate = livePlugin.settings.attachmentFolderPath;
      }
      if (livePlugin.settings.generatedAttachmentFileName) {
        nameTemplate = livePlugin.settings.generatedAttachmentFileName;
      }
      sourcePlugin = 'Custom Attachment Location';
    }
  } catch {}

  if ((!pathTemplate || !nameTemplate) && basePath) {
    try {
      const p = path.join(basePath, '.obsidian', 'plugins', 'obsidian-custom-attachment-location', 'data.json');
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf-8');
        const d = JSON.parse(raw);
        if (!pathTemplate && d.attachmentFolderPath) pathTemplate = d.attachmentFolderPath;
        if (!nameTemplate && d.generatedAttachmentFileName) nameTemplate = d.generatedAttachmentFileName;
        sourcePlugin = 'Custom Attachment Location';
      }
    } catch {}
  }

  // 2. Try reading from image-converter plugin
  if ((!pathTemplate || !nameTemplate) && basePath) {
    try {
      const p = path.join(basePath, '.obsidian', 'plugins', 'image-converter', 'data.json');
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf-8');
        const d = JSON.parse(raw);
        if (!pathTemplate && d.subfolderTemplate) {
          pathTemplate = d.subfolderTemplate;
        }
        if (!nameTemplate && d.filenamePresets && d.selectedFilenamePreset) {
          const preset = d.filenamePresets.find((x: any) => x.name === d.selectedFilenamePreset);
          if (preset?.customTemplate) {
            nameTemplate = preset.customTemplate;
          }
        }
        if (!sourcePlugin || sourcePlugin === 'Obsidian Default') {
          sourcePlugin = 'Image Converter';
        }
      }
    } catch {}
  }

  // 3. Fallback to standard vault config
  if (!pathTemplate) {
    const corePath = getVaultConfig(app, 'attachmentFolderPath');
    if (corePath && corePath !== '/' && corePath !== '.') {
      pathTemplate = corePath;
    } else {
      pathTemplate = 'assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}';
    }
  }

  if (!nameTemplate) {
    nameTemplate = 'att_{{date:YYYYMMDDHHmmss}}_{{random:{length:6}}}';
  }

  const useMarkdownLinks = !!getVaultConfig(app, 'useMarkdownLinks');
  const linkFormat = getVaultConfig(app, 'newLinkFormat') || 'relative';

  return {
    pathTemplate,
    nameTemplate,
    useMarkdownLinks,
    linkFormat,
    sourcePlugin
  };
}

/**
 * Extract date from filename (e.g. att_20261119101533 or 2026-11-19) or fallback to file stat
 */
export function extractDateFromFilenameOrFile(fileName: string, file?: TFile): Date {
  // Check for att_YYYYMMDD or YYYYMMDD in filename
  const yyyymmddMatch = fileName.match(/(\d{4})[-_]?(\d{2})[-_]?(\d{2})/);
  if (yyyymmddMatch) {
    const year = parseInt(yyyymmddMatch[1], 10);
    const month = parseInt(yyyymmddMatch[2], 10) - 1;
    const day = parseInt(yyyymmddMatch[3], 10);
    if (year >= 1970 && year <= 2100 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(year, month, day);
    }
  }

  if (file?.stat?.ctime) {
    return new Date(file.stat.ctime);
  }
  if (file?.stat?.mtime) {
    return new Date(file.stat.mtime);
  }

  return new Date();
}

/**
 * Format folder path using attachment folder template
 */
export function formatAttachmentFolderPath(
  template: string,
  fileName: string,
  noteBaseName: string,
  date: Date
): string {
  const m = moment(date);
  let formatted = template || 'assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}';

  // Replace {date:FORMAT} or {{date:FORMAT}}
  formatted = formatted.replace(/\{{1,2}date:([^\}]+)\}{1,2}/gi, (_, fmt) => {
    return m.format(fmt);
  });

  // Replace {noteFileName} or {{noteFileName}} or {notename}
  formatted = formatted.replace(/\{{1,2}(?:noteFileName|notename)\}{1,2}/gi, noteBaseName);

  // Replace {attachmentFileName} or {{attachmentFileName}}
  formatted = formatted.replace(/\{{1,2}attachmentFileName\}{1,2}/gi, fileName);

  return normalizePath(formatted);
}

/**
 * Random-token semantics ported from obsidian-custom-attachment-location
 * (Templates syntax `{{random:{length:6}}}`): digits (0-9) + uppercase letters (A-Z).
 */
interface RandomTokenFormat {
  digits: boolean;
  letters: boolean;
  letterCase: 'lower' | 'mixed' | 'upper';
  length: number;
}

function parseRandomTokenFormat(raw?: string): RandomTokenFormat {
  const format: RandomTokenFormat = {
    digits: true,
    letters: true,
    letterCase: 'upper',
    length: 6
  };
  if (!raw) return format;
  const text = raw.trim();
  if (/^\d+$/.test(text)) {
    format.length = parseInt(text, 10);
    return format;
  }
  const lengthMatch = text.match(/length:\s*(\d+)/i);
  if (lengthMatch) format.length = parseInt(lengthMatch[1], 10);
  if (/\bdigits:\s*false\b/i.test(text)) format.digits = false;
  if (/\bletters:\s*false\b/i.test(text)) format.letters = false;
  const caseMatch = text.match(/letterCase:\s*['"]?(lower|mixed|upper)['"]?/i);
  if (caseMatch) format.letterCase = caseMatch[1].toLowerCase() as RandomTokenFormat['letterCase'];
  return format;
}

function fillRandomToken(raw?: string): string {
  const format = parseRandomTokenFormat(raw);
  let symbols = '';
  if (format.digits) symbols += '0123456789';
  if (format.letters) {
    if (format.letterCase === 'lower') symbols += 'abcdefghijklmnopqrstuvwxyz';
    else if (format.letterCase === 'mixed') symbols += 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    else symbols += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  }
  if (!symbols) return '';
  let result = '';
  for (let i = 0; i < format.length; i++) {
    result += symbols[Math.floor(Math.random() * symbols.length)];
  }
  return result;
}

/**
 * Format filename using attachment naming template
 */
export function formatAttachmentFileName(
  template: string,
  origName: string,
  noteBaseName: string,
  date: Date
): string {
  if (!template) return origName;

  const ext = origName.includes('.') ? origName.substring(origName.lastIndexOf('.')) : '';
  const base = origName.includes('.') ? origName.substring(0, origName.lastIndexOf('.')) : origName;
  const m = moment(date);

  let formatted = template;

  // Replace date formats
  formatted = formatted.replace(/\{{1,2}date:([^\}]+)\}{1,2}/gi, (_, fmt) => m.format(fmt));

  // Replace random tokens with the same semantics as obsidian-custom-attachment-location:
  // {{random:{length:6}}}, {{random:6}} and {{random}} all produce 0-9A-Z strings.
  formatted = formatted.replace(
    /\{{1,2}random(?::(\{[^{}]*\}|[^}]+))?\}{1,2}/gi,
    (_, raw) => fillRandomToken(raw)
  );

  // Replace imagename / notename
  formatted = formatted.replace(/\{{1,2}imagename\}{1,2}/gi, base);
  formatted = formatted.replace(/\{{1,2}(?:noteFileName|notename)\}{1,2}/gi, noteBaseName);

  return formatted + ext;
}

/**
 * Determine the relative export path for an attachment under the export folder
 */
export function getAttachmentExportRelativePath(
  tfile: TFile,
  noteBaseName: string,
  pathTemplate: string,
  nameTemplate: string,
  autoRename: boolean = true,
  preserveSubpaths: boolean = true
): { relPath: string; newFileName: string } {
  const normPath = normalizePath(tfile.path);
  const date = extractDateFromFilenameOrFile(tfile.name, tfile);

  // 1. Check if file already follows custom naming or should be renamed
  let newFileName = tfile.name;
  const alreadyNamedCorrectly = /^att_\d{8,14}_[a-zA-Z0-9]{4,8}\./i.test(tfile.name);

  if (!alreadyNamedCorrectly && autoRename && nameTemplate) {
    newFileName = formatAttachmentFileName(nameTemplate, tfile.name, noteBaseName, date);
  }

  // 2. Check if file is already under assets/ and preserveSubpaths is enabled
  const assetsIdx = normPath.indexOf('assets/');
  if (preserveSubpaths && assetsIdx !== -1) {
    let subFromAssets = normPath.substring(assetsIdx); // e.g. assets/202611/20261119/att_xxx.jpg
    if (newFileName !== tfile.name) {
      // replace filename at end of path
      subFromAssets = normalizePath(`${path.dirname(subFromAssets)}/${newFileName}`);
    }
    return {
      relPath: subFromAssets,
      newFileName
    };
  }

  // 3. Format folder path with template
  const folder = formatAttachmentFolderPath(pathTemplate, newFileName, noteBaseName, date);
  const relPath = normalizePath(`${folder}/${newFileName}`);

  return {
    relPath,
    newFileName
  };
}

/**
 * Recursively walk directory synchronously
 */
export function walkDirSync(dir: string, baseDir: string = dir): { fullPath: string; relPath: string }[] {
  let results: { fullPath: string; relPath: string }[] = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue; // skip .DS_Store, etc.
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walkDirSync(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full);
      results.push({ fullPath: full, relPath: rel });
    }
  }
  return results;
}

/**
 * Open native Electron folder selection dialog
 */
export function pickDirectory(defaultPath?: string, title: string = '选择导出目录'): string | null {
  try {
    const electron = (window as any).electron || (window as any).require?.('electron');
    const remote = electron?.remote || (window as any).require?.('@electron/remote');
    const dialog = remote?.dialog || electron?.dialog;
    if (dialog && typeof dialog.showOpenDialogSync === 'function') {
      const result = dialog.showOpenDialogSync({
        defaultPath: defaultPath || undefined,
        properties: ['openDirectory', 'createDirectory'],
        title: title
      });
      if (result && result.length > 0) {
        return result[0];
      }
    }
  } catch (err) {
    console.warn('Native folder picker failed or unavailable:', err);
  }
  return null;
}

/**
 * Open native Electron file selection dialog for Markdown files
 */
export function pickMarkdownFile(defaultPath?: string, title: string = '选择要导入的 Markdown 笔记'): string | null {
  try {
    const electron = (window as any).electron || (window as any).require?.('electron');
    const remote = electron?.remote || (window as any).require?.('@electron/remote');
    const dialog = remote?.dialog || electron?.dialog;
    if (dialog && typeof dialog.showOpenDialogSync === 'function') {
      const result = dialog.showOpenDialogSync({
        defaultPath: defaultPath || undefined,
        properties: ['openFile'],
        filters: [
          { name: 'Markdown Note', extensions: ['md', 'markdown'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        title: title
      });
      if (result && result.length > 0) {
        return result[0];
      }
    }
  } catch (err) {
    console.warn('Native file picker failed or unavailable:', err);
  }
  return null;
}

/**
 * Reveal path in system file manager (Finder on macOS, Explorer on Windows)
 */
export function revealInSystemFolder(targetPath: string): void {
  try {
    const electron = (window as any).electron || (window as any).require?.('electron');
    const shell = electron?.shell || (window as any).require?.('@electron/remote')?.shell;
    if (shell) {
      if (fs.existsSync(targetPath)) {
        const stat = fs.statSync(targetPath);
        if (stat.isDirectory()) {
          shell.openPath(targetPath);
        } else {
          shell.showItemInFolder(targetPath);
        }
      }
    }
  } catch (e) {
    console.debug('Failed to reveal item in folder:', e);
  }
}

/**
 * Clean and decode a link path (handles %20, query strings, hashes)
 */
export function cleanLinkPath(rawLink: string): string {
  if (!rawLink) return '';
  let cleaned = rawLink.trim();
  // Strip hash (e.g. #heading, #page=1)
  const hashIdx = cleaned.indexOf('#');
  if (hashIdx !== -1) {
    cleaned = cleaned.substring(0, hashIdx);
  }
  // Strip query params
  const queryIdx = cleaned.indexOf('?');
  if (queryIdx !== -1) {
    cleaned = cleaned.substring(0, queryIdx);
  }
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch {
    // keep as is if decode fails
  }
  return cleaned.trim();
}

/**
 * Ensure directory exists synchronously
 */
export function ensureDirSync(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Sanitize filename to avoid invalid characters on disk
 */
export function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_');
}

/**
 * Recursively collect all Markdown files inside a TFolder
 */
export function getAllMarkdownFilesInFolder(folder: TFolder): TFile[] {
  const results: TFile[] = [];
  const traverse = (current: TFolder) => {
    for (const child of current.children) {
      if (child instanceof TFile && (child.extension === 'md' || child.extension === 'markdown')) {
        results.push(child);
      } else if (child instanceof TFolder) {
        traverse(child);
      }
    }
  };
  traverse(folder);
  return results;
}

