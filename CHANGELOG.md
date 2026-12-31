# Changelog

All notable changes to this project will be documented in this file.

## [v2.16] - 2026-12-31

First public release.

### Features
* **Offline after a one-time install.** The ElNino chain and Payload Manager
  are mirrored to the console; no external network calls and no telemetry
  (beacons off by default). Only the very first jailbreak uses the network.
* **JoyAutoloader — "ElNino Offline Jailbreak Super Fast".** Branded installer
  and launcher, on PS5 firmware 14.00–14.42.
* **Payload Manager self-update.** Every release publishes a `repo.json`
  manifest at a fixed `/releases/latest/download/repo.json` URL; add it once in
  Payload Manager and it always resolves to the latest build.
* **Fast kernel stage.** Shortened waits in the ElNino native stage for a
  quicker jailbreak.
