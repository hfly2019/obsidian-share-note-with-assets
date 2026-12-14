# Obsidian Share Note with Assets

<div align="center">

[![GitHub Release](https://img.shields.io/github/v/release/hfly2019/obsidian-share-note-with-assets?style=flat-square)](https://github.com/hfly2019/obsidian-share-note-with-assets/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Obsidian Min Version](https://img.shields.io/badge/Obsidian-%3E%3D1.5.0-purple.svg?style=flat-square)](https://obsidian.md)

**[English](README.md) | [中文说明文档](README_CN.md)**

A streamlined Obsidian plugin to export and import Markdown articles along with companion attachments.  
Keeps attachment links auto-aligned with your Obsidian vault conventions without breaking directory structures.

</div>

---

## 🌟 Key Features

### 1. Zero-Friction Export to Specified Directory
- **Extracts All Referenced Attachments**: Images, PDFs, audio, video, and documents.
- **Auto-Detects Vault Rules**: Automatically reads attachment subfolder templates (`assets/{{date:YYYYMM}}/{{date:YYYYMMDD}}`) and naming conventions (`att_{{date:YYYYMMDDHHmmss}}_{{random:{length:6}}}`) configured via plugins like *Custom Attachment Location* or *Image Converter*.
- **Direct & Clean Structure**:
  Exports cleanly into your target directory without unnecessary nesting:
  ```text
  TargetDirectory/
  ├── MyArticle.md
  └── assets/
      ├── 202610/20261020/att_20261020100834_fc5ee2.webp
      └── 202611/20261119/att_20261119101533_4438b5.jpg
  ```
- **Automatic Link Rewriting**:
  All attachment links (both in body text and YAML frontmatter) are rewritten to match relative paths (e.g. `![[assets/202611/20261119/att_xxx.jpg]]`), ensuring the exported note opens with full rendering in any Markdown viewer (Typora, MarkText, VS Code, GitHub).

### 2. Seamless Import back into Vault
- **Recursive Scan**: Scans external companion `assets/` folders and subdirectories.
- **Vault Rule Compliance**: Automatically places incoming attachments into the recipient vault's designated path (e.g., `assets/YYYYMM/YYYYMMDD`).
- **Native Link Normalization**: Converts external links into the recipient vault's preferred format (`relative` / `shortest`, `WikiLinks` / `Markdown links`).
- **Conflict Safeguards**: Configurable conflict resolution (Safe Rename `Note (1).md`, Overwrite, or Skip).

---

## 🚀 Quick Access Points

- **Left Ribbon Icon**: Click the Share icon for quick export (note/folder) or import.
- **Command Palette (`Cmd/Ctrl + P`)**:
  - `Export current note with assets`
  - `Export current folder with assets`
  - `Import shared note with assets`
- **File Explorer Context Menu**:
  - Right-click any `.md` file &rarr; `Share Note with Assets`
  - Right-click any folder &rarr; `Export Folder with Assets` (exports all notes in the folder and referenced assets with deduplication)
  - Right-click any folder &rarr; `Import shared note into this folder`
- **Editor Context Menu**: Right-click inside editor &rarr; `Share Note with Assets`.

---

## ⚙️ Configuration

| Option | Default | Description |
| :--- | :--- | :--- |
| **Default Export Directory** | *Empty* | Pre-configure an export path (e.g., `~/Downloads/Share`). Leave empty to prompt each time. |
| **Create Note Subfolder** | `false` | **Off (Recommended)**: files go directly to the target folder; **On**: wraps into an extra note-named subfolder. |
| **Link Syntax Style** | `Auto` | Follows vault setting (or force WikiLinks `![[...]]` or standard Markdown `![](...)`). |
| **Default Import Location** | `Active Note's Folder` | Where imported notes are placed (`Active Folder`, `Vault Root`, or `Designated Inbox`). |
| **Conflict Strategy** | `Rename` | Safe increment `Note (1).md`, Overwrite, or Skip. |
| **Auto Open on Import** | `true` | Automatically opens imported notes in workspace. |

---

## 🛠️ Development & Building

```bash
# Install dependencies
npm install

# Production build
npm run build
```

## 📄 License

MIT License &copy; 2026 [hfly2019](https://github.com/hfly2019)
