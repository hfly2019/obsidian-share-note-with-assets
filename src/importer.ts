import { App, TFile, TFolder, normalizePath } from 'obsidian';
import * as fs from 'fs';
import * as path from 'path';
import { ShareNoteSettings, ImportResult } from './types';
import {
  cleanLinkPath,
  walkDirSync,
  detectObsidianAttachmentSettings,
  extractDateFromFilenameOrFile,
  formatAttachmentFolderPath
} from './utils';

export class NoteImporter {
  private app: App;
  private settings: ShareNoteSettings;

  constructor(app: App, settings: ShareNoteSettings) {
    this.app = app;
    this.settings = settings;
  }

  /**
   * Import an external markdown file and its companion assets folder into vault,
   * placing attachments according to the vault's attachment folder settings (e.g. assets/{date:YYYYMM}/{date:YYYYMMDD})
   */
  async importNote(
    sourceFilePath: string,
    targetVaultFolder?: TFolder
  ): Promise<ImportResult> {
    try {
      // 1. Validate source file path
      if (!fs.existsSync(sourceFilePath)) {
        return {
          success: false,
          importedAssetsCount: 0,
          error: `源文件不存在：${sourceFilePath}`
        };
      }

      let actualMdPath = sourceFilePath;
      const stat = fs.statSync(sourceFilePath);
      if (stat.isDirectory()) {
        const files = fs.readdirSync(sourceFilePath);
        const mdFile = files.find(f => f.endsWith('.md') || f.endsWith('.markdown'));
        if (!mdFile) {
          return {
            success: false,
            importedAssetsCount: 0,
            error: `在目录中未找到 Markdown 文件：${sourceFilePath}`
          };
        }
        actualMdPath = path.join(sourceFilePath, mdFile);
      }

      // 2. Read source markdown content
      const rawContent = fs.readFileSync(actualMdPath, 'utf-8');
      const noteFileName = path.basename(actualMdPath);
      const noteBaseName = path.basename(actualMdPath, path.extname(actualMdPath));

      // 3. Determine target note path in vault
      let destFolder = targetVaultFolder;
      if (!destFolder) {
        if (this.settings.importLocationMode === 'vault-root') {
          destFolder = this.app.vault.getRoot();
        } else if (this.settings.importLocationMode === 'custom-folder' && this.settings.customImportFolder) {
          const normFolder = normalizePath(this.settings.customImportFolder);
          await this.ensureVaultFolderExists(normFolder);
          const f = this.app.vault.getAbstractFileByPath(normFolder);
          if (f instanceof TFolder) {
            destFolder = f;
          }
        }
        if (!destFolder) {
          const activeFile = this.app.workspace.getActiveFile();
          destFolder = activeFile?.parent || this.app.vault.getRoot();
        }
      }

      const folderPath = destFolder && destFolder.path !== '/' ? destFolder.path : '';
      let targetNotePath = folderPath ? `${folderPath}/${noteFileName}` : noteFileName;
      targetNotePath = normalizePath(targetNotePath);

      // Handle conflict for note file
      const existingFile = this.app.vault.getAbstractFileByPath(targetNotePath);
      if (existingFile) {
        if (this.settings.importConflictStrategy === 'skip') {
          return {
            success: false,
            importedAssetsCount: 0,
            error: `笔记已存在且已设为跳过：${targetNotePath}`
          };
        } else if (this.settings.importConflictStrategy === 'rename') {
          targetNotePath = this.getUniqueVaultPath(folderPath, noteBaseName, 'md');
        } else if (this.settings.importConflictStrategy === 'overwrite') {
          if (existingFile instanceof TFile) {
            await this.app.vault.delete(existingFile, true);
          }
        }
      }

      // 4. Locate companion assets directory and walk all files recursively
      const sourceAssetsDir = path.join(path.dirname(actualMdPath), 'assets');
      const importedAssetMap = new Map<string, TFile>();
      let importedCount = 0;

      if (fs.existsSync(sourceAssetsDir)) {
        const detected = detectObsidianAttachmentSettings(this.app);
        const template = this.settings.attachmentFolderTemplate || detected.pathTemplate;
        const assetEntries = walkDirSync(sourceAssetsDir);

        for (const entry of assetEntries) {
          const fileName = path.basename(entry.fullPath);
          const relFromAssets = entry.relPath.replace(/\\/g, '/');

          // Determine vault attachment path:
          let vaultDestPath: string;
          if (relFromAssets.includes('/')) {
            // Already structured under assets (e.g. 202611/20261119/att.jpg)
            vaultDestPath = normalizePath(`assets/${relFromAssets}`);
          } else {
            // Flat inside assets/: apply user's vault template
            const date = extractDateFromFilenameOrFile(fileName);
            const folder = formatAttachmentFolderPath(template, fileName, noteBaseName, date);
            vaultDestPath = normalizePath(`${folder}/${fileName}`);
          }

          // Read binary data from external disk
          const buffer = fs.readFileSync(entry.fullPath);

          // Check if attachment already exists in vault
          let assetTFile = this.app.vault.getAbstractFileByPath(vaultDestPath);
          if (assetTFile instanceof TFile) {
            if (this.settings.importConflictStrategy === 'overwrite') {
              await this.app.vault.modifyBinary(assetTFile, buffer.buffer);
            }
          } else {
            // Ensure parent directory exists in vault
            const parentDir = path.dirname(vaultDestPath);
            if (parentDir && parentDir !== '.' && !this.app.vault.getAbstractFileByPath(parentDir)) {
              await this.ensureVaultFolderExists(parentDir);
            }
            assetTFile = await this.app.vault.createBinary(vaultDestPath, buffer.buffer);
          }

          if (assetTFile instanceof TFile) {
            importedCount++;
            // Map variations of link references to the created TFile
            importedAssetMap.set(`assets/${relFromAssets}`, assetTFile);
            importedAssetMap.set(`./assets/${relFromAssets}`, assetTFile);
            importedAssetMap.set(relFromAssets, assetTFile);
            importedAssetMap.set(fileName, assetTFile);
            importedAssetMap.set(encodeURI(`assets/${relFromAssets}`), assetTFile);
            importedAssetMap.set(encodeURI(relFromAssets), assetTFile);
            importedAssetMap.set(encodeURI(fileName), assetTFile);
          }
        }
      }

      // 5. Rewrite links in markdown content according to current vault's settings
      const rewrittenContent = this.rewriteLinksForImport(
        rawContent,
        targetNotePath,
        importedAssetMap
      );

      // 6. Create the note in the vault
      const newNote = await this.app.vault.create(targetNotePath, rewrittenContent);

      // 7. Auto open note if configured
      if (this.settings.autoOpenImported) {
        const leaf = this.app.workspace.getLeaf(false);
        if (leaf) {
          await leaf.openFile(newNote);
        }
      }

      return {
        success: true,
        importedNote: newNote,
        importedAssetsCount: importedCount
      };
    } catch (err: any) {
      console.error('Import note error:', err);
      return {
        success: false,
        importedAssetsCount: 0,
        error: err.message || String(err)
      };
    }
  }

