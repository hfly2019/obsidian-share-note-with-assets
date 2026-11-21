import { App, TFile, TFolder } from 'obsidian';
import * as fs from 'fs';
import * as path from 'path';
import { ShareNoteSettings, ExportResult, FolderExportResult } from './types';
import {
  isAttachmentFile,
  getVaultConfig,
  cleanLinkPath,
  ensureDirSync,
  sanitizeFileName,
  detectObsidianAttachmentSettings,
  getAttachmentExportRelativePath,
  getAllMarkdownFilesInFolder
} from './utils';

export class NoteExporter {
  private app: App;
  private settings: ShareNoteSettings;

  constructor(app: App, settings: ShareNoteSettings) {
    this.app = app;
    this.settings = settings;
  }

  /**
   * Export note and all its referenced attachments to target directory,
   * strictly adhering to the attachment path and naming settings read from Obsidian.
   */
  async exportNote(
    noteFile: TFile,
    baseTargetDir: string,
    createSubfolder: boolean
  ): Promise<ExportResult> {
    try {
      if (!fs.existsSync(baseTargetDir)) {
        ensureDirSync(baseTargetDir);
      }

      // Determine the directory where the .md file will reside
      let finalDir = baseTargetDir;
      if (createSubfolder) {
        const subfolderName = sanitizeFileName(noteFile.basename);
        finalDir = path.join(baseTargetDir, subfolderName);
        ensureDirSync(finalDir);
      }

      // Read note content
      let content = await this.app.vault.read(noteFile);

      // Collect attachments from metadata cache and content
      const attachments = this.collectAttachments(noteFile, content);

      // Automatically read Obsidian attachment path & naming settings
      const detected = detectObsidianAttachmentSettings(this.app);
      const pathTemplate = this.settings.attachmentFolderTemplate || detected.pathTemplate;
      const nameTemplate = this.settings.attachmentNameTemplate || detected.nameTemplate;
      const autoRename = this.settings.autoRenameNonconformingAttachments !== false;
      const preserveSubpaths = this.settings.preserveAssetSubpaths !== false;

      // Copy each attachment to its designated subpath under finalDir
      const copiedMap = new Map<string, string>(); // tfile.path -> relAssetPath (e.g. assets/202611/20261119/att.jpg)
      for (const attachment of attachments) {
        if (!copiedMap.has(attachment.path)) {
          const { relPath } = getAttachmentExportRelativePath(
            attachment,
            noteFile.basename,
            pathTemplate,
            nameTemplate,
            autoRename,
            preserveSubpaths
          );

          const destAssetFullPath = path.join(finalDir, relPath);
          ensureDirSync(path.dirname(destAssetFullPath));

          const data = await this.app.vault.readBinary(attachment);
          fs.writeFileSync(destAssetFullPath, Buffer.from(data));

          copiedMap.set(attachment.path, relPath);
        }
      }

      // Determine target link format
      let useWikilinks = true;
      if (this.settings.exportLinkFormat === 'auto') {
        const vaultUseMarkdownLinks = detected.useMarkdownLinks ?? (!!getVaultConfig(this.app, 'useMarkdownLinks'));
        useWikilinks = !vaultUseMarkdownLinks;
      } else if (this.settings.exportLinkFormat === 'markdown') {
        useWikilinks = false;
      } else {
        useWikilinks = true;
      }

      // Rewrite content to point to the exact relative path of each attachment
      content = this.rewriteLinksForExport(
        noteFile,
        content,
        copiedMap,
        useWikilinks,
        this.settings.relativePrefix
      );

      // Write exported markdown note
      const exportedNotePath = path.join(finalDir, noteFile.name);
      fs.writeFileSync(exportedNotePath, content, 'utf-8');

      return {
        success: true,
        noteFile,
        targetDir: finalDir,
        exportedNotePath,
        exportedAssetsCount: copiedMap.size,
        assetsFolder: path.join(finalDir, 'assets')
      };
    } catch (err: any) {
      console.error('Export note error:', err);
      return {
        success: false,
        noteFile,
        targetDir: baseTargetDir,
        exportedNotePath: '',
        exportedAssetsCount: 0,
        assetsFolder: '',
        error: err.message || String(err)
      };
    }
  }

