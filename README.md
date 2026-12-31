<p align="center">
  <img src="./assets/banner.svg" alt="JoyAutoloader — ElNino Offline Jailbreak, Super Fast" width="100%">
</p>

<p align="center">A one-tap <a href="https://github.com/BreadJS/elnino">ElNino</a> jailbreak from the PS5 homescreen, fully offline, on firmware <b>14.00&ndash;14.42</b>.</p>

---

## What it is

JoyAutoloader installs a homescreen app on your PS5. Open it and it runs the
ElNino jailbreak straight from the console &mdash; **no internet, no DNS trick,
no browser setup** &mdash; then hands off to **Payload Manager** so you can load
your payloads.

- **Fully offline after install.** The whole ElNino chain and Payload Manager are
  cached on the console. Nothing is fetched from the network, and no telemetry is
  sent.
- **One tap from the homescreen.** A countdown (NOW / 3 s / 5 s) then the
  jailbreak; `AUTOLOAD` and `START IN` are saved on the console.
- **Fast.** Shortened waits in the native kernel stage for a quicker jailbreak.

## Requirements

A PS5 on firmware **14.00&ndash;14.42**. You must be able to run an ELF on it:
an **ELF loader** or **Payload Manager** reachable at least once (see Install).

## Install

1. **Jailbreak your PS5 at least once**, any way you already use, until an ELF
   loader or Payload Manager is reachable. JoyAutoloader does not replace that
   first jailbreak &mdash; it only makes every later one offline.
2. Download the latest `joyautoloader-elnino_vX.Y.elf` from the
   [Releases](https://github.com/Bobsilvio/joyautoloader/releases) page.
3. Load that ELF on the console (through your ELF loader or Payload Manager).
4. It caches ElNino + Payload Manager, creates the **JoyAutoloader** app on the
   homescreen, and exits.
5. **Reboot once**, then launch **JoyAutoloader** from the homescreen. From now
   on it jailbreaks offline, every time.

## Using it

Open **JoyAutoloader**: it jailbreaks after the countdown and opens Payload
Manager by itself. `CANCEL` during the countdown (or `AUTOLOAD` off) shows the
menu with the START button and the settings.

### 🔄 Self-update through Payload Manager

Every release ships a Payload Manager manifest (`repo.json`) at a fixed URL that
always resolves to the newest build. Add it once in Payload Manager **as a
repository**; running the entry re-installs the latest version, no manual
re-download:

```
https://github.com/Bobsilvio/joyautoloader/releases/latest/download/repo.json
```

### Manual payload chain (`autoload.txt`)

Instead of Payload Manager you can drive payloads from a file:

- Make a directory `ps5_autoloader` with your `.elf` / `.bin` files and an
  `autoload.txt` listing one filename per line (case-sensitive). A line like
  `!1000` waits 1000 ms before the next payload.
- Put `ps5_autoloader` on a USB drive root, or at `/data/ps5_autoloader`.

When an `autoload.txt` is found, Payload Manager is **not** launched
automatically; add `pldmgr.elf` to the list if you want it too.

## For developers

Build the installer ELF with `./build_release.sh` (Docker required); `make dev`
runs a local preview. The native installer base
[ps5-webkit-remote-loader](https://github.com/itsPLK/ps5-webkit-remote-loader)
is **not** included in this repo &mdash; clone it into
`third_party/ps5-webkit-remote-loader` before building. Upstream
[ElNino](https://github.com/BreadJS/elnino)
(exploit logic unmodified; shorter waits in `src/native/boot.fast.js`) is
vendored under `third_party/elnino` and mirrored into AppCache. This project
ships no kernel exploit of its own. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Credits

* **[BreadJS](https://github.com/BreadJS)** & **Ascend** &mdash; [ElNino](https://github.com/BreadJS/elnino), the jailbreak chain this project caches and launches.
* **[eymenhuda](https://github.com/eymenhuda)** &mdash; the monochrome jailbreak page.
* **[john-tornblom](https://github.com/john-tornblom)** &mdash; [ps5-payload-sdk](https://github.com/ps5-payload-dev/sdk/) and elfldr.
* **[itsPLK](https://github.com/itsPLK)** &mdash; [ps5-payload-manager](https://github.com/itsPLK/ps5-payload-manager) and the native installer base ([ps5-webkit-remote-loader](https://github.com/itsPLK/ps5-webkit-remote-loader)).
* Everyone else in the PS5 homebrew scene.

## Disclaimer

Provided as-is for research and development. Use at your own risk; the authors
are not responsible for any damage, data loss, or consequences.

## License

GPL-3.0.
