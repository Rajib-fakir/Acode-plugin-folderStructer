import plugin from "../plugin.json";

const DEFAULT_SETTINGS = {
  outputFile: "FOLDER_STRUCTURE.md",
  ignoreDirs: "node_modules, .git, .DS_Store, dist, build",
  autoSync: true,
  pollIntervalMs: 3500,
};

class AcodePlugin {
  baseUrl = "";
  pollTimer = null;
  debounceTimer = null;
  lastSnapshots = new Map();
  isRunning = false;
  sidebarContainer = null;
  boundHandlers = [];
  registeredCommands = [];

  get fsOperation() {
    return acode.require("fsOperation");
  }

  get commands() {
    return acode.require("commands");
  }

  get sideBarApps() {
    return acode.require("sidebarApps");
  }

  get appSettings() {
    return acode.require("settings");
  }

  get settings() {
    const settings = this.appSettings;
    if (!settings.value[plugin.id]) {
      settings.value[plugin.id] = { ...DEFAULT_SETTINGS };
      settings.update(false);
    }
    return { ...DEFAULT_SETTINGS, ...settings.value[plugin.id] };
  }

  updateSetting(key, value) {
    const settings = this.appSettings;
    if (!settings.value[plugin.id]) {
      settings.value[plugin.id] = { ...DEFAULT_SETTINGS };
    }
    settings.value[plugin.id][key] = value;
    settings.update();
  }

  get settingsList() {
    const s = this.settings;
    return {
      list: [
        {
          key: "autoSync",
          text: "Auto-Sync Folder Structure",
          checkbox: !!s.autoSync,
          info: "Automatically update the structure file when files/folders change.",
        },
        {
          key: "outputFile",
          text: "Output Filename",
          value: s.outputFile,
          prompt: "Enter output filename (e.g., FOLDER_STRUCTURE.md)",
          promptType: "text",
        },
        {
          key: "ignoreDirs",
          text: "Ignored Names (comma-separated)",
          value: s.ignoreDirs,
          prompt: "Files/folders to ignore (comma-separated)",
          promptType: "text",
        },
        {
          key: "pollIntervalMs",
          text: "Poll Interval (ms)",
          value: String(s.pollIntervalMs),
          prompt: "Polling interval in milliseconds (min 1500)",
          promptType: "number",
        },
      ],
      cb: (key, value) => {
        if (key === "pollIntervalMs") {
          const parsed = Math.max(
            1500,
            parseInt(value, 10) || DEFAULT_SETTINGS.pollIntervalMs,
          );
          this.updateSetting(key, parsed);
          this.restartPolling();
          return;
        }

        this.updateSetting(key, value);

        if (key === "autoSync") {
          if (value) {
            this.startPolling();
            this.scheduleSync("auto-sync-enabled");
          } else {
            this.stopPolling();
          }
        }

        if (key === "outputFile" || key === "ignoreDirs") {
          this.lastSnapshots.clear();
          this.scheduleSync("settings-changed");
        }
      },
    };
  }

  async init(_page, _cacheFile, _cacheFileUrl) {
    this.registerCommands();
    this.registerSidebarApp();
    this.bindEditorEvents();

    await this.syncAllOpenFolders(this.settings.autoSync);
    if (this.settings.autoSync) {
      this.startPolling();
    }
  }

  async destroy() {
    this.stopPolling();
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    for (const { event, fn } of this.boundHandlers) {
      try {
        editorManager.off(event, fn);
      } catch (_) {}
    }
    this.boundHandlers = [];

    const aceCommands = window.editorManager?.editor?.commands;
    for (const cmd of this.registeredCommands) {
      try {
        if (this.commands && typeof this.commands.remove === "function") {
          this.commands.remove(cmd.id);
        }
      } catch (_) {}
      try {
        if (aceCommands && typeof aceCommands.removeCommand === "function") {
          aceCommands.removeCommand(cmd.name);
        }
      } catch (_) {}
    }
    this.registeredCommands = [];

    try {
      this.sideBarApps.remove?.(`${plugin.id}.panel`);
    } catch (_) {}

    this.lastSnapshots.clear();
  }