  /**
   * Export an entire folder of notes and all their referenced attachments to target directory
   */
  async exportFolder(
    folder: TFolder,
    baseTargetDir: string,
    createFolderSubfolder: boolean = true
  ): Promise<FolderExportResult> {
    try {
      if (!fs.existsSync(baseTargetDir)) {
        ensureDirSync(baseTargetDir);
      }

      // Determine final destination directory
      let finalDir = baseTargetDir;
      const baseDirName = path.basename(baseTargetDir);
      if (createFolderSubfolder && baseDirName !== folder.name) {
        finalDir = path.join(baseTargetDir, sanitizeFileName(folder.name));
        ensureDirSync(finalDir);
      }

      // Get all markdown files in the folder
      const noteFiles = getAllMarkdownFilesInFolder(folder);
      if (noteFiles.length === 0) {
        return {
          success: false,
          folder,
          targetDir: finalDir,
          exportedNotesCount: 0,
          exportedAssetsCount: 0,
          assetsFolder: '',
          error: `文件夹《${folder.name}》内未找到任何 Markdown 笔记！`
        };
      }

      // Read Obsidian attachment path & naming settings
      const detected = detectObsidianAttachmentSettings(this.app);
      const pathTemplate = this.settings.attachmentFolderTemplate || detected.pathTemplate;
      const nameTemplate = this.settings.attachmentNameTemplate || detected.nameTemplate;
      const autoRename = this.settings.autoRenameNonconformingAttachments !== false;
      const preserveSubpaths = this.settings.preserveAssetSubpaths !== false;

      // 1. First pass: Collect and copy all attachments from all notes
      const copiedMap = new Map<string, string>(); // tfile.path -> relAssetPath (relative to finalDir)

      for (const noteFile of noteFiles) {
        const content = await this.app.vault.read(noteFile);
        const attachments = this.collectAttachments(noteFile, content);

        for (const attachment of attachments) {
          if (!copiedMap.has(attachment.path)) {
            const { relPath } = getAttachmentExportRelativePath(
              attachment,
              noteFile.basename,
              pathTemplate,
              nameTemplate,
              autoRename,
              preserveSubpaths
            );

            const destAssetFullPath = path.join(finalDir, relPath);
            ensureDirSync(path.dirname(destAssetFullPath));

            const data = await this.app.vault.readBinary(attachment);
            fs.writeFileSync(destAssetFullPath, Buffer.from(data));

            copiedMap.set(attachment.path, relPath);
          }
        }
      }

      // Determine target link format
      let useWikilinks = true;
      if (this.settings.exportLinkFormat === 'auto') {
        const vaultUseMarkdownLinks = detected.useMarkdownLinks ?? (!!getVaultConfig(this.app, 'useMarkdownLinks'));
        useWikilinks = !vaultUseMarkdownLinks;
      } else if (this.settings.exportLinkFormat === 'markdown') {
        useWikilinks = false;
      } else {
        useWikilinks = true;
      }

      // 2. Second pass: Rewrite links and write each markdown file
      for (const noteFile of noteFiles) {
        let content = await this.app.vault.read(noteFile);

        // Calculate relative note path inside folder
        let relNotePath = noteFile.name;
        if (folder.path && folder.path !== '/') {
          if (noteFile.path.startsWith(folder.path + '/')) {
            relNotePath = noteFile.path.substring(folder.path.length + 1);
          }
        } else {
          relNotePath = noteFile.path;
        }

        const destNoteFullPath = path.join(finalDir, relNotePath);
        ensureDirSync(path.dirname(destNoteFullPath));

        // Calculate relative path from note's directory to asset's path
        const noteDir = path.dirname(destNoteFullPath);
        const noteRelCopiedMap = new Map<string, string>();

        for (const [vPath, relAssetPath] of copiedMap.entries()) {
          const assetFullPath = path.join(finalDir, relAssetPath);
          const relFromNote = path.relative(noteDir, assetFullPath).replace(/\\/g, '/');
          noteRelCopiedMap.set(vPath, relFromNote);
        }

        content = this.rewriteLinksForExport(
          noteFile,
          content,
          noteRelCopiedMap,
          useWikilinks,
          this.settings.relativePrefix
        );

        fs.writeFileSync(destNoteFullPath, content, 'utf-8');
      }

      return {
        success: true,
        folder,
        targetDir: finalDir,
        exportedNotesCount: noteFiles.length,
        exportedAssetsCount: copiedMap.size,
        assetsFolder: path.join(finalDir, 'assets')
      };
    } catch (err: any) {
      console.error('Export folder error:', err);
      return {
        success: false,
        folder,
        targetDir: baseTargetDir,
        exportedNotesCount: 0,
        exportedAssetsCount: 0,
        assetsFolder: '',
        error: err.message || String(err)
      };
    }
  }

