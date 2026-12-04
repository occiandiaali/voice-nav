// Runs in a hidden offscreen document: the only extension context that can hold
// a long-lived microphone/speech session (service workers can't use SpeechRecognition).

const LANG = 'en-US'; // change to match your accent/region, e.g. 'en-GB', 'en-AU', 'en-NG'

let rec = null;
let stopped = false;
let paused = false;

const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => {});
const status = (state, detail = '') => send({ type: 'status', state, detail });

function dispatch(cmd, heard) {
  if (cmd.name === 'sleep') { paused = true; status('paused'); return; }
  if (cmd.name === 'wake') { paused = false; status('listening'); return; }
  if (paused) return;
  send({ type: 'command', cmd, heard });
}

function startRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { status('error', 'Speech recognition is not available in this browser.'); return; }

  const state = new Map(); // result index -> { consumed, done }
  rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = LANG;
  rec.maxAlternatives = 1;

  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const text = res[0].transcript;
      const st = state.get(i) || { consumed: 0, done: false };
      if (st.done) continue;

      const words = norm(text).split(' ').filter(Boolean);
      const { cmds, consumed } = extractInstant(words, st.consumed);
      st.consumed = consumed;
      cmds.forEach((c) => dispatch(c, text.trim()));

      if (res.isFinal) {
        st.done = true;
        if (st.consumed === 0) {
          const c = parseFinal(text);
          if (c) dispatch(c, text.trim());
        }
      }
      state.set(i, st);
    }
  };

  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      stopped = true;
      status('error', 'not-allowed');
    } else if (e.error === 'network') {
      status('error', 'Network error: speech recognition needs an internet connection.');
    }
    // 'no-speech' and 'aborted' are normal; onend restarts us.
  };

  rec.onend = () => { if (!stopped) setTimeout(startRecognition, 300); };

  try {
    rec.start();
    status(paused ? 'paused' : 'listening');
  } catch (err) {
    setTimeout(startRecognition, 1000);
  }
}

startRecognition();