  registerCommands() {
    const safeAddCommand = (cmd) => {
      if (this.commands && typeof this.commands.add === "function") {
        this.commands.add(cmd);
        this.registeredCommands.push(cmd);
        return true;
      }
      if (this.commands && typeof this.commands.addCommand === "function") {
        this.commands.addCommand(cmd);
        this.registeredCommands.push(cmd);
        return true;
      }
      const aceCommands = window.editorManager?.editor?.commands;
      if (aceCommands && typeof aceCommands.addCommand === "function") {
        aceCommands.addCommand({
          name: cmd.name,
          exec: () => cmd.exec(),
        });
        this.registeredCommands.push(cmd);
        return true;
      }
      return false;
    };

    safeAddCommand({
      id: `${plugin.id}:rebuild`,
      name: "Folder Structure: Rebuild Now",
      exec: async () => {
        await this.syncAllOpenFolders(true);
        window.toast?.("Folder structure updated", 2500);
      },
    });

    safeAddCommand({
      id: `${plugin.id}:create-preset`,
      name: "Folder Structure: Create Feature Folders",
      exec: async () => {
        const folders = this.getAddedFolders();
        if (!folders.length) {
          window.toast?.("No open folder in sidebar", 2500);
          return;
        }
        await this.createSubfolders(folders[0].url, [
          "src",
          "components",
          "utils",
          "tests",
        ]);
        await this.syncAllOpenFolders(true);
        window.toast?.("Feature folders created", 2500);
      },
    });
  }

  registerSidebarApp() {
    this.sideBarApps.add(
      "folder",
      `${plugin.id}.panel`,
      "Structure",
      (container) => {
        this.sidebarContainer = container;
        container.classList.add("scroll");
        container.style.padding = "10px";
        container.style.overflowY = "auto";
        container.innerHTML = `<p style="opacity:.7">Scanning open folders...</p>`;
      },
      false,
      () => {
        this.scheduleSync("sidebar-select");
      },
    );
  }

  bindEditorEvents() {
    const events = [
      "add-folder",
      "remove-folder",
      "update-folder",
      "new-file",
      "rename-file",
      "save-file",
    ];

    for (const event of events) {
      const fn = () => {
        if (this.settings.autoSync) {
          this.scheduleSync(event);
        }
      };
      editorManager.on(event, fn);
      this.boundHandlers.push({ event, fn });
    }

    const onSwitchFile = (file) => {
      const outputFile = this.settings.outputFile || DEFAULT_SETTINGS.outputFile;
      const active = file || editorManager.activeFile;
      if (active && active.name === outputFile) {
        this.refreshOpenEditorTab(active);
      }
    };
    editorManager.on("switch-file", onSwitchFile);
    this.boundHandlers.push({ event: "switch-file", fn: onSwitchFile });
  }

  async refreshOpenEditorTab(openFile) {
    if (!openFile || !openFile.uri) return;
    try {
      const fs = this.fsOperation(openFile.uri);
      if (await fs.exists()) {
        const latestContent = await fs.readFile("utf8");
        this.applyContentToEditorFile(openFile, latestContent);
      }
    } catch (err) {
      console.error(`[${plugin.id}] tab refresh error:`, err);
    }
  }

  applyContentToEditorFile(openFile, content) {
    if (!openFile || !openFile.session) return;
    const current = openFile.session.getValue();
    if (current === content) return;

    const cursor = openFile.session.selection?.getCursor?.();
    openFile.session.setValue(content);
    if (cursor) {
      try {
        openFile.session.selection.moveToPosition(cursor);
      } catch (_) {}
    }
    if ("isUnsaved" in openFile) {
      openFile.isUnsaved = false;
    }
    try {
      editorManager.emit?.("file-content-changed", openFile);
    } catch (_) {}
  }

  syncOpenTabByUrl(targetUrl, content) {
    const files = Array.isArray(editorManager.files) ? editorManager.files : [];
    const normalizedTarget = targetUrl.replace(/\/+$/, "");

    for (const file of files) {
      const uri = (file.uri || file.location || "").replace(/\/+$/, "");
      if (uri === normalizedTarget) {
        this.applyContentToEditorFile(file, content);
      }
    }
  }

  getAddedFolders() {
    const list = Array.isArray(window.addedFolder) ? window.addedFolder : [];
    return list.filter((f) => f && f.url);
  }

  getIgnoreSet() {
    const raw = this.settings.ignoreDirs || "";
    const set = new Set(
      raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    );
    set.add(this.settings.outputFile || DEFAULT_SETTINGS.outputFile);
    return set;
  }