  /**
   * Collect all attachments referenced in the note
   */
  private collectAttachments(noteFile: TFile, content: string): TFile[] {
    const attachmentFiles: TFile[] = [];
    const addedPaths = new Set<string>();

    const addAttachment = (file: TFile | null) => {
      if (file && isAttachmentFile(file) && !addedPaths.has(file.path)) {
        addedPaths.add(file.path);
        attachmentFiles.push(file);
      }
    };

    // 1. Check metadataCache embeds and links
    const fileCache = this.app.metadataCache.getFileCache(noteFile);
    if (fileCache) {
      if (fileCache.embeds) {
        for (const embed of fileCache.embeds) {
          const clean = cleanLinkPath(embed.link);
          const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
          addAttachment(target);
        }
      }
      if (fileCache.links) {
        for (const link of fileCache.links) {
          const clean = cleanLinkPath(link.link);
          const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
          addAttachment(target);
        }
      }
    }

    // 2. Scan content for WikiLinks: ![[link|alias]] or [[link|alias]]
    const wikiRegex = /(!?\[\[([^\]\|\n]+)(?:\|([^\]]*))?\]\])/g;
    let match: RegExpExecArray | null;
    while ((match = wikiRegex.exec(content)) !== null) {
      const clean = cleanLinkPath(match[2]);
      const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
      addAttachment(target);
    }

    // 3. Scan content for Markdown links: ![alt](url "title") or [alt](url)
    const mdRegex = /(!?\[(.*?)\]\(([^\)\s]+)(?:\s+["'](.*?)["'])?\))/g;
    while ((match = mdRegex.exec(content)) !== null) {
      const rawUrl = match[3];
      if (/^(?:https?:\/\/|data:|mailto:|ftp:)/i.test(rawUrl)) {
        continue;
      }
      const clean = cleanLinkPath(rawUrl);
      const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
      addAttachment(target);
    }

    // 4. Scan content for HTML <img> tags
    const htmlImgRegex = /<img\s+[^>]*src=["']([^"']+)["'][^>]*>/gi;
    while ((match = htmlImgRegex.exec(content)) !== null) {
      const src = match[1];
      if (/^(?:https?:\/\/|data:)/i.test(src)) {
        continue;
      }
      const clean = cleanLinkPath(src);
      const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
      addAttachment(target);
    }

    return attachmentFiles;
  }

  /**
   * Format link path with optional ./ prefix
   */
  private formatLinkPath(relAssetPath: string, relativePrefix: string): string {
    if (relativePrefix === './assets' && relAssetPath.startsWith('assets/')) {
      return './' + relAssetPath;
    }
    return relAssetPath;
  }

  /**
   * Rewrite links in markdown content to match the exported asset subpath
   */
  private rewriteLinksForExport(
    noteFile: TFile,
    content: string,
    copiedMap: Map<string, string>,
    useWikilinks: boolean,
    relativePrefix: string
  ): string {
    // 1. Rewrite Markdown links: ![alt](url) or [alt](url)
    content = content.replace(
      /(!?)\[(.*?)\]\(([^\)\s]+)(?:\s+(["'])(.*?)\4)?\)/g,
      (fullMatch, isEmbed, altText, rawUrl, quote, title) => {
        if (/^(?:https?:\/\/|data:|mailto:|ftp:)/i.test(rawUrl)) {
          return fullMatch;
        }
        const clean = cleanLinkPath(rawUrl);
        const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
        if (target && copiedMap.has(target.path)) {
          const relAssetPath = copiedMap.get(target.path)!;
          const formattedPath = this.formatLinkPath(relAssetPath, relativePrefix);
          const targetUrl = encodeURI(formattedPath);
          const titlePart = title ? ` "${title}"` : '';
          if (useWikilinks) {
            const aliasPart = altText ? `|${altText}` : '';
            return `${isEmbed}[[${formattedPath}${aliasPart}]]`;
          } else {
            return `${isEmbed}[${altText}](${targetUrl}${titlePart})`;
          }
        }
        return fullMatch;
      }
    );

    // 2. Rewrite WikiLinks: ![[link|alias]] or [[link|alias]]
    content = content.replace(
      /(!?)\[\[([^\]\|\n]+)(?:\|([^\]]*))?\]\]/g,
      (fullMatch, isEmbed, rawLink, alias) => {
        const clean = cleanLinkPath(rawLink);
        const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
        if (target && copiedMap.has(target.path)) {
          const relAssetPath = copiedMap.get(target.path)!;
          const formattedPath = this.formatLinkPath(relAssetPath, relativePrefix);
          if (useWikilinks) {
            const aliasPart = alias !== undefined ? `|${alias}` : '';
            return `${isEmbed}[[${formattedPath}${aliasPart}]]`;
          } else {
            const encodedUrl = encodeURI(formattedPath);
            const alt = alias || (isEmbed ? '' : path.basename(relAssetPath));
            return `${isEmbed}[${alt}](${encodedUrl})`;
          }
        }
        return fullMatch;
      }
    );

    // 3. Rewrite HTML <img> tags: <img src="...">
    content = content.replace(
      /<img\s+([^>]*?)src=["']([^"']+)["']([^>]*?)>/gi,
      (fullMatch, before, src, after) => {
        if (/^(?:https?:\/\/|data:)/i.test(src)) {
          return fullMatch;
        }
        const clean = cleanLinkPath(src);
        const target = this.app.metadataCache.getFirstLinkpathDest(clean, noteFile.path);
        if (target && copiedMap.has(target.path)) {
          const relAssetPath = copiedMap.get(target.path)!;
          const formattedPath = this.formatLinkPath(relAssetPath, relativePrefix);
          const newSrc = encodeURI(formattedPath);
          return `<img ${before}src="${newSrc}"${after}>`;
        }
        return fullMatch;
      }
    );

    return content;
  }
}
