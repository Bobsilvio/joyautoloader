//#region Errors
window.onerror = function (message, source, line, column, error) {
  let msg = message;

  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }

  logger.error(msg);
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;

  let msg = err && err.message ? err.message : String(err);

  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }

  logger.error(msg);
};
//#endregion

//#region Loader
const LOAD_TIMEOUT_MS = 15000;
// Offline mirror: every script must load with its exact AppCache manifest
// path. AppCache matches entries by URL including the query string and blocks
// anything neither listed in CACHE nor whitelisted in NETWORK, so a
// cache-busting suffix (upstream's main.js appends ?v=<timestamp>) would break
// every load even with the local server up. Content freshness comes from the
// manifest group swap.
function load_script(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timeout loading script: ${src}`));
    }, LOAD_TIMEOUT_MS);

    function cleanup() {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
    }

    script.src = src;
    script.onload = () => {
      cleanup();
      resolve();
    };
    script.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load script: ${src}`));
    };

    document.head.appendChild(script);
  });
}
//#endregion

//#region Bootstrap
async function main() {
  await load_script('src/core.js');
  logger.init();

  // Payload Manager handoff runs only when this project's pointer button opens
  // the page with ?auto=pldmgr, never unconditionally.
  const auto_load_payload_manager = /(?:\?|&)auto=pldmgr\b/.test(window.location.search);

  version.init();

  await load_script('src/firmware/supported.js');

  if (version.console !== 5) throw new Error(`Unsupported console ${version.console}`);

  // Autodetect firmware, show it under the brand, and gate on the supported list.
  const fw_supported =
    typeof SUPPORTED_FIRMWARES !== 'undefined' && SUPPORTED_FIRMWARES.indexOf(FW_VERSION) !== -1;
  show_firmware(FW_VERSION, fw_supported);

  if (!fw_supported) {
    const list =
      typeof SUPPORTED_FIRMWARES !== 'undefined' ? SUPPORTED_FIRMWARES.join(', ') : '(none)';
    logger.info(`Firmware ${FW_VERSION} is not supported.`);
    logger.info(`Supported: ${list}.`);
    set_status('Unsupported firmware');
    return;
  }

  logger.info(`PS5 firmware ${FW_VERSION} — supported`);

  await load_script(`src/firmware/offsets/${FW_VERSION}.js`);
  if (typeof OFFSETS === 'undefined' || OFFSETS.firmware !== FW_VERSION) {
    throw new Error(`Offsets do not match firmware ${FW_VERSION}`);
  }
  if (OFFSETS.calibrated === false) {
    logger.info(`Offsets: using defaults for ${FW_VERSION}`);
  }
  await load_script(`src/firmware/calibration/${FW_VERSION}.js`);
  if (typeof GEOMETRY === 'undefined' || GEOMETRY.firmware !== FW_VERSION) {
    throw new Error(`Calibration does not match firmware ${FW_VERSION}`);
  }
  if (!GEOMETRY.calibrated) {
    logger.info(`Geometry: using defaults for ${FW_VERSION}`);
  }
  await load_script('src/firmware/impl.js');
  await load_script('src/webkit/arw.js');
  // Upstream's alternative boot script (boot.original.js, selected with
  // ?slow=1|full=1|debug=1) is not mirrored: it loads src/poc/payload.js with
  // a cache-busting query, which AppCache can never satisfy offline.
  await load_script('src/native/boot.fast.js');
  await load_script('src/native/rop.js');
  await load_script('src/native/call.js');
  await load_script('src/native/arena.js');
  await load_script('src/userland.js');
  await load_script('src/webkit/fontranges-entry.js');
  // Loaded before the chain runs, so that once the jailbreak is done opening
  // Payload Manager waits for nothing but the countdown below. It only defines
  // functions; the handoff checks before loading it a second time.
  await load_script('src/post-jailbreak.js');

  const result = await fontranges_main();

  // The WebKit bug has fired by now, so reloading the page cannot recover:
  // tell index.html's RETRY button that the browser has to be reopened first.
  window.__webkit_fired = true;
  if (window.__setTopAccent) window.__setTopAccent(result.ok ? 'success' : 'error');
  if (window.__stopElapsedTimer) window.__stopElapsedTimer();

  if (!result.ok) {
    var failTag = (result.verdict || '').replace(/\|.*/, '');
    var failMsg = 'Exploit failed — restart your PS5 and try again.';
    if (failTag.indexOf('PIPE_SLOT') >= 0 || failTag.indexOf('PIPE_FAIL') >= 0)
      failMsg = 'Race condition — restart your PS5 and try again.';
    else if (failTag.indexOf('GETCONTEXT') >= 0 || failTag.indexOf('STAGE_BOOT') >= 0 || failTag.indexOf('STAGE_STOP') >= 0)
      failMsg = 'Bootstrap failed — restart your PS5 and try again.';
    else if (failTag.indexOf('GPU') >= 0)
      failMsg = 'GPU setup failed — restart your PS5 and try again.';
    else if (failTag.indexOf('UCRED') >= 0 || failTag.indexOf('PROC_BAD') >= 0)
      failMsg = 'Privilege escalation failed — restart your PS5 and try again.';
    else if (failTag.indexOf('VMSPACE') >= 0 || failTag.indexOf('MMAP') >= 0 || failTag.indexOf('MLOCK') >= 0)
      failMsg = 'Memory setup failed — restart your PS5 and try again.';
    logger.error(failMsg);
    return;
  }

  show_success();
  var verdictHuman = result.verdict;
  if (verdictHuman && verdictHuman.indexOf('ALREADY_JAILBROKEN') === 0) verdictHuman = 'Already jailbroken';
  else if (verdictHuman) verdictHuman = 'Jailbreak successful (pid ' + verdictHuman.replace(/\|.*/, '') + ')';
  logger.info(verdictHuman);

  // When the jailbreak was already active, stay on this page with a green
  // banner instead of loading Payload Manager again.
  if (result.verdict && result.verdict.indexOf('ALREADY_JAILBROKEN') === 0) {
    logger.info('Nothing to do — your PS5 is already unlocked.');
    const banner = document.getElementById('success-banner');
    if (banner) banner.textContent = 'Jailbreak Active — already running, nothing to do.';
    return;
  }

  // After the jailbreak, with ?auto=pldmgr (set by this project's pointer
  // page): hand Payload Manager to elfldr through its ?uri= endpoint; see
  // src/post-jailbreak.js. elfldr takes the payload from this page's origin
  // when something serves it, otherwise from the file the installer stored on
  // the console, so it also loads offline. ?nopld=1 skips it for stability
  // testing.
  if (auto_load_payload_manager) {
    if (/(?:\?|&)nopld=1\b/.test(window.location.search)) {
      logger.info('pldmgr autoload skipped (?nopld=1) — console stays on this page.');
      return;
    }
    // No fixed countdown: poll elfldr and navigate as soon as it answers.
    if (typeof post_jailbreak_handoff === 'undefined') await load_script('src/post-jailbreak.js');
    try {
      await post_jailbreak_handoff();
    } catch (pmErr) {
      logger.error('Payload Manager auto-load failed: ' + (pmErr && pmErr.message ? pmErr.message : pmErr));
      show_load_payload_button();
    }
  } else {
    show_load_payload_button();
  }
}

