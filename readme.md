# Live Folder Structure (Acode Plugin)

An Acode editor plugin that automatically generates and keeps your project's folder structure up to date in a Markdown file whenever you add, rename, delete, or modify files inside any open folder.

---

## ✨ Features

- **Auto-Sync**: Watches all open folders (`window.addedFolder`) using Acode editor events and debounced polling—detects changes made both inside Acode and from external tools like Termux or file managers.
- **Live Tab Sync**: Automatically refreshes the content of an already-open `FOLDER_STRUCTURE.md` tab when changes occur or when you switch back to its header tab—no need to close and reopen the file.
- **Sidebar Preview**: Adds a dedicated **Structure** panel inside Acode's sidebar showing a live ASCII tree of all open folders.
- **Quick Commands**:
  - `Folder Structure: Rebuild Now` — Force an immediate rebuild for all open folders.
  - `Folder Structure: Create Feature Folders` — Quickly scaffold `src`, `components`, `utils`, and `tests` inside the active folder.
- **Customizable Settings**: Configure the output filename, ignored folders/files, poll interval, and auto-sync toggle directly from **Settings → Plugins → Live Folder Structure**.
- **Safe Loop Protection**: Your configured output filename is automatically excluded from scanning so writing the file never triggers an infinite rebuild loop.

---

## 📸 Visual Preview (Folder Structure Example)

Below is an example of how your generated `FOLDER_STRUCTURE.md` output looks in Acode:

![Folder Structure Preview](https://dummyimage.com/800x420/1e1e2e/cdd6f4.png&text=FOLDER_STRUCTURE.md+Live+Preview)

### Example Output (`FOLDER_STRUCTURE.md`)

```text
my-acode-project/
├── dist/
│   └── main.js
├── src/
│   ├── components/
│   │   └── sidebar.js
│   ├── utils/
│   │   └── tree.js
│   └── main.js
├── esbuild.config.mjs
├── pack-zip.js
├── plugin.json
└── README.md
```

---

## 🛠️ Plugin Project Structure

```text
acode-folder-structure/
├── src/
│   └── main.js
├── dist/
│   └── main.js
├── esbuild.config.mjs
├── pack-zip.js
├── plugin.json
└── README.md
```

---

## ⚙️ Settings

Open **Acode → Settings → Plugins → Live Folder Structure** to customize:

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Auto-Sync Folder Structure** | `true` | Automatically update the structure file when files or folders change. |
| **Output Filename** | `FOLDER_STRUCTURE.md` | Name of the generated file inside each open folder. |
| **Ignored Names** | `node_modules, .git, .DS_Store, dist, build` | Comma-separated list of files/folders to skip during scanning. |
| **Poll Interval (ms)** | `3500` | How often to check for external changes (minimum `1500` ms). |

---

## 📦 Installation

### Option 1: Install from ZIP
1. Download or build the plugin `.zip` file (ensure `plugin.json` is at the root of the archive).
2. Open **Acode → Settings → Plugins**.
3. Tap **+** (or **Local**) and select the `.zip` file.
4. Restart Acode if needed and open any folder in the sidebar.

### Option 2: Build from Source
```bash
npm install
npm run build
```
If you are running on Android/Termux and hit a `uv_interface_addresses` error during dev server startup, use:
```bash
SKIP_NET_INTERFACES=1 node esbuild.config.mjs --serve
```

---

## 👤 Author

- **Rajib Hasan**