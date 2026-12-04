(() => {
  if (window.__voiceNavLoaded) return;
  window.__voiceNavLoaded = true;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const isRoot = (el) => el === document.scrollingElement || el === document.documentElement || el === document.body;

  /* ---------------- toast ---------------- */
  let toastHost, toastEl, toastTimer;
  function toast(text) {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.style.cssText = 'all:initial;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;pointer-events:none;';
      const root = toastHost.attachShadow({ mode: 'closed' });
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'font:14px/1.3 system-ui,sans-serif;background:rgba(20,20,20,.88);color:#fff;padding:8px 14px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.3);transition:opacity .2s;opacity:0;max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      root.appendChild(toastEl);
    }
    if (!toastHost.isConnected) document.documentElement.appendChild(toastHost);
    toastEl.textContent = text;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 1800);
  }

  /* ---------------- scrolling ---------------- */
  let dir = 0, speed = 500, raf = null, lastT = 0, accum = 0, stuck = 0, target = null;

  function isScrollable(el) {
    const cs = getComputedStyle(el);
    return /(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
  }
  function findScrollTarget() {
    let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    while (el && !isRoot(el)) {
      if (isScrollable(el)) return el;
      el = el.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }
  function scrollerBy(dy, behavior = 'instant') {
    const t = target || findScrollTarget();
    if (isRoot(t)) window.scrollBy({ top: dy, behavior });
    else t.scrollBy({ top: dy, behavior });
  }
  function scrollerTo(where) {
    const t = findScrollTarget();
    const top = where === 'top' ? 0 : t.scrollHeight;
    if (isRoot(t)) window.scrollTo({ top, behavior: 'smooth' });
    else t.scrollTo({ top, behavior: 'smooth' });
  }
  function tick(now) {
    if (!dir) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    accum += dir * speed * dt;
    const px = Math.trunc(accum);
    if (px) {
      accum -= px;
      const before = target.scrollTop;
      scrollerBy(px);
      if (target.scrollTop === before) { if (++stuck > 5) { stopScroll(); return; } } else stuck = 0;
    }
    raf = requestAnimationFrame(tick);
  }
  function startScroll(d) {
    stopScroll();
    target = findScrollTarget();
    dir = d; accum = 0; stuck = 0; lastT = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stopScroll() {
    dir = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = null; target = null;
  }
  // Any manual input cancels auto-scroll.
  ['wheel', 'keydown', 'mousedown', 'touchstart'].forEach((ev) =>
    window.addEventListener(ev, () => { if (dir) stopScroll(); }, { passive: true, capture: true }));

  /* ---------------- link hints ---------------- */
  const SELECTOR = [
    'a[href]', 'button', 'input:not([type=hidden])', 'select', 'textarea', 'summary',
    '[role=button]', '[role=link]', '[role=tab]', '[role=menuitem]', '[role=checkbox]', '[role=switch]',
    '[onclick]', '[contenteditable=""]', '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  let hintHost = null, hintRoot = null, hints = [], placing = false;

  function visibleRect(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null;
    const cx = clamp(r.left + r.width / 2, 0, innerWidth - 1);
    const cy = clamp(r.top + r.height / 2, 0, innerHeight - 1);
    const top = document.elementFromPoint(cx, cy);
    if (top && !(el.contains(top) || top.contains(el))) return null; // covered by something else
    return r;
  }
  function placeHints() {
    placing = false;
    for (const h of hints) {
      const r = h.el.getBoundingClientRect();
      const inView = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      h.label.style.display = inView ? 'block' : 'none';
      h.label.style.left = Math.max(0, r.left) + 'px';
      h.label.style.top = Math.max(0, r.top) + 'px';
    }
  }
  const schedulePlace = () => { if (!placing) { placing = true; requestAnimationFrame(placeHints); } };

  function showHints() {
    hideHints();
    stopScroll();
    const found = [];
    for (const el of document.querySelectorAll(SELECTOR)) {
      const r = visibleRect(el);
      if (r) found.push({ el, r });
    }
    found.sort((a, b) => (Math.round(a.r.top / 12) - Math.round(b.r.top / 12)) || (a.r.left - b.r.left));
    if (!found.length) { toast('No clickable items found'); return; }

    hintHost = document.createElement('div');
    hintHost.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    hintRoot = hintHost.attachShadow({ mode: 'closed' });
    found.slice(0, 99).forEach((f, i) => {
      const label = document.createElement('span');
      label.textContent = String(i + 1);
      label.style.cssText = 'position:fixed;font:700 12px/1 ui-monospace,monospace;background:#ffd54a;color:#000;padding:2px 4px;border:1px solid #b38f00;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.4);';
      hintRoot.appendChild(label);
      hints.push({ el: f.el, label });
    });
    document.documentElement.appendChild(hintHost);
    placeHints();
    window.addEventListener('scroll', schedulePlace, true);
    window.addEventListener('resize', schedulePlace);
    toast('Say "click <number>" or "hide links"');
  }
  function hideHints() {
    if (hintHost) hintHost.remove();
    hintHost = hintRoot = null; hints = [];
    window.removeEventListener('scroll', schedulePlace, true);
    window.removeEventListener('resize', schedulePlace);
  }
  function clickHint(n) {
    const h = hints[n - 1];
    if (!h) { toast(hints.length ? `No item ${n}` : 'Say "show links" first'); return; }
    const el = h.el;
    hideHints();
    const tag = el.tagName;
    const typeable = tag === 'TEXTAREA' || el.isContentEditable ||
      (tag === 'INPUT' && !/^(button|submit|reset|checkbox|radio|image|file|color|range)$/i.test(el.type));
    if (typeable || tag === 'SELECT') {
      el.focus();
      toast(typeable ? 'Focused: say "type ..." then "submit"' : 'Focused');
    } else {
      el.focus?.({ preventScroll: true });
      el.click();
    }
  }

  /* ---------------- typing ---------------- */
  function typeText(text) {
    const el = document.activeElement;
    const ok = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    if (!ok) { toast('Focus a text field first (show links, click N)'); return; }
    if (!document.execCommand('insertText', false, text)) {
      if ('value' in el) { el.value += text; el.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  }
  function submit() {
    const el = document.activeElement;
    if (el && el.form) { el.form.requestSubmit(); return; }
    const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true };
    (el || document.body).dispatchEvent(new KeyboardEvent('keydown', opts));
    (el || document.body).dispatchEvent(new KeyboardEvent('keyup', opts));
  }

  /* ---------------- message router ---------------- */
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg) return;
    if (msg.type === 'toast') { toast(msg.text); return; }
    if (msg.type !== 'page') return;
    const { name, arg } = msg.cmd;
    switch (name) {
      case 'scroll': startScroll(arg === 'down' ? 1 : -1); break;
      case 'stop': stopScroll(); break;
      case 'speed':
        speed = clamp(speed * (arg === 'up' ? 1.5 : 1 / 1.5), 100, 4000);
        toast(`Scroll speed ${Math.round(speed)} px/s`);
        break;
      case 'page': stopScroll(); scrollerBy((arg === 'down' ? 1 : -1) * innerHeight * 0.85, 'smooth'); break;
      case 'scroll_to': stopScroll(); scrollerTo(arg); break;
      case 'hints_show': showHints(); break;
      case 'hints_hide': hideHints(); break;
      case 'click': clickHint(arg); break;
      case 'type': typeText(arg); break;
      case 'submit': submit(); break;
    }
  });
})();
