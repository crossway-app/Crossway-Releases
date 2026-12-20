---
name: crossway
description: Install, update, diagnose, or repair Crossway, the free window switcher for macOS, with a helper that checks each release's Apple Developer ID signature and notarization before installing. Use when a user asks a local agent to set up Crossway or keep it up to date on their Mac.
---

# Crossway skill

Crossway is a free window switcher for macOS 14 to 27, on Apple Silicon and Intel, from crosswayapp.com. It replaces the Command-Tab app switcher with one that also shows window previews. Every build is signed with an Apple Developer ID certificate and notarized by Apple, and releases are published on GitHub at https://github.com/crossway-app/Crossway-Releases.

The skill itself is four files in the archive linked below; this page tells you where they are and what they do. You can read each one before installing: [SKILL.md](https://crosswayapp.com/.well-known/agent-skills/crossway/SKILL.md), [scripts/crossway.sh](https://crosswayapp.com/.well-known/agent-skills/crossway/scripts/crossway.sh), [scripts/crossway-native.jxa](https://crosswayapp.com/.well-known/agent-skills/crossway/scripts/crossway-native.jxa), and [references/outcomes.md](https://crosswayapp.com/.well-known/agent-skills/crossway/references/outcomes.md).

## What the helper does

`diagnose` is read-only. `plan` downloads the latest release into a private temporary folder, checks the GitHub asset's SHA-256 and size, Apple's Developer ID signature, notarization and Gatekeeper acceptance, the version, and your macOS version, then prints a checklist and asks for confirmation. `apply` runs only with that plan's ID plus an explicit `--confirmed` flag, checks everything again, and installs.

It installs only to /Applications/Crossway.app or ~/Applications/Crossway.app. It keeps the previous app until the new one is running and puts it back if the install fails; if it cannot do that safely, it stops and leaves both copies in place. It quits only the exact running Crossway process, gracefully. It never uses sudo, never changes Gatekeeper or quarantine policy, never touches privacy permissions, System Settings, or Crossway's preferences, and adds no daemon, login item, or background component of its own. It leaves no ownership or enrollment state, so a manual download from https://github.com/crossway-app/Crossway-Releases/releases/latest/download/Crossway.zip and a drag to Applications keep working alongside it. Crossway asks for Accessibility and Screen Recording when it does not have them yet, and the skill does not grant or change those.

## Installing the skill

1. Download https://crosswayapp.com/.well-known/agent-skills/artifacts/crossway-98b13e649f3b8cf5471a3fdc9ebfd2122d0a3f407bb9d26481dcd1024592048a.zip and unzip it. The filename is the archive's SHA-256, 98b13e649f3b8cf5471a3fdc9ebfd2122d0a3f407bb9d26481dcd1024592048a, and https://crosswayapp.com/.well-known/agent-skills/index.json carries the same digest, so the link always returns the same bytes. That is content addressing, not a signature; the publisher is identified by Apple's Developer ID signature and notarization on the app itself, which the helper checks before installing.
2. Put the unzipped folder, with `SKILL.md` at its root next to `scripts/` and `references/`, at ~/.claude/skills/crossway for Claude Code. Other agents use their own personal-skill folder.
3. Open the installed `SKILL.md` and follow it to install or update the app.

Removing the skill is deleting that folder; nothing else is installed by the skill itself. The scripts also run from whatever folder they are in, so you can unzip them anywhere and run them once without keeping a skill.
