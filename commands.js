// Command grammar. Shared by offscreen.js (browser) and tests (node).

const NUMS = new Map(Object.entries({
  zero: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5,
  six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19,
}));
const TENS = new Map(Object.entries({
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}));

function norm(t) {
  return t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseNumber(s) {
  s = s.trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const w = s.split(/\s+/);
  if (w.length === 1) {
    if (NUMS.has(w[0])) return NUMS.get(w[0]);
    if (TENS.has(w[0])) return TENS.get(w[0]);
  }
  if (w.length === 2 && TENS.has(w[0]) && NUMS.has(w[1]) && NUMS.get(w[1]) > 0 && NUMS.get(w[1]) < 10) {
    return TENS.get(w[0]) + NUMS.get(w[1]);
  }
  return null;
}

// "Instant" commands: fire as soon as the phrase appears in interim results (low latency).
const EXACT = {};
function alias(cmd, ...phrases) { phrases.forEach(p => { EXACT[p] = cmd; }); }

alias({ name: 'scroll', arg: 'down' }, 'scroll down', 'go down');
alias({ name: 'scroll', arg: 'up' }, 'scroll up', 'go up');
alias({ name: 'stop' }, 'stop', 'stop scrolling', 'halt');
alias({ name: 'speed', arg: 'up' }, 'faster', 'speed up');
alias({ name: 'speed', arg: 'down' }, 'slower', 'slow down');
alias({ name: 'page', arg: 'down' }, 'page down');
alias({ name: 'page', arg: 'up' }, 'page up');
alias({ name: 'scroll_to', arg: 'top' }, 'scroll to top', 'go to top', 'top of page');
alias({ name: 'scroll_to', arg: 'bottom' }, 'scroll to bottom', 'go to bottom', 'bottom of page');

alias({ name: 'tab_next' }, 'tab right', 'next tab', 'right tab');
alias({ name: 'tab_prev' }, 'tab left', 'previous tab', 'left tab');
alias({ name: 'tab_close' }, 'close tab', 'close this tab');
alias({ name: 'tab_new' }, 'new tab', 'open tab', 'open new tab');
alias({ name: 'tab_reopen' }, 'reopen tab', 'restore tab');

alias({ name: 'back' }, 'go back');
alias({ name: 'forward' }, 'go forward');
alias({ name: 'reload' }, 'reload', 'refresh', 'reload page');
alias({ name: 'zoom', arg: 'in' }, 'zoom in');
alias({ name: 'zoom', arg: 'out' }, 'zoom out');
alias({ name: 'zoom', arg: 'reset' }, 'reset zoom');

alias({ name: 'hints_show' }, 'show links', 'show numbers', 'show hints');
alias({ name: 'hints_hide' }, 'hide links', 'hide numbers', 'hide hints');
alias({ name: 'submit' }, 'submit', 'press enter');

alias({ name: 'sleep' }, 'pause listening', 'sleep');
alias({ name: 'wake' }, 'wake up', 'resume listening');

// Dictation-style utterances must not trigger instant commands hidden inside them.
function isDictation(words) {
  return words[0] === 'type' || words[0] === 'google' || (words[0] === 'search' && words[1] === 'for');
}

// Streaming matcher: given the words heard so far in one utterance and how many
// were already consumed, return any newly completed instant commands.
function extractInstant(words, consumed) {
  const cmds = [];
  if (isDictation(words)) return { cmds, consumed };
  let c = consumed;
  for (;;) {
    let found = null;
    for (let p = c; p < words.length && !found; p++) {
      for (let k = Math.min(3, words.length - p); k >= 1; k--) {
        const ph = words.slice(p, p + k).join(' ');
        if (Object.prototype.hasOwnProperty.call(EXACT, ph)) { found = { cmd: EXACT[ph], end: p + k }; break; }
      }
    }
    if (!found) break;
    cmds.push(found.cmd);
    c = found.end;
  }
  return { cmds, consumed: c };
}

// Commands with arguments: only evaluated once the utterance is final.
function parseFinal(raw) {
  const r = raw.trim();
  const t = norm(raw);
  let m;
  if ((m = r.match(/^type\s+(.+)$/i))) return { name: 'type', arg: m[1] };
  if ((m = r.match(/^(?:search for|google)\s+(.+)$/i))) return { name: 'search', arg: m[1] };
  if ((m = t.match(/^(?:click|select|press|link|open link)\s+(.+)$/))) {
    const n = parseNumber(m[1]);
    if (n != null) return { name: 'click', arg: n };
  }
  if ((m = t.match(/^(?:go to |switch to )?tab\s+(.+)$/))) {
    const n = parseNumber(m[1]);
    if (n != null) return { name: 'tab_n', arg: n };
  }
  const bare = parseNumber(t);
  if (bare != null && bare > 0) return { name: 'click', arg: bare };
  return null;
}

if (typeof module !== 'undefined') module.exports = { norm, parseNumber, extractInstant, parseFinal, EXACT };
