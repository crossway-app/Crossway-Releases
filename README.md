# Crossway

[![Latest release](https://img.shields.io/github/v/release/crossway-app/Crossway-Releases?label=latest%20release)](https://github.com/crossway-app/Crossway-Releases/releases/latest)

**Website: [crosswayapp.com](https://crosswayapp.com/)**

**A fast ⌘Tab window switcher for macOS.**

Crossway replaces the built-in app switcher with one that understands *windows*, not just apps:

- **⌘Tab**: switch apps like the native switcher. Hold a beat longer and previews of the highlighted app's windows appear beneath it, playing live.
- **⌘`**: cycle through the *windows* of the highlighted app and jump straight to the one you want, without touching the trackpad.
- **⌥Tab / ⌥`**: an exposé-style grid of every open window (or just the current app's windows), with window titles and Dock badges.
- Keyboard-first, with full mouse support: hover to select, click to activate, arrow keys work in the app switcher and the grid.
- A quick tap switches right away, with no Crossway window on screen. Crossway's interface only appears when you *hold* the shortcut.

[The feature guide](https://crosswayapp.com/features/) lists every command, setting and privacy promise.

![The Crossway switcher showing app icons with window previews](switcher.png)

## Requirements

- macOS 14 to 27.
- Apple silicon or Intel (the app is universal).

## Download

### [⬇️ Download the latest Crossway.zip](https://github.com/crossway-app/Crossway-Releases/releases/latest/download/Crossway.zip)

Or let an agent install it for you. Paste this into Claude Code, Codex, or another agent:

```
Install Crossway: https://crosswayapp.com/SKILL.md
```

The skill has your agent show you its plan and ask you to confirm before it installs or updates Crossway.

Every build is signed with an Apple Developer ID certificate and notarized by Apple. Older versions and release notes are on the [Releases page](https://github.com/crossway-app/Crossway-Releases/releases).

**Always download in a web browser from this page.** macOS won't open an app that a chat app saved. If that happens, see Troubleshooting below.

## Install

1. Unzip the download (double-click `Crossway.zip`).
2. Drag `Crossway.app` into your `/Applications` folder.
3. Open it. Crossway lives in the **menu bar**. It shows a Dock icon only while one of its windows, such as setup or Settings, is open.
4. Grant the two permissions it asks for in **System Settings → Privacy & Security**:
   - **Accessibility**, to take over ⌘Tab and to raise the window you pick. Newer macOS calls it **Device Control and Data Access**.
   - **Screen Recording**, for the window previews.
5. Follow the in-app setup. Crossway notices each grant and relaunches itself if it needs to.
   In its last group, **Startup and updates**, **Launch at login** is on and **Auto-update**
   is off until you turn it on.

## Privacy

Crossway doesn't record or upload anything. Nothing is saved to disk except your settings, and the new version when you update. Window previews live in memory only. There is no telemetry, and Crossway sends no identifiers.

Crossway only goes online to check GitHub for new versions, and to download one when you click **Update Now**. **Auto-update** is off by default, so Crossway only checks when you ask. You can turn it on or off in Settings.

## Troubleshooting

**"The application “Crossway.app” can't be opened." (a plain dialog with only an OK button)**
This usually means the zip reached your Mac through a chat app, such as WhatsApp or Telegram. macOS won't open an app that a chat app saved. To open Crossway anyway, make sure it is in your Applications folder. Then open Terminal, which is in the Utilities folder inside Applications, paste this command, press Return, and open Crossway again:

```
xattr -r -d com.apple.quarantine /Applications/Crossway.app
```

Next time, download the zip from this page in your browser instead of through a chat app, and this won't happen.

**"Crossway is damaged and can't be opened."**
Your copy of Crossway was changed after it was downloaded, for example re-zipped or only partly copied, so macOS won't open it. To fix it, move Crossway from your Applications folder to the Trash, then download the zip again from this page in your browser.

**"Crossway can't be opened because Apple cannot check it for malicious software."**
On macOS 15 and later, this message reads "Apple could not verify “Crossway” is free of malware that may harm your Mac or compromise your privacy." The cause and the fix are the same as for "Crossway is damaged" above.

**"Crossway requires macOS 14.0 or later."**
Crossway runs on macOS 14 to macOS 27, and this Mac has an older version of macOS. If your Mac can be updated, open **System Settings → General → Software Update** (on macOS 12 or earlier, **System Preferences → Software Update**). When the update is done, open Crossway again.

**"Crossway was not downloaded from the App Store."**
Your Mac is set to open apps from the App Store only. To allow Crossway, open **System Settings → Privacy & Security** and scroll down to Security. On macOS 15 and later, set "Allow applications from" to **App Store & Known Developers**. On macOS 14, set "Allow applications downloaded from" to **App Store and identified developers**. Then open Crossway again.

**⌘Tab does nothing.**
While ⌘Tab is one of its shortcuts, Crossway turns off macOS's own ⌘Tab and turns it back on when it quits. If Crossway was force quit, macOS's ⌘Tab stays off until you open Crossway again.

## Versions and updates

- **To find the version of a download:** the release title on this page shows it, for example *Crossway 2.1*. Each release also has a copy of the zip named with its version, like `Crossway-2.1.zip`.
- **To find which version you have:** click the Crossway icon in the menu bar and choose **Settings**. Your version is shown at the bottom of the Settings window. You can also select Crossway in your Applications folder and press ⌘I. The version is listed in the window that opens.
- **To check if you have the latest version:** click the Crossway icon in the menu bar and choose **Check for Updates**. Crossway tells you whether you have the latest version. The **Check now** button in **Settings → Manage**, under Updates, does the same.
- **To update:** when a newer version is out, click **Update Now**. If the button says **Download**, as in Crossway 2.1.3 and earlier, click it, unzip the file, quit Crossway, drag the new copy into your Applications folder in place of the old one, and open it.
- **To have Crossway check for you:** in **Settings → Manage**, turn on **Auto-update** under Updates and choose how often it checks.

## Terms

Crossway is free to use. The source code is private, and this page is the only official download location, so please link people here rather than re-hosting the zip.
