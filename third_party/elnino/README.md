# ElNino mirror (offline)

Copy of the ElNino jailbreak chain from
[BreadJS/elnino](https://github.com/BreadJS/elnino), `main` at commit
`c8f63be` (2026-12-27). The installer mirrors it into AppCache and serves it
at `/elnino/`. This repository does not maintain its own kernel exploit: the
exploit's logic is upstream's, only some of its wait times are shorter.

## Identical to upstream (do not edit)

`src/core.js`, `src/firmware/`, `src/webkit/`, `src/native/rop.js`,
`src/native/call.js`, `src/native/arena.js`, `src/userland.js`, `elfldr.elf`,
`LICENSE`. To check a file against upstream:

```sh
curl -s https://raw.githubusercontent.com/BreadJS/elnino/c8f63be06bd127b2af18460a9482a6ba1ca77199/src/native/rop.js | shasum -a 256
shasum -a 256 src/native/rop.js
```

## Upstream logic, shorter waits: `src/native/boot.fast.js`

The native stage is upstream's file with 56 lines changed, every one of them
a number. Nothing else differs, and no line may change that does not set
`p12WaitNs` or call `p12fdSpin`. The file keeps upstream's CRLF line endings
and its comments, which still name the old values.

| Lines | What the wait is for | Upstream | Here |
| --- | --- | --- | --- |
| 2558 | first kernel page scan (GPU PTE warm-up of the donor pages) | 50 ms | 5 ms |
| 5089 | retry scans, same setup | 50 ms | 5 ms |
| 8742 | after the page scan, up to the final phase | 100 ms | 5 ms |
| 9908 | final phase | 100 ms | 5 ms |
| 44 lines | `p12fdSpin(150)` | 150 | 10 |
| 8 lines | `p12fdSpin(100)` | 100 | 50 |

To check:

```sh
curl -s https://raw.githubusercontent.com/BreadJS/elnino/c8f63be06bd127b2af18460a9482a6ba1ca77199/src/native/boot.fast.js \
  | diff - src/native/boot.fast.js | grep '^[<>]'
```

The 56 changed lines print twice (112 lines); every one of them must contain
`p12WaitNs` or `p12fdSpin(`.

`elfldr.elf` is upstream's prebuilt file (SHA-256
`64f883bd4270f5d265df0761913db550dbe9e8910169e2e637033ed954bebea5`; the
Makefile refuses any other). It is the ELF loader the chain runs last: it
listens on port 9021 on every network interface, so payloads can be sent to
the console from another device, and it takes a payload from a URL
(`GET /?uri=<url>`), from the console's disk (`GET /?uri=file:/<path>`) or
from a raw socket stream, not from a browser POST.
Until v2.8 a patched build was shipped instead: it accepted a POST, but it
listened on `127.0.0.1` only, which closed port 9021 to the network.

Measured on a PS5 running 14.42, from loading the page to the end of the
exploit: 7.75 s in one run with exactly these values (30/12/2026, the first
kernel page scan found its pages), 10.0 s with the previous final waits
(10 ms and 35), about 18 s with those of v2.8 to v2.12 (25 ms and 75) and
31 s when all three kernel page scans ran, against 69-71 s with upstream's
values. The page scans' luck does not depend on these numbers: the first
scan goes empty about as often at any of them.

## Adapted for the offline installer

- `index.html`, `styles.css`: this project's page (version tag, elapsed timer,
  RETRY button, pre-chain error surface). It loads `src/main.js` with its
  exact AppCache path and has no network fallback.
- `src/main.js`: upstream's loader with the offline adaptations. Scripts load
  without a cache-busting query, and after the jailbreak the page hands
  Payload Manager to elfldr only with `?auto=pldmgr` (`?nopld=1` skips it):
  the page waits one second and navigates to elfldr's `?uri=` endpoint,
  upstream's own handoff. `src/post-jailbreak.js` is loaded before the chain
  runs, so that after the jailbreak nothing has to be fetched.
- `src/post-jailbreak.js`: that navigation, after checking that something
  serves the page's origin (`/version`, 2 s timeout). elfldr cannot read the
  browser's AppCache, so offline it gets the payload from the copy the
  installer stores on the console at every install, `PLDMGR_FILE` (it must
  equal `INSTALLER_PLDMGR_FILE` in the installer's C code). `?pldfile=1`
  forces the file, to test it from a served page. On an http page (the
  installed app) it first asks elfldr whether its port is open (a GET without
  `uri=`, which loads nothing) and navigates at the first answer, asking again
  every 250 ms; after 4 s without an answer it navigates anyway. An https page
  cannot ask (mixed content), so from a lab mirror the one-second wait in
  `main.js` is all there is.
- `payloads/pldmgr_v0.6.7.elf`: Payload Manager v0.6.7, the `v0.6.7` release file of
  [itsPLK/ps5-payload-manager](https://github.com/itsPLK/ps5-payload-manager)
  (SHA-256 `08a7d721f2f266f292cbb13d64d6b1e21f671b75e8d7c87b2cb098e9ccb844fb`).
  It is the one file here that differs from upstream, which ships v0.6.6; the
  release notes say "Rebuilt with latest SDK (FW 14.42 support)". To change its
  version: replace the file, then change the same name in
  `INSTALLER_PLDMGR_NAME` (`include/installer_config.h`), `PLDMGR_NAME`
  (`src/post-jailbreak.js`), the Makefile's `registry` guard and `.gitignore`.

## Not mirrored

This README (the build does not stage it),
`src/native/boot.js`, `src/native/boot.original.js` and `src/poc/payload.js`
(the `?slow=1` path, which cannot work under AppCache), `project-logo.png`,
`docs/`, `tools/`, `certs/`, `start.sh`.

## Updating

Replace the identical-to-upstream files with the new upstream revision, reapply
the wait values of `src/native/boot.fast.js` on top of the new revision, keep
the adaptations above, put the new upstream `elfldr.elf` in this directory and
its SHA-256 in `ELFLDR_SHA256` in the Makefile, then run `make registry`.
