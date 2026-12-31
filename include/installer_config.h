#pragma once

#include "wkali.h"

/* Settings consumed by remote-loader's shared native installer helpers. */
#define INSTALLER_APP_NAME "JoyAutoloader"
#define INSTALLER_TITLE_ID WKAL_TITLE_ID
#define INSTALLER_LOG_PREFIX "[WKALI]"
#define INSTALLER_PARAM_JSON "assets/param.json"
#define INSTALLER_ICON0_PNG "assets/icon0.png"
/* The manifest is versioned per build; simulate_corrupt compares an exact
 * route, so hand it this build's manifest path. */
#define INSTALLER_CACHE_MANIFEST_ROUTE "/cache-" WKAL_FULL_VERSION ".appcache"
/* Payload Manager, cached by the mirror under payloads/ and also written to
 * the console's disk at every /install: elfldr cannot read the browser's
 * AppCache, so after an offline jailbreak the page has elfldr load this file
 * instead. The name must equal PLDMGR_NAME in
 * third_party/elnino/src/post-jailbreak.js and the file in the mirror's
 * payloads/ directory. */
#define INSTALLER_PLDMGR_NAME "pldmgr_v0.6.7.elf"
#define INSTALLER_PLDMGR_ROUTE "/elnino/payloads/" INSTALLER_PLDMGR_NAME
#define INSTALLER_PLDMGR_FILE "/data/joyautoloader/" INSTALLER_PLDMGR_NAME