  /**
   * Ensure directory hierarchy exists inside the vault
   */
  private async ensureVaultFolderExists(dirPath: string): Promise<void> {
    const parts = normalizePath(dirPath).split('/');
    let current = '';
    for (const part of parts) {
      if (!part) continue;
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        try {
          await this.app.vault.createFolder(current);
        } catch {
          // folder might already exist
        }
      }
    }
  }

  /**
   * Rewrite links from assets/<file> to match the recipient vault's settings
   */
  private rewriteLinksForImport(
    content: string,
    targetNotePath: string,
    importedAssetMap: Map<string, TFile>
  ): string {
    const findMappedAttachment = (rawLink: string): { tfile: TFile; cleanName: string } | null => {
      const clean = cleanLinkPath(rawLink);
      if (importedAssetMap.has(clean)) {
        return { tfile: importedAssetMap.get(clean)!, cleanName: clean };
      }
      const strippedPrefix = clean.replace(/^\.?\/?assets\//, '');
      if (importedAssetMap.has(strippedPrefix)) {
        return { tfile: importedAssetMap.get(strippedPrefix)!, cleanName: strippedPrefix };
      }
      const baseName = path.basename(clean);
      if (importedAssetMap.has(baseName)) {
        return { tfile: importedAssetMap.get(baseName)!, cleanName: baseName };
      }
      try {
        const decoded = decodeURIComponent(clean);
        if (importedAssetMap.has(decoded)) {
          return { tfile: importedAssetMap.get(decoded)!, cleanName: decoded };
        }
      } catch {}
      return null;
    };

    // 1. Markdown links: ![alt](url) or [alt](url)
    content = content.replace(
      /(!?)\[(.*?)\]\(([^\)\s]+)(?:\s+(["'])(.*?)\4)?\)/g,
      (fullMatch, isEmbed, altText, rawUrl, quote, title) => {
        if (/^(?:https?:\/\/|data:|mailto:|ftp:)/i.test(rawUrl)) {
          return fullMatch;
        }
        const mapped = findMappedAttachment(rawUrl);
        if (mapped) {
          const alias = altText || (title ? title : '');
          let generated = this.app.fileManager.generateMarkdownLink(
            mapped.tfile,
            targetNotePath,
            '',
            alias
          );
          if (isEmbed && !generated.startsWith('!')) {
            generated = '!' + generated;
          }
          return generated;
        }
        return fullMatch;
      }
    );

    // 2. WikiLinks: ![[link|alias]] or [[link|alias]]
    content = content.replace(
      /(!?)\[\[([^\]\|\n]+)(?:\|([^\]]*))?\]\]/g,
      (fullMatch, isEmbed, rawLink, alias) => {
        const mapped = findMappedAttachment(rawLink);
        if (mapped) {
          let generated = this.app.fileManager.generateMarkdownLink(
            mapped.tfile,
            targetNotePath,
            '',
            alias || ''
          );
          if (isEmbed && !generated.startsWith('!')) {
            generated = '!' + generated;
          }
          return generated;
        }
        return fullMatch;
      }
    );

    // 3. HTML <img> tags
    content = content.replace(
      /<img\s+([^>]*?)src=["']([^"']+)["']([^>]*?)>/gi,
      (fullMatch, before, src, after) => {
        if (/^(?:https?:\/\/|data:)/i.test(src)) {
          return fullMatch;
        }
        const mapped = findMappedAttachment(src);
        if (mapped) {
          let generated = this.app.fileManager.generateMarkdownLink(
            mapped.tfile,
            targetNotePath,
            '',
            ''
          );
          if (!generated.startsWith('!')) {
            generated = '!' + generated;
          }
          return generated;
        }
        return fullMatch;
      }
    );

    return content;
  }

  /**
   * Find an unused vault path by appending index (e.g. Note (1).md)
   */
  private getUniqueVaultPath(folder: string, baseName: string, ext: string): string {
    let index = 1;
    let candidate = folder ? `${folder}/${baseName}.${ext}` : `${baseName}.${ext}`;
    candidate = normalizePath(candidate);

    while (this.app.vault.getAbstractFileByPath(candidate)) {
      candidate = folder
        ? `${folder}/${baseName} (${index}).${ext}`
        : `${baseName} (${index}).${ext}`;
      candidate = normalizePath(candidate);
      index++;
    }
    return candidate;
  }
}