function show_load_payload_button() {
  try {
    const banner = document.getElementById('success-banner');
    if (!banner) return;
    if (document.getElementById('load-payload-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'load-payload-btn';
    btn.textContent = 'LOAD PAYLOAD';
    btn.style.cssText = 'display:block;margin:12px auto 0;padding:14px 40px;font:bold 18px/1 ui-monospace,SFMono-Regular,Menlo,monospace;background:#f5a623;color:#000;border:none;border-radius:8px;cursor:pointer;letter-spacing:.05em;';
    btn.onclick = async function () {
      btn.disabled = true;
      btn.textContent = 'LOADING...';
      try {
        if (typeof post_jailbreak_handoff === 'undefined') await load_script('src/post-jailbreak.js');
        await post_jailbreak_handoff();
        return;
      } catch (e) {
        logger.error('Handoff failed: ' + (e && e.message ? e.message : e));
      }
      btn.disabled = false;
      btn.textContent = 'RETRY PAYLOAD';
    };
    banner.appendChild(btn);
  } catch (ignore) {}
}
//#endregion

//#region Firmware UI
// Shows the autodetected firmware under the brand line and colours it by support.
function show_firmware(fw, supported) {
  try {
    const el = document.getElementById('fw-detect');
    if (!el) return;
    el.textContent = `PS5 firmware ${fw} — ${supported ? 'supported' : 'not supported'}`;
    el.classList.remove('fw-ok', 'fw-bad');
    el.classList.add(supported ? 'fw-ok' : 'fw-bad');
    el.hidden = false;
  } catch (ignore) {}
}

// Updates the console status pill (e.g. "Ready" -> "Unsupported firmware").
function set_status(text) {
  try {
    const t = document.getElementById('status-text');
    if (t) t.textContent = text;
  } catch (ignore) {}
}

// Shown once when the chain succeeds: a success banner at the bottom (the green
// twin of the red restart banner) telling the user the jailbreak is done.
function show_success() {
  try {
    const rb = document.getElementById('restart-banner');
    if (rb) rb.hidden = true;
    if (typeof logger !== 'undefined') logger._restart_shown = true;
    try { localStorage.removeItem('__jb_retry_count'); } catch(e) {}
    const el = document.getElementById('success-banner');
    if (el) {
      el.textContent =
        'Jailbreak complete! ElNino rode the wave all the way in — your PS5 is yours now. Go have some fun.';
      el.hidden = false;
    }
    set_status('Jailbroken');
  } catch (ignore) {}
}

function show_handoff_countdown(seconds) {
  return new Promise((resolve) => {
    try {
      const el = document.getElementById('success-banner');
      if (!el) {
        resolve();
        return;
      }
      const span = document.createElement('span');
      span.id = 'handoff-countdown';
      el.appendChild(span);
      let remaining = seconds;
      const tick = () => {
        if (remaining <= 0) {
          resolve();
          return;
        }
        span.textContent = ` Loading Payload Manager in ${remaining}...`;
        remaining -= 1;
        setTimeout(tick, 1000);
      };
      tick();
    } catch (ignore) {
      resolve();
    }
  });
}

//#endregion

main().catch((error) => logger.error((error && error.stack) || error));
