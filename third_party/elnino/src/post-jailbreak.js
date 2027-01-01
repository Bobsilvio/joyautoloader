// Payload Manager handoff after a successful jailbreak, done the way upstream
// does it: the browser navigates to elfldr's ?uri= endpoint and elfldr gets
// the payload itself. The mirror ships upstream's own elfldr unchanged (the
// file its page loads), and that elfldr takes a payload from a URL, which it
// downloads, or from the console's disk, never from a browser POST. Payload
// Payload Manager is therefore in two places: cached under this mirror's
// payloads/ directory for the browser, and stored by the installer as a file
// on the console (same file name: INSTALLER_PLDMGR_NAME in the installer's C
// code, PLDMGR_NAME here).
//
// Two ways:
//  1. Something serves this page (the installer page hosted on a PC, a lab
//     mirror): elfldr downloads the payload from that origin.
//  2. The installed app, offline: nothing serves the page, so elfldr reads the
//     file the installer stored. ?pldfile=1 forces this way, to test it from a
//     served page.
//
// How long to wait for elfldr: it opens its port a few milliseconds after its
// entry point returns, so there is no fixed wait here any more. When this page
// is served over http (the installed app) the page asks elfldr and navigates
// at the first answer, asking again every ELFLDR_PROBE_MS; if elfldr stays
// silent for ELFLDR_RETRY_MS the page navigates anyway, as it always did. An
// https page (lab mirror) cannot ask: the browser blocks the request to
// http://127.0.0.1 before it leaves (mixed content), which looks exactly like
// a closed port, so there the countdown in main.js is the only wait.
const PLDMGR_NAME = 'pldmgr_v0.6.7.elf';
const PLDMGR_ELF = 'payloads/' + PLDMGR_NAME;
const PLDMGR_FILE = 'file:/data/joyautoloader/' + PLDMGR_NAME;
const ELFLDR = 'http://127.0.0.1:9021';
const ORIGIN_PROBE_MS = 500;
const ELFLDR_PROBE_MS = 150;
const ELFLDR_RETRY_MS = 2000;

function sleep_ms(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// True when something is serving this page's origin, i.e. elfldr can download
// the payload from it. /version is in the manifest's NETWORK section, so
// AppCache always asks the network for it: offline the request itself fails.
// Any answer counts, the page's host may not have that route.
async function origin_answers() {
  try {
    await Promise.race([
      fetch('/version', { cache: 'no-store' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ORIGIN_PROBE_MS)),
    ]);
    return true;
  } catch (error) {
    return false;
  }
}

// true when elfldr answers on its port, false when nothing does, null when
// this page cannot tell (https). The request is a GET without ?uri=, so elfldr
// loads nothing: it answers 200 with CORS, then fails to read "file://".
async function elfldr_answers() {
  if (window.location.protocol !== 'http:') return null;
  try {
    await Promise.race([
      fetch(ELFLDR + '/', { mode: 'cors', cache: 'no-store' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ELFLDR_PROBE_MS)),
    ]);
    return true;
  } catch (error) {
    return false;
  }
}

// Resolves once the navigation to elfldr has started.
async function post_jailbreak_handoff() {
  let fromFile = /(?:\?|&)pldfile=1\b/.test(window.location.search);
  if (!fromFile) {
    // Installed app (offline): the page comes from AppCache, no server is
    // running, so skip the origin probe entirely — it would just waste its
    // timeout. navigator.onLine is false when the console has no network,
    // and applicationCache.status === IDLE means the page was served from a
    // cache group, not fetched live.
    var ac = window.applicationCache;
    if (ac && (ac.status === ac.IDLE || ac.status === ac.UPDATEREADY)) {
      fromFile = true;
    } else if (!(await origin_answers())) {
      fromFile = true;
    }
  }

  const started = Date.now();
  while ((await elfldr_answers()) === false) {
    if (Date.now() - started >= ELFLDR_RETRY_MS) {
      logger.info('elfldr is not answering yet: asking for Payload Manager anyway.');
      break;
    }
    await sleep_ms(ELFLDR_PROBE_MS);
  }

  const target = ELFLDR + '/?uri=' +
    encodeURIComponent(fromFile ? PLDMGR_FILE : new URL(PLDMGR_ELF, location.href).href);
  logger.info(fromFile
    ? 'Loading Payload Manager from the file the installer stored on the console.'
    : 'Loading Payload Manager the way upstream does: elfldr downloads it itself.');
  logger.info('via elfldr: ' + target);
  window.location.href = target;
}