  scheduleSync(_reason) {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.syncAllOpenFolders(false);
    }, 600);
  }

  startPolling() {
    this.stopPolling();
    const interval = Math.max(
      1500,
      parseInt(this.settings.pollIntervalMs, 10) || DEFAULT_SETTINGS.pollIntervalMs,
    );
    this.pollTimer = setInterval(() => {
      if (this.settings.autoSync) {
        this.syncAllOpenFolders(false);
      }
    }, interval);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  restartPolling() {
    if (this.settings.autoSync) {
      this.startPolling();
    }
  }

  async scanTree(dirUrl, ignoreSet) {
    const fs = this.fsOperation(dirUrl);
    const entries = await fs.lsDir();
    const sorted = [...entries].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const nodes = [];
    for (const item of sorted) {
      if (ignoreSet.has(item.name)) continue;
      if (item.isDirectory) {
        const children = await this.scanTree(item.url, ignoreSet);
        nodes.push({ name: item.name, type: "dir", children });
      } else {
        nodes.push({ name: item.name, type: "file" });
      }
    }
    return nodes;
  }

  renderAsciiTree(rootName, nodes) {
    const lines = [`${rootName}/`];
    const walk = (list, prefix) => {
      list.forEach((node, idx) => {
        const isLast = idx === list.length - 1;
        const connector = isLast ? "└── " : "├── ";
        const nextPrefix = prefix + (isLast ? "    " : "│   ");

        if (node.type === "dir") {
          lines.push(`${prefix}${connector}${node.name}/`);
          walk(node.children, nextPrefix);
        } else {
          lines.push(`${prefix}${connector}${node.name}`);
        }
      });
    };
    walk(nodes, "");
    return lines.join("\n");
  }

  computeSignature(nodes) {
    return JSON.stringify(nodes);
  }

  async writeStructureFile(folderUrl, content) {
    const outputFile = this.settings.outputFile || DEFAULT_SETTINGS.outputFile;
    const baseUrl = folderUrl.replace(/\/+$/, "");
    const targetUrl = `${baseUrl}/${outputFile}`;
    const targetFs = this.fsOperation(targetUrl);
    const exists = await targetFs.exists();

    if (exists) {
      await targetFs.writeFile(content, "utf8");
    } else {
      const parentFs = this.fsOperation(folderUrl);
      await parentFs.createFile(outputFile, content);
    }

    this.syncOpenTabByUrl(targetUrl, content);
  }

  async createSubfolders(folderUrl, names) {
    const base = folderUrl.replace(/\/+$/, "");
    for (const name of names) {
      const dirUrl = `${base}/${name}`;
      const dirFs = this.fsOperation(dirUrl);
      if (!(await dirFs.exists())) {
        await this.fsOperation(base).createDirectory(name);
      }
    }
  }

  renderSidebarPreview(reports) {
    if (!this.sidebarContainer) return;
    if (!reports.length) {
      this.sidebarContainer.innerHTML = `<p style="opacity:.7">No folders open.</p>`;
      return;
    }

    const escapeHtml = (s) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    this.sidebarContainer.innerHTML = reports
      .map(
        (r) => `
          <div style="margin-bottom:14px;">
            <div style="font-weight:600;margin-bottom:6px;">${escapeHtml(r.title)}</div>
            <pre style="font-size:11px;line-height:1.4;white-space:pre;overflow-x:auto;margin:0;">${escapeHtml(r.tree)}</pre>
          </div>
        `,
      )
      .join("");
  }

  async syncAllOpenFolders(force = false) {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      const folders = this.getAddedFolders();
      const ignoreSet = this.getIgnoreSet();
      const reports = [];

      for (const folder of folders) {
        const nodes = await this.scanTree(folder.url, ignoreSet);
        const signature = this.computeSignature(nodes);
        const prev = this.lastSnapshots.get(folder.url);
        const tree = this.renderAsciiTree(folder.title || "project", nodes);

        reports.push({ title: folder.title || folder.url, tree });

        if (force || prev !== signature) {
          this.lastSnapshots.set(folder.url, signature);
          const markdown = `# Folder Structure\n\n\`\`\`text\n${tree}\n\`\`\`\n`;
          await this.writeStructureFile(folder.url, markdown);
          folder.reload?.();
        }
      }

      this.renderSidebarPreview(reports);
    } catch (err) {
      console.error(`[${plugin.id}] sync error:`, err);
    } finally {
      this.isRunning = false;
    }
  }
}

if (window.acode) {
  const acodePlugin = new AcodePlugin();

  acode.setPluginInit(
    plugin.id,
    async (baseUrl, $page, { cacheFileUrl, cacheFile }) => {
      acodePlugin.baseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
      await acodePlugin.init($page, cacheFile, cacheFileUrl);
    },
    acodePlugin.settingsList,
  );

  acode.setPluginUnmount(plugin.id, () => {
    acodePlugin.destroy();
  });
}
