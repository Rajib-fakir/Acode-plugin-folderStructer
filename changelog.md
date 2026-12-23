# ChangeLogs

All notable changes to **Live Folder Structure** (`com.rajibhasan.folderstructure`) are documented in this file.

## [1.1.2] - Live Tab Sync & Header Refresh
### Added
- Instant live editor tab synchronization (`syncOpenTabByUrl`) so an already-open `FOLDER_STRUCTURE.md` tab updates in place without closing and reopening.
- Automatic refresh on `switch-file` (`refreshOpenEditorTab`) when clicking the structure file's header tab, preserving cursor position and clearing unsaved indicators.

### Changed
- Consolidated duplicate `AcodePlugin` class logic and aligned entry point with `plugin.json` metadata (`import plugin from "../plugin.json"`).

## [1.1.1] - Command Registration Compatibility
### Fixed
- Resolved `commands.add is not a function` across Acode versions by introducing `safeAddCommand` with fallbacks to `commands.addCommand` and Ace editor commands.
- Added tracked command cleanup in `destroy()` to prevent stale entries on unmount.

## [1.1.0] - Plugin Settings & Loop Protection
### Added
- Settings UI integration via `acode.setPluginInit` for **Auto-Sync Folder Structure**, **Output Filename**, **Ignored Names**, and **Poll Interval (ms)**.
- Automatic exclusion of the configured output filename from directory scans to prevent infinite rebuild loops.

## [1.0.0] - Initial Release
### Added
- Recursive ASCII folder tree generation for open folders (`window.addedFolder`).
- Debounced file/folder event listeners plus polling for external changes (such as Termux or file managers).
- Sidebar **Structure** preview panel and quick commands (`Rebuild Now`, `Create Feature Folders`).