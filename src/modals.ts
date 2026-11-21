import { App, Modal, Setting, TFolder, Notice } from 'obsidian';
import { pickDirectory, pickMarkdownFile } from './utils';

export interface DirectoryModalResult {
  targetPath: string;
  createSubfolder: boolean;
}

export class DirectoryPromptModal extends Modal {
  private initialPath: string;
  private createSubfolder: boolean;
  private recentPaths: string[];
  private onConfirm: (result: DirectoryModalResult) => void;
  private targetInput: HTMLInputElement;

  constructor(
    app: App,
    initialPath: string,
    createSubfolder: boolean,
    recentPaths: string[],
    onConfirm: (result: DirectoryModalResult) => void
  ) {
    super(app);
    this.initialPath = initialPath || '';
    this.createSubfolder = createSubfolder;
    this.recentPaths = recentPaths || [];
    this.onConfirm = onConfirm;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('share-note-modal');

    this.titleEl.setText('导出笔记及附件 (Export Note with Assets)');

    contentEl.createEl('p', {
      text: '请选择或输入目标导出目录。导出的文章将保持独立，所有引用的附件将集中存放于 assets 文件夹中。',
      cls: 'share-note-info-box'
    });

    let currentPath = this.initialPath;
    let createSub = this.createSubfolder;

    new Setting(contentEl)
      .setName('目标导出目录 (Target Directory)')
      .setDesc('选择文件系统中的目录')
      .addText((text) => {
        text
          .setPlaceholder('/Users/username/Desktop/ShareNotes')
          .setValue(currentPath)
          .onChange((value) => {
            currentPath = value.trim();
          });
        this.targetInput = text.inputEl;
      })
      .addButton((btn) => {
        btn.setButtonText('浏览...').onClick(() => {
          const picked = pickDirectory(currentPath);
          if (picked) {
            currentPath = picked;
            this.targetInput.value = picked;
          }
        });
      });

    if (this.recentPaths.length > 0) {
      const recentContainer = contentEl.createDiv({ cls: 'share-note-history-container' });
      recentContainer.createEl('div', { text: '最近使用的目录：', cls: 'setting-item-description' });
      const listEl = recentContainer.createDiv({ cls: 'share-note-history-list' });
      for (const p of this.recentPaths) {
        const item = listEl.createDiv({ cls: 'share-note-history-item', text: p });
        item.onclick = () => {
          currentPath = p;
          this.targetInput.value = p;
        };
      }
    }

    new Setting(contentEl)
      .setName('创建笔记同名子文件夹')
      .setDesc('推荐开启：在目标目录下创建同名文件夹（如 NoteName/NoteName.md 与 NoteName/assets/），避免附件散落')
      .addToggle((toggle) => {
        toggle.setValue(createSub).onChange((val) => {
          createSub = val;
        });
      });

    const btnContainer = contentEl.createDiv({ cls: 'share-note-modal-buttons' });

    const cancelBtn = btnContainer.createEl('button', { text: '取消' });
    cancelBtn.onclick = () => this.close();

    const confirmBtn = btnContainer.createEl('button', { text: '确认导出', cls: 'mod-cta' });
    confirmBtn.onclick = () => {
      if (!currentPath) {
        new Notice('请先指定导出目录！');
        return;
      }
      this.close();
      this.onConfirm({ targetPath: currentPath, createSubfolder: createSub });
    };
  }

  onClose() {
    this.contentEl.empty();
  }
}

export class ImportFilePromptModal extends Modal {
  private initialFilePath: string;
  private targetFolder: TFolder;
  private onConfirm: (filePath: string, targetFolder: TFolder) => void;
  private fileInput: HTMLInputElement;

  constructor(
    app: App,
    initialFilePath: string,
    targetFolder: TFolder,
    onConfirm: (filePath: string, targetFolder: TFolder) => void
  ) {
    super(app);
    this.initialFilePath = initialFilePath || '';
    this.targetFolder = targetFolder;
    this.onConfirm = onConfirm;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('share-note-modal');

    this.titleEl.setText('导入分享笔记及附件 (Import Shared Note)');

    contentEl.createEl('p', {
      text: '选择要导入的 Markdown 笔记文件。插件会自动读取同级 assets/ 文件夹中的附件，并根据当前 Obsidian 库的附件设置放置文件及更新链接。',
      cls: 'share-note-info-box'
    });

    let currentFilePath = this.initialFilePath;

    new Setting(contentEl)
      .setName('Markdown 笔记文件')
      .setDesc('选择要导入的外部 .md 文件')
      .addText((text) => {
        text
          .setPlaceholder('/path/to/Article.md')
          .setValue(currentFilePath)
          .onChange((value) => {
            currentFilePath = value.trim();
          });
        this.fileInput = text.inputEl;
      })
      .addButton((btn) => {
        btn.setButtonText('浏览...').onClick(() => {
          const picked = pickMarkdownFile(currentFilePath);
          if (picked) {
            currentFilePath = picked;
            this.fileInput.value = picked;
          }
        });
      });

    new Setting(contentEl)
      .setName('导入至库中目录')
      .setDesc(`笔记将被导入至：${this.targetFolder ? this.targetFolder.path || '/' : '/'}`);

    const btnContainer = contentEl.createDiv({ cls: 'share-note-modal-buttons' });

    const cancelBtn = btnContainer.createEl('button', { text: '取消' });
    cancelBtn.onclick = () => this.close();

    const confirmBtn = btnContainer.createEl('button', { text: '确认导入', cls: 'mod-cta' });
    confirmBtn.onclick = () => {
      if (!currentFilePath) {
        new Notice('请先选择要导入的 Markdown 文件！');
        return;
      }
      this.close();
      this.onConfirm(currentFilePath, this.targetFolder);
    };
  }

  onClose() {
    this.contentEl.empty();
  }
}
