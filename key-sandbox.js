// @ts-check
// The key-function sandbox page's script (packages/workspace-ui/src/keyfn/sandbox.ts is the page side, and checks what comes
// back). A classic script on purpose: a module script would be a CORS request from this frame's opaque origin.
//
// It does three things only: start a blob worker, hand it the prepared body, seed and level, and pass the worker's answer to the
// parent. The user's function runs in the worker, never on a window's thread. This frame has an opaque origin (no storage, no
// cookies, no access to the page) and its policy allows no network; the page tears the frame down after 100 ms.
'use strict';
(function () {
  var READY = 'plotune-key-ready';
  var RUN = 'plotune-key-run';
  var RESULT = 'plotune-key-result';
  var parentWindow = window.parent;

  var WORKER = [
    '"use strict";',
    'self.onmessage = async function (e) {',
    '  var d = e.data, fn, out;',
    '  try { fn = new Function(d.body)(); } catch (err) { self.postMessage({ ok: false, stage: "compile", error: String((err && err.message) || err) }); return; }',
    '  if (typeof fn !== "function") { self.postMessage({ ok: false, stage: "export", error: fn === null ? "null" : typeof fn }); return; }',
    '  try { out = await fn(d.seed, d.level); } catch (err) { self.postMessage({ ok: false, stage: "throw", error: String((err && err.message) || err) }); return; }',
    '  try { self.postMessage({ ok: true, value: out }); }',
    '  catch (err) { self.postMessage({ ok: true, uncloneable: Object.prototype.toString.call(out).slice(8, -1) }); }',
    '};',
    'self.postMessage({ ready: true });',
  ].join('\n');

  /** @param {Record<string, unknown>} message */
  function send(message) { parentWindow.postMessage(message, '*'); }

  var worker;
  try {
    worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })));
  } catch (err) {
    send({ type: READY, error: String((err && /** @type {Error} */ (err).message) || err) });
    return;
  }
  worker.onmessage = function (e) {
    if (e.data && e.data.ready) { send({ type: READY }); return; }
    var answer = Object.assign({ type: RESULT }, e.data);
    send(answer);
  };
  worker.onerror = function (e) {
    e.preventDefault();
    send({ type: RESULT, ok: false, stage: 'throw', error: e.message || 'error' });
  };
  window.addEventListener('message', function (e) {
    if (e.source !== parentWindow) return;
    var d = e.data;
    if (!d || d.type !== RUN || typeof d.body !== 'string') return;
    worker.postMessage({ body: d.body, seed: d.seed, level: d.level });
  });
})();
