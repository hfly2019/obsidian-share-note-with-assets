import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import ShareNotePlugin from './main';
import { pickDirectory, detectObsidianAttachmentSettings } from './utils';

export class ShareNoteSettingTab extends PluginSettingTab {
  plugin: ShareNotePlugin;

  constructor(app: App, plugin: ShareNotePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    // Plugin Header
    containerEl.createEl('h2', { text: 'Share Note with Assets 设置' });
    const introEl = containerEl.createEl('p', {
      text: '一键导出与导入 Markdown 文章，附件统一整理至 assets/ 并自动对齐知识库规范，轻松实现免配置安全分享。',
      cls: 'setting-item-description'
    });
    introEl.style.marginBottom = '16px';

    // 1. Status Card: 知识库规则智能感知
    this.renderDetectionCard(containerEl);

    // 2. 导出设置 (Export)
    this.renderExportSection(containerEl);

    // 3. 导入设置 (Import)
    this.renderImportSection(containerEl);
  }

  /**
   * 渲染智能感知卡片
   */
  private renderDetectionCard(containerEl: HTMLElement): void {
    const detected = detectObsidianAttachmentSettings(this.app);

    const card = containerEl.createDiv({ cls: 'share-note-status-card' });

    // Header
    const header = card.createDiv({ cls: 'share-note-status-header' });
    const title = header.createDiv({ cls: 'share-note-status-title' });
    title.createEl('span', { text: '🔍 知识库规则智能感知 (Vault Rules)' });

    const reloadBtn = header.createEl('button', { text: '重新同步库设置', cls: 'mod-cta' });
    reloadBtn.onclick = async () => {
      const fresh = detectObsidianAttachmentSettings(this.app);
      this.plugin.settings.attachmentFolderTemplate = fresh.pathTemplate;
      this.plugin.settings.attachmentNameTemplate = fresh.nameTemplate;
      await this.plugin.saveSettings();
      new Notice('✅ 已重新同步 Obsidian 附件路径与命名设置！');
      this.display();
    };

    // Grid of detected rules
    const grid = card.createDiv({ cls: 'share-note-status-grid' });

    // Item 1: 附件路径
    const itemPath = grid.createDiv({ cls: 'share-note-status-item' });
    itemPath.createDiv({ cls: 'share-note-status-item-label', text: '📁 附件分层路径' });
    itemPath.createDiv({
      cls: 'share-note-status-item-value',
      text: this.plugin.settings.attachmentFolderTemplate || detected.pathTemplate
    });
    itemPath.createDiv({ cls: 'share-note-status-source', text: `检测自：${detected.sourcePlugin}` });

    // Item 2: 附件命名
    const itemName = grid.createDiv({ cls: 'share-note-status-item' });
    itemName.createDiv({ cls: 'share-note-status-item-label', text: '🏷️ 附件命名规则' });
    itemName.createDiv({
      cls: 'share-note-status-item-value',
      text: this.plugin.settings.attachmentNameTemplate || detected.nameTemplate
    });
    itemName.createDiv({ cls: 'share-note-status-source', text: '规范命名与去重保护' });

    // Item 3: 链接格式
    const itemLink = grid.createDiv({ cls: 'share-note-status-item' });
    itemLink.createDiv({ cls: 'share-note-status-item-label', text: '🔗 链接语法规范' });
    itemLink.createDiv({
      cls: 'share-note-status-item-value',
      text: `${detected.useMarkdownLinks ? 'Markdown 语法' : 'Wiki 内部链接'} (${detected.linkFormat})`
    });
    itemLink.createDiv({ cls: 'share-note-status-source', text: '自动处理相对层级' });
  }

