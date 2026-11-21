import {
  Plugin,
  TFile,
  TFolder,
  Notice,
  Menu,
  MenuItem
} from 'obsidian';
import { ShareNoteSettings, DEFAULT_SETTINGS } from './types';
import { ShareNoteSettingTab } from './settings';
import { NoteExporter } from './exporter';
import { NoteImporter } from './importer';
import { DirectoryPromptModal, ImportFilePromptModal } from './modals';
import { pickDirectory, pickMarkdownFile, revealInSystemFolder, detectObsidianAttachmentSettings } from './utils';

export default class ShareNotePlugin extends Plugin {
  settings: ShareNoteSettings;
  exporter: NoteExporter;
  importer: NoteImporter;

  async onload() {
    await this.loadSettings();

    this.exporter = new NoteExporter(this.app, this.settings);
    this.importer = new NoteImporter(this.app, this.settings);

    // Add Settings Tab
    this.addSettingTab(new ShareNoteSettingTab(this.app, this));

    // Ribbon Icon
    this.addRibbonIcon('share-2', '快速分享笔记与附件 (Share Note)', (evt: MouseEvent) => {
      const menu = new Menu();

      menu.addItem((item: MenuItem) => {
        item
          .setTitle('导出当前笔记及附件')
          .setIcon('upload')
          .onClick(() => {
            const activeFile = this.app.workspace.getActiveFile();
            if (activeFile && activeFile.extension === 'md') {
              this.handleExportNote(activeFile);
            } else {
              new Notice('请先打开或选中一篇 Markdown 笔记！');
            }
          });
      });

      menu.addItem((item: MenuItem) => {
        item
          .setTitle('导出当前文件夹及附件')
          .setIcon('folder-up')
          .onClick(() => {
            const activeFile = this.app.workspace.getActiveFile();
            const folder = activeFile?.parent || this.app.vault.getRoot();
            if (folder instanceof TFolder) {
              this.handleExportFolder(folder);
            }
          });
      });

      menu.addItem((item: MenuItem) => {
        item
          .setTitle('导入分享笔记及附件')
          .setIcon('download')
          .onClick(() => {
            this.handleImportNote();
          });
      });

      menu.showAtMouseEvent(evt);
    });

    // Command 1: Export Current Note
    this.addCommand({
      id: 'export-current-note-with-assets',
      name: '导出当前笔记及附件 (Export current note with assets)',
      checkCallback: (checking: boolean) => {
        const activeFile = this.app.workspace.getActiveFile();
        if (activeFile && activeFile.extension === 'md') {
          if (!checking) {
            this.handleExportNote(activeFile);
          }
          return true;
        }
        return false;
      }
    });

    // Command 2: Export Current Folder
    this.addCommand({
      id: 'export-current-folder-with-assets',
      name: '导出当前笔记所在文件夹及附件 (Export folder with assets)',
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        const folder = activeFile?.parent || this.app.vault.getRoot();
        if (folder instanceof TFolder) {
          this.handleExportFolder(folder);
        }
      }
    });

    // Command 3: Import Note
    this.addCommand({
      id: 'import-shared-note-with-assets',
      name: '导入分享笔记及附件 (Import shared note with assets)',
      callback: () => {
        this.handleImportNote();
      }
    });

