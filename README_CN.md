# Obsidian Share Note with Assets (分享笔记与附件助手)

<div align="center">

[![GitHub Release](https://img.shields.io/github/v/release/hfly2019/obsidian-share-note-with-assets?style=flat-square)](https://github.com/hfly2019/obsidian-share-note-with-assets/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Obsidian Min Version](https://img.shields.io/badge/Obsidian-%3E%3D1.5.0-purple.svg?style=flat-square)](https://obsidian.md)

**[中文说明文档](README_CN.md) | [English](README.md)**

为 Obsidian 量身打造的文章分享与迁移助手。  
导出与导入 Markdown 文章及其附件，自动读取知识库规则并保持相对链接一致，绝不破坏目录规范。

</div>

---

## 🌟 核心特性

### 1. 免配置一键导出至指定目录
- **完整提取引用附件**：支持提取图片、PDF、音视频及常规文件；
- **智能读取知识库规则**：
  自动读取库内的分层路径规则（如 `assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}`）与命名规范（如 `att_{{date:YYYYMMDDHHmmss}}_{{random:{length:6}}}`，兼容 *Custom Attachment Location* 与 *Image Converter* 插件）；
- **扁平整洁，拒绝多余套娃**：
  文章与附件直接平铺保存在目标目录中，方便直接查看与外发：
  ```text
  导出目标目录/
  ├── 我的文章.md
  └── assets/
      ├── 202610/20261020/att_20261020100834_fc5ee2.webp
      └── 202611/20261119/att_20261119101533_4438b5.jpg
  ```
- **自动对齐相对链接**：
  无论是正文还是 YAML frontmatter（如 `image:` 属性），链接自动重写为相对路径（如 `![[assets/202611/20261119/att_xxx.jpg]]`），无论使用 Typora、MarkText、VS Code 还是发送给他人，均可直接离线渲染，绝不丢图。

### 2. 无缝导入外部笔记回知识库
- **递归扫描外部附件**：自动扫描外部 companion `assets/` 及其子目录；
- **严格遵循接收库规则**：依据接收方知识库规则，将附件归类到 `assets/YYYYMM/YYYYMMDD`；
- **自动修正相对链接**：调用 Obsidian 官方引擎，根据新笔记在库中的位置自动生成正确的相对路径链接；
- **多重安全保护**：支持重名自动递增命名（如 `笔记 (1).md`），绝不破坏或覆盖库中既有笔记。

---

## 🚀 便捷使用入口

- **左侧功能区图标 (Ribbon Icon)**：点击分享图标，快速选择导出当前笔记、导出当前文件夹或导入外部笔记；
- **命令面板 (`Cmd/Ctrl + P`)**：
  - `导出当前笔记及附件 (Export current note with assets)`
  - `导出当前笔记所在文件夹及附件 (Export folder with assets)`
  - `导入分享笔记及附件 (Import shared note with assets)`
- **文件列表右键菜单**：
  - 右键任意 `.md` 文件 &rarr; `导出笔记及附件 (Share Note)`
  - 右键任意文件夹 &rarr; `导出此文件夹及附件 (Export Folder)`（批量递归导出文件夹内全部笔记及引用的所有附件并自动去重）
  - 右键任意文件夹 &rarr; `导入分享笔记至此文件夹`
- **编辑器右键菜单**：右键编辑正文 &rarr; `导出此笔记及附件`。

---

## ⚙️ 插件设置说明

| 设置项 | 默认值 | 详细说明 |
| :--- | :--- | :--- |
| **顶部感知看板** | 实时显示 | 动态展示当前读取自知识库的附件分层路径、命名规范与链接模式，支持一键重新同步。 |
| **默认导出目录** | 留空 | 预设导出的目标文件夹。留空则每次导出自动弹出系统选择窗口。 |
| **创建笔记独立子文件夹** | `关闭 (false)` | **关闭（推荐）**：文章与 `assets/` 直接平铺在目标目录；**开启**：额外包裹一层同名文件夹。 |
| **导出附件链接语法** | `自动跟随库设置` | 可选：自动跟随、强制 Wiki 格式 (`![[...]]`)、强制标准 Markdown (`![](...)`)。 |
| **笔记导入存放位置** | `当前激活文件目录` | 导入时的落脚点（可选：当前激活目录、知识库根目录、或固定收集箱如 `00_Inbox`）。 |
| **重名冲突处理** | `自动重命名` | 遇同名文件时：自动重命名（例 `Note (1).md`）、直接覆盖或跳过。 |
| **导入后自动打开笔记** | `开启 (true)` | 导入完成后自动在工作区展开该笔记以便即时预览。 |

---

## 🛠️ 本地构建

```bash
# 安装依赖
npm install

# 生产编译
npm run build
```

## 🙏 致谢与修复说明

本插件的附件路径／命名 token 语义（`{{date:...}}` 与 `{{random:{length:6}}}`）移植自优秀的 **[Custom Attachment Location](https://github.com/mnaoumov/obsidian-custom-attachment-location)** 插件 —— 由 [RainCat1998](https://github.com/RainCat1998) 创建、[Michael Naumov / mnaoumov](https://github.com/mnaoumov) 维护（[项目主页](https://mnaoumov.dev/obsidian-custom-attachment-location/)），感谢他们的工作。

**修复原因：** 本插件此前默认模板为空字符串，随机附件名使用小写十六进制，与 Custom Attachment Location 实际生成的命名规则不一致。我们按其参考实现移植了 token 行为 —— `{{date:FORMAT}}` 使用 moment.js 格式化，`{{random:{length:6}}}` 生成 6 位 `0-9A-Z` 字符 —— 使导出／导入的附件严格遵循知识库既定的附件规范。参考插件采用 MIT 许可证（允许修改），其版权与许可声明保留在 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

---

## 📄 开源许可证

本项目基于 MIT 许可证开源 &copy; 2026 [hfly2019](https://github.com/hfly2019)
