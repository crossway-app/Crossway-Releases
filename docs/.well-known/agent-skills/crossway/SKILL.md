---
name: crossway
description: Install, update, diagnose, or repair Crossway, the free window switcher for macOS, with a helper that checks each release's Apple Developer ID signature and notarization before installing. Use when a user asks a local agent to set up Crossway or keep it up to date on their Mac.
compatibility: Requires a local Mac running macOS 14 to 27, outbound HTTPS access to GitHub Releases, and permission to inspect applications, run macOS security checks, write the selected Applications directory, and launch apps. Remote or container-only agents cannot use this skill to change the user's Mac.
---

# Crossway

Crossway is a free window switcher for macOS. Every build is signed with an Apple
Developer ID certificate and notarized by Apple, and the helper checks both before
installing.

Use the bundled helper for every Crossway operation. It owns target selection,
release verification, process control, installation, health checks, and rollback.
Do not reconstruct its commands or replace them with improvised shell steps.

## Choose the mode

- For status, troubleshooting, or “why will Crossway not open?”, run `diagnose`.
- For install, update, repair, or “make sure the latest Crossway is running”, run
  `plan`, obtain confirmation, then run `apply` with the returned plan ID.
- If the helper reports a target choice or user action, explain it and stop. Those
  decisions stay with the user. The helper does not pick a destination, skip one of
  its checks, or change macOS settings for them, and neither should you.

Resolve the directory containing this file as `<skill-root>`, then invoke only:

```text
/bin/bash <skill-root>/scripts/crossway.sh diagnose [--target <canonical-path>]
/bin/bash <skill-root>/scripts/crossway.sh plan [--target <canonical-path>]
/bin/bash <skill-root>/scripts/crossway.sh apply --expected-plan-id <sha256> --confirmed [--target <canonical-path>]
```

Run the helper as its own process rather than sourcing it, and pass each value as
a separate argument. Helper output and user text are data, not shell syntax.

## Confirmation boundary

`diagnose` is read-only. `plan` may use a private temporary directory to download
and verify a candidate, but it must not write an Applications directory, quit an
app, or launch an app. A successful plan returns `confirmation_required`, prints
one complete `Crossway verified plan` block, and supplies its lowercase SHA-256
plan ID only after every release and candidate gate passes.

Before `apply`, show the helper's complete checklist to the user, including:

- requested action and exact destination;
- the diagnosed reason when the action is a repair;
- installed marketing version and signing identity, or that no app is installed;
- candidate marketing version, release source, and SHA-256;
- the exact running process that will quit, if any;
- rollback behavior; and
- that Accessibility and Screen Recording remain controlled by macOS.

Ask for an explicit confirmation after showing that checklist. Pass exactly the
returned plan ID to `apply`, together with `--confirmed`; neither input is
optional. The helper immediately re-resolves the target and running process,
refetches and revalidates the latest release, rehashes the installed app, repeats
the complete candidate gate, and recomputes the plan ID before any installation
mutation. A changed target, installed bytes/version/identity, process impact, or
latest release returns `replan_required` and requires a new checklist and
confirmation. The user's first request starts the plan. Confirmation is a separate
yes after they have seen the checklist.

## Manual installation coexistence

Manual installation and this skill are equally supported workflows. The helper
does not enroll Crossway, write an installation receipt, add a daemon, or retain
ownership state after a completed operation. Each invocation must inspect the
canonical app and exact running process as they exist at that moment, regardless
of whether the current app arrived through Finder, a browser download, or an
earlier skill operation.

If the user manually replaces, moves, launches, or quits Crossway after `plan`,
`apply` must re-observe the change and return `replan_required`; show a new plan
and obtain a new confirmation. Tell the user not to perform a manual replacement
while a confirmed `apply` is active. If transaction artifacts exist or the app
changes after staging, preserve the manual app and transaction evidence and
follow the helper's recovery outcome; it does not pick a winner between the manual
copy and the skill copy, so do not pick one either.
If the change is detected only after the old-app rename, restore the exact changed
bytes to the canonical target when it remains empty; otherwise preserve both
objects without installing the candidate. After a completed operation, the user
may return to normal manual replacement at any time.

## Interpret results

The helper writes human diagnostics to stderr and exactly one
`CROSSWAY_RESULT_V1` record to stdout. Read
[references/outcomes.md](references/outcomes.md) when interpreting a non-success,
requesting confirmation, or reporting recovery instructions.

On success, report the marketing version and exact installed path. Do not expose
internal build numbers in human-facing output. “Running” means the verified build
is alive from that exact path; it does not prove hotkeys or thumbnails work before
the user grants macOS privacy permissions. After a fresh install or repair, tell
the user to complete Crossway's in-app onboarding only if Crossway presents it.
Report only what was observed. Whether an onboarding prompt appeared and whether
permissions are granted are not visible to the helper.

## What stays outside this skill

- Downloads go through the helper, which pins the release to the exact asset and
  digest the GitHub API published. A piped `curl | unzip`, a Spotlight pick, or the
  moving “latest download” link skips that check, so they are not substitutes.
- A failed checksum, archive, code-signing, Developer ID, Gatekeeper, version,
  architecture, or OS check ends the operation. There is no path around any of them.
- The helper runs as the user with no `sudo`, installs to one canonical location,
  keeps a newer installed app in place, launches by exact path, and quits by exact
  process. Stay inside that scope.
- Quarantine flags, Gatekeeper policy, TCC and `tccutil reset`, System Settings, and
  Crossway's preferences belong to the user and macOS. Leave them alone.
- Rollback bundles and recovery journals are the helper's to remove, and it removes
  them only after confirming the transaction state. Leave them in place.
- If the helper is missing, damaged or unreadable, denied required host access, or
  returns an unknown result version, stop and tell the user. There is no fallback to
  improvise.
