# ElNino Autoloader architecture

This repository installs an offline homescreen app that mirrors
[BreadJS/elnino](https://github.com/BreadJS/elnino) (upstream ElNino: same
exploit logic, shorter kernel-stage waits) under `/elnino/` for PS5 firmware
14.00-14.42 and caches it whole via AppCache. It does not maintain its own
kernel exploit; the chain is vendored under `third_party/elnino`, upstream's
elfldr included, with only the Payload Manager handoff adapted (see below). The
native installer shares `third_party/ps5-webkit-remote-loader`'s installer
helpers (AppCache staging, homescreen shortcut creation, logging, SDK Docker
recipe). This repository provides `include/installer_config.h` for its app
name, title ID, assets and log prefix. Remote-loader has no dependency on this
repository. The installer provides a cache progress bar and automatically
caches ElNino without requiring user intervention.

## Runtime

The cached tree has three parts: the installer page itself, a stable pointer
page used as the homescreen shortcut's target, and the mirrored ElNino chain
under `/elnino/` (including Payload Manager under `/elnino/payloads/`). All of
it is pre-cached via HTML5 AppCache (`cache-<version>.appcache`) and requested
via standard relative URLs, so nothing needs the network once installed.
Opening the app runs the jailbreak automatically (autoload defaults to ON); the
pointer page keeps a START button and an ON/OFF selector for manual control,
and a START IN selector for the countdown before the automatic start (now,
3 s or 5 s; `joy_delay` in localStorage, 3 s by default). The installer page
sets `joy_menu_once` in localStorage at every install, and the launcher then
shows the menu once instead of starting, which keeps the settings reachable
when the countdown is 0 and the menu never appears by itself.

The chain is vendored with these adaptations (the exploit logic is upstream's:
every file is byte-identical except `src/native/boot.fast.js`, where 56 lines
set shorter waits — see `third_party/elnino/README.md`): every script loads
with its exact AppCache manifest path — no cache-busting query strings,
because AppCache matches entries by URL including the query and blocks anything
not listed, even with the local server up — the Payload Manager handoff keeps
upstream's mechanism, a navigation to elfldr's `?uri=` endpoint, pointing at
the page's origin or, offline, at the copy the installer stored on the
console (see `/elnino/src/post-jailbreak.js`), upstream's `elfldr.elf` is
shipped unchanged, and the upstream GitHub Pages
script fallback is removed so the chain can never silently run a different,
unpatched copy from the network. An inline pre-chain error handler in
`/elnino/index.html` prints load failures into the log panel, since the logger
itself lives in `src/core.js`. Upstream's alternative boot scripts
(`boot.original.js`/`boot.js`, selected with `?slow=1`) are not mirrored: they
load `src/poc/payload.js` with a cache-busting query, which AppCache can never
satisfy offline.

ElNino's own `src/main.js` does the actual jailbreak: it detects firmware,
loads the matching offset/calibration files, runs the WebKit exploit and
native boot chain, and on success optionally hands off to Payload Manager when
loaded with `?auto=pldmgr` in the URL (see `post_jailbreak_handoff()` in
`src/post-jailbreak.js`). That query parameter is set only by this project's
own pointer page, never by ElNino unconditionally.

ElNino's own `elfldr.elf` is shipped unchanged (the Makefile checks its
SHA-256 against upstream `c8f63be`): it is the file the upstream page loads,
it listens on port 9021 on every network interface, and it takes a payload
from a URL (`GET /?uri=<url>`: elfldr downloads it itself), from the console's
disk (`GET /?uri=file:/<path>`) or from a raw socket stream. It does not take
a browser POST. So Payload Manager is handed to it from the page's origin
when something serves it (the installer page hosted on a PC, a lab mirror),
and otherwise from the file the installer wrote at `/install` time,
`/data/joyautoloader/pldmgr_v0.6.7.elf`: that is the offline case of the
installed app, since elfldr cannot read the browser's AppCache. Until v2.8 the
build shipped a patched elfldr that accepted a POST and listened on
`127.0.0.1` only, which loaded Payload Manager offline without that file but
closed port 9021 to the network.

The installation and dispatch flow is fully automated:

1. The installer page loads. On supported firmware (14.00-14.42), the cache
   an older release left behind is deleted first (see below), then caching
   starts immediately without user intervention.
2. The server withholds `manifest="/cache-<version>.appcache"` only when the
   requesting firmware is unsupported, stopping AppCache before it begins.
   Supported firmwares are served with the attribute immediately.