  /**
   * 渲染导出设置区域
   */
  private renderExportSection(containerEl: HTMLElement): void {
    const heading = containerEl.createEl('h3', { cls: 'share-note-section-heading' });
    heading.createEl('span', { text: '📤 导出设置 (Export)' });

    // 1. 默认导出目录
    new Setting(containerEl)
      .setName('默认导出目录')
      .setDesc('预设导出文章的目标文件夹。若留空，每次导出时会自动弹出系统选择对话框。')
      .addText((text) => {
        text
          .setPlaceholder('/Users/username/Downloads/ShareNotes')
          .setValue(this.plugin.settings.defaultExportPath)
          .onChange(async (val) => {
            this.plugin.settings.defaultExportPath = val.trim();
            await this.plugin.saveSettings();
          });
      })
      .addButton((btn) => {
        btn.setButtonText('浏览...').onClick(async () => {
          const picked = pickDirectory(this.plugin.settings.defaultExportPath);
          if (picked) {
            this.plugin.settings.defaultExportPath = picked;
            await this.plugin.saveSettings();
            this.display();
          }
        });
      });

    // 2. 导出附件链接格式
    const detected = detectObsidianAttachmentSettings(this.app);
    new Setting(containerEl)
      .setName('导出附件链接语法')
      .setDesc('导出的 Markdown 文件中，附件链接使用的语法结构。')
      .addDropdown((dropdown) => {
        dropdown
          .addOption('auto', `自动跟随知识库设置 (当前：${detected.useMarkdownLinks ? 'Markdown' : 'WikiLinks'})`)
          .addOption('wikilink', '强制 Wiki 格式 (![[assets/...]])')
          .addOption('markdown', '强制标准 Markdown 格式 (![](assets/...))')
          .setValue(this.plugin.settings.exportLinkFormat)
          .onChange(async (val: any) => {
            this.plugin.settings.exportLinkFormat = val;
            await this.plugin.saveSettings();
          });
      });

    // 3. 高级导出设置 - 是否创建同名子文件夹
    new Setting(containerEl)
      .setName('创建笔记独立子文件夹')
      .setDesc('关闭（推荐）：文章 .md 与 assets/ 直接平铺在目标目录下；开启：在指定目录下额外包裹一层同名文件夹。')
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.createSubfolder)
          .onChange(async (val) => {
            this.plugin.settings.createSubfolder = val;
            await this.plugin.saveSettings();
          });
      });

    // 4. 相对路径前缀风格
    new Setting(containerEl)
      .setName('相对路径前缀风格')
      .setDesc('导出的 Markdown 文件中，附件路径的起始风格。')
      .addDropdown((dropdown) => {
        dropdown
          .addOption('assets', 'assets/ (简洁推荐)')
          .addOption('./assets', './assets/ (显式同级)')
          .setValue(this.plugin.settings.relativePrefix)
          .onChange(async (val: any) => {
            this.plugin.settings.relativePrefix = val;
            await this.plugin.saveSettings();
          });
      });
  }

  /**
   * 渲染导入设置区域
   */
  private renderImportSection(containerEl: HTMLElement): void {
    const heading = containerEl.createEl('h3', { cls: 'share-note-section-heading' });
    heading.createEl('span', { text: '📥 导入设置 (Import)' });

    // 1. 默认导入位置
    new Setting(containerEl)
      .setName('笔记导入存放位置')
      .setDesc('通过顶部或命令面板导入外部笔记时，笔记放置的目标库目录。右键文件夹导入时不受此设置限制。')
      .addDropdown((dropdown) => {
        dropdown
          .addOption('active-folder', '当前正在浏览的文件所在目录 (推荐)')
          .addOption('vault-root', '知识库根目录 (/)')
          .addOption('custom-folder', '指定固定目录 (如收集箱)')
          .setValue(this.plugin.settings.importLocationMode || 'active-folder')
          .onChange(async (val: any) => {
            this.plugin.settings.importLocationMode = val;
            await this.plugin.saveSettings();
            this.display();
          });
      });

    // 1.1 若选择指定固定目录，显示路径输入
    if (this.plugin.settings.importLocationMode === 'custom-folder') {
      new Setting(containerEl)
        .setName('固定导入目录名称')
        .setDesc('输入知识库内的目录路径（例如：00_Inbox 或 Clips，若不存在将自动创建）。')
        .addText((text) => {
          text
            .setPlaceholder('00_Inbox')
            .setValue(this.plugin.settings.customImportFolder || '')
            .onChange(async (val) => {
              this.plugin.settings.customImportFolder = val.trim();
              await this.plugin.saveSettings();
            });
        });
    }

    // 2. 导入冲突策略
    new Setting(containerEl)
      .setName('文件重名冲突处理')
      .setDesc('当导入的笔记在知识库中已存在同名文件时的处理策略。')
      .addDropdown((dropdown) => {
        dropdown
          .addOption('rename', '自动重命名 (例：Note (1).md，最安全推荐)')
          .addOption('overwrite', '直接覆盖已存在的文件')
          .addOption('skip', '跳过已存在的文件')
          .setValue(this.plugin.settings.importConflictStrategy)
          .onChange(async (val: any) => {
            this.plugin.settings.importConflictStrategy = val;
            await this.plugin.saveSettings();
          });
      });

    // 3. 导入后自动打开笔记
    new Setting(containerEl)
      .setName('导入完成后自动打开笔记')
      .setDesc('笔记与附件导入完成后，自动在工作区中打开该笔记以便即时预览。')
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.autoOpenImported)
          .onChange(async (val) => {
            this.plugin.settings.autoOpenImported = val;
            await this.plugin.saveSettings();
          });
      });

    // 提示框
    const tipBox = containerEl.createDiv({ cls: 'share-note-tip-box' });
    tipBox.createEl('span', {
      text: '💡 导入机制：插件会自动递归扫描外部 assets/ 目录中的所有附件，依据库规则精确归类至 assets/YYYYMM/YYYYMMDD/，并自动适配相对路径，绝不污染或破坏知识库结构。'
    });
  }
}
