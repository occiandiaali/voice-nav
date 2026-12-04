# Voice Navigator (MVP)

Hands-free Chrome/Edge control via voice. Manifest V3.

## Install (developer mode)
1. Unzip this folder.
2. Open chrome://extensions, enable **Developer mode**, click **Load unpacked**, select the folder.
3. The setup page opens: click **Grant microphone access**.
4. Click the toolbar icon (pin it via the puzzle menu). Badge "ON" = listening.

## Architecture
- `offscreen.js`: hidden page that runs continuous SpeechRecognition (service workers can't) and parses phrases using `commands.js`.
- `background.js`: service worker; runs tab commands, routes page commands to the content script.
- `content.js`: smooth scrolling, numbered link hints, click/type/submit, on-screen toast.
- `commands.js`: the grammar. Add commands with `alias(...)`.

## Known limits
- Can't act on chrome:// pages, the Web Store, or Chrome's PDF viewer.
- Chrome's recognizer sends audio to Google; needs internet.
- Set `LANG` in offscreen.js for your accent.