3. The ElNino mirror is downloaded whole into AppCache.
4. Once the cache completes, the page checks the `__complete__` marker and
   calls `/install`: the installer writes Payload Manager to
   `/data/joyautoloader/pldmgr_v0.6.7.elf` on the console's disk and creates
   the homescreen shortcut.
5. On subsequent launches from the homescreen, the pointer page
   (`/app/index.html`) counts down and opens the cached
   `/elnino/index.html?auto=pldmgr`, starting the jailbreak offline, then
   Payload Manager: the page has elfldr load the stored file.

The server's only selection logic is deciding per request whether to include
the `manifest="/cache-<version>.appcache"` attribute on `/index.html`. It
stores no selection state in memory or C variables; `firmware_supported()` in
`src/http_server.c` is a pure firmware-range check (14.00-14.42).

The manifest filename carries the build version, so every release forms a
brand-new AppCache group instead of updating the previous one, and a
half-updated cache from an older build can never be completed. The group an
older release left behind is deleted by the installer page itself, before it
starts its own download: the browser takes a page from the oldest group that
has it when it starts cold, so that group would have gone on serving the old
release. The page loads the cached launcher (`/app/index.html`, with AUTOLOAD
switched off for a moment so that it only shows its menu), which makes the
browser re-check the manifest of the group it came from; this installer serves
only its own `/cache-<version>.appcache` and answers 404 for every other, and
a 404 on a manifest makes the browser delete that group. A complete cache of
the current release would be found first, which is why the installer page
never skips the download: every run of the installer caches and installs again.

## Build

- `make all`: stage the installer page,
  stable pointer and the ElNino mirror; generate a compressed C registry and
  AppCache manifest; compile `installer.elf` with the PS5 SDK. The installer
  compiles remote-loader's `installer/common` sources; product-specific main
  loop and HTTP routing stay in this repository. Docker provides the SDK and
  libmicrohttpd from remote-loader's Docker recipe.
- `make dev`: serve the generated cache tree on `localhost:8123`.
- `make clean`: remove generated pages, registry and unversioned artifacts.

Initialize submodules recursively:

```sh
git submodule update --init --recursive
```

`build_release.sh` pins `BUILD_VERSION` once across Docker and HTML/cache
generation, then writes a versioned ELF artifact. GitHub Actions runs the same
script on `workflow_dispatch`.

## Offline installation

The installer serves on `127.0.0.1:18181` only. On supported firmware
(14.00-14.42), caching begins immediately without manual selection prompts.
The page displays AppCache download progress and calls `/install` once caching
completes (`cached`, `noupdate`, or `updateready`). The installer validates the
version marker before creating the homescreen shortcut. Cache errors leave the
installer running and offer a user-confirmed WebKit-data clear; the native
installer then reopens the browser to retry.

The cache layout is:

```text
/index.html                       installer/cache entry
/logo.svg                         installer logo asset
/cache-<version>.appcache         generated manifest (new group per release)
/app/index.html                   stable homescreen pointer
/app/<version>/__complete__       version marker, last in CACHE
/elnino/index.html               mirrored ElNino entry page
/elnino/...                       scripts, firmware data, Payload Manager ELF
/elnino/elfldr.elf                upstream's own elfldr, unchanged
```

The pointer page opens `/elnino/index.html?auto=pldmgr` once the cache is
confirmed complete. The installer serves the ElNino mirror from the same
origin because AppCache cannot directly cache the cross-origin upstream URL.
Partial cache downloads cannot start the app. The HTTP server serves the
mirrored files verbatim; it withholds the installer's manifest attribute only
when the requesting firmware is unsupported, stopping AppCache before it
begins.

`SIMULATE=1|2` and `tools/build_cache_corruption_test_elfs.sh` are available
for hardware testing of failed-cache repair.

## Verification

`make test-native` runs remote-loader's common native helper tests on Linux
(or inside the SDK container). PS5 services are stubbed and all `/user`
filesystem operations are redirected into a temporary tree. The tests cover
installation and updates with two app configurations, embedded resources,
service errors, notifications, browser launch, foreground-user cleanup,
long-log truncation and raw DEFLATE. Native ELF compilation still uses the PS5
SDK.

`SIMULATE=1|2` builds and `tools/build_cache_corruption_test_elfs.sh` cover
failed-cache repair on hardware.

None of this can establish exploit reliability; that needs a PS5 hardware run.