    // File Explorer Context Menu
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (file instanceof TFile && file.extension === 'md') {
          menu.addItem((item) => {
            item
              .setTitle('导出笔记及附件 (Share Note)')
              .setIcon('share-2')
              .setSection('action')
              .onClick(() => {
                this.handleExportNote(file);
              });
          });
        } else if (file instanceof TFolder) {
          menu.addItem((item) => {
            item
              .setTitle('导出此文件夹及附件 (Export Folder)')
              .setIcon('folder-up')
              .setSection('action')
              .onClick(() => {
                this.handleExportFolder(file);
              });
          });
          menu.addItem((item) => {
            item
              .setTitle('导入分享笔记至此文件夹')
              .setIcon('download')
              .setSection('action')
              .onClick(() => {
                this.handleImportNote(file);
              });
          });
        }
      })
    );

    // Editor Context Menu
    this.registerEvent(
      this.app.workspace.on('editor-menu', (menu, editor, view) => {
        if (view.file && view.file.extension === 'md') {
          menu.addItem((item) => {
            item
              .setTitle('导出此笔记及附件 (Share Note)')
              .setIcon('share-2')
              .onClick(() => {
                this.handleExportNote(view.file);
              });
          });
        }
      })
    );
  }

  onunload() {}

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    const detected = detectObsidianAttachmentSettings(this.app);
    if (!this.settings.attachmentFolderTemplate) {
      this.settings.attachmentFolderTemplate = detected.pathTemplate;
    }
    if (!this.settings.attachmentNameTemplate) {
      this.settings.attachmentNameTemplate = detected.nameTemplate;
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
    // Refresh instances with updated settings
    this.exporter = new NoteExporter(this.app, this.settings);
    this.importer = new NoteImporter(this.app, this.settings);
  }

  /**
   * Handle exporting a note
   */
  async handleExportNote(file: TFile) {
    // If default path is not set, or user wants to specify directory
    let targetPath = this.settings.defaultExportPath;
    let createSub = this.settings.createSubfolder;

    // Open directory picker or prompt modal
    const executeExport = async (destPath: string, createSubfolder: boolean) => {
      new Notice(`正在导出笔记《${file.basename}》...`);
      const result = await this.exporter.exportNote(file, destPath, createSubfolder);
      if (result.success) {
        // Record recent path
        if (!this.settings.recentExportPaths.includes(destPath)) {
          this.settings.recentExportPaths.unshift(destPath);
          if (this.settings.recentExportPaths.length > 5) {
            this.settings.recentExportPaths.pop();
          }
          await this.saveSettings();
        }

        const notice = new Notice(
          `导出成功！已将《${file.name}》及 ${result.exportedAssetsCount} 个附件导出至：\n${result.targetDir}\n\n(点击此处在文件管理器中打开)`,
          10000
        );
        (notice as any).noticeEl.style.cursor = 'pointer';
        (notice as any).noticeEl.onclick = () => {
          revealInSystemFolder(result.targetDir);
        };
      } else {
        new Notice(`导出失败：${result.error}`, 7000);
      }
    };

    if (!targetPath) {
      // Try opening native directory picker first
      const picked = pickDirectory(undefined, `导出《${file.name}》- 选择目标目录`);
      if (picked) {
        await executeExport(picked, createSub);
        return;
      }

      // If picker cancelled or failed, fallback to modal prompt
      new DirectoryPromptModal(
        this.app,
        targetPath,
        createSub,
        this.settings.recentExportPaths,
        async (res) => {
          await executeExport(res.targetPath, res.createSubfolder);
        }
      ).open();
    } else {
      await executeExport(targetPath, createSub);
    }
  }

  /**
   * Handle exporting an entire folder
   */
  async handleExportFolder(folder: TFolder) {
    const executeExport = async (destPath: string, createSub: boolean) => {
      new Notice(`正在扫描并导出文件夹《${folder.name}》...`);
      const result = await this.exporter.exportFolder(folder, destPath, createSub);
      if (result.success) {
        if (!this.settings.recentExportPaths.includes(destPath)) {
          this.settings.recentExportPaths.unshift(destPath);
          if (this.settings.recentExportPaths.length > 5) {
            this.settings.recentExportPaths.pop();
          }
          await this.saveSettings();
        }

        const notice = new Notice(
          `导出成功！已将文件夹《${folder.name}》（${result.exportedNotesCount} 篇笔记、${result.exportedAssetsCount} 个附件）导出至：\n${result.targetDir}\n\n(点击此处在文件管理器中打开)`,
          10000
        );
        (notice as any).noticeEl.style.cursor = 'pointer';
        (notice as any).noticeEl.onclick = () => {
          revealInSystemFolder(result.targetDir);
        };
      } else {
        new Notice(`导出失败：${result.error}`, 7000);
      }
    };

    let targetPath = this.settings.defaultExportPath;
    if (!targetPath) {
      const picked = pickDirectory(undefined, `导出文件夹《${folder.name}》- 选择目标目录`);
      if (picked) {
        await executeExport(picked, true);
        return;
      }

      new DirectoryPromptModal(
        this.app,
        targetPath,
        true,
        this.settings.recentExportPaths,
        async (res) => {
          await executeExport(res.targetPath, res.createSubfolder);
        }
      ).open();
    } else {
      await executeExport(targetPath, true);
    }
  }

  /**
   * Handle importing a note
   */
  async handleImportNote(targetFolder?: TFolder) {
    // Determine destination folder inside vault
    let destFolder = targetFolder;
    if (!destFolder) {
      if (this.settings.importLocationMode === 'vault-root') {
        destFolder = this.app.vault.getRoot();
      } else if (this.settings.importLocationMode === 'custom-folder' && this.settings.customImportFolder) {
        const norm = normalizePath(this.settings.customImportFolder);
        const f = this.app.vault.getAbstractFileByPath(norm);
        if (f instanceof TFolder) {
          destFolder = f;
        }
      }
      if (!destFolder) {
        const activeFile = this.app.workspace.getActiveFile();
        destFolder = activeFile?.parent || this.app.vault.getRoot();
      }
    }

    const executeImport = async (filePath: string, folder: TFolder) => {
      new Notice(`正在导入笔记...`);
      const result = await this.importer.importNote(filePath, folder);
      if (result.success && result.importedNote) {
        new Notice(
          `导入成功！笔记《${result.importedNote.name}》及 ${result.importedAssetsCount} 个附件已导入库中。`,
          6000
        );
      } else {
        new Notice(`导入失败：${result.error}`, 7000);
      }
    };

    // Try opening native file picker first
    const pickedFile = pickMarkdownFile(undefined, '选择要导入的 Markdown 笔记');
    if (pickedFile) {
      await executeImport(pickedFile, destFolder);
      return;
    }

    // Fallback modal if picker cancelled or failed
    new ImportFilePromptModal(
      this.app,
      '',
      destFolder,
      async (filePath, folder) => {
        await executeImport(filePath, folder);
      }
    ).open();
  }
}
