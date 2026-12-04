const status = document.getElementById('status');
document.getElementById('grant').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    status.textContent = '✅ Microphone allowed. You can close this tab and click the toolbar icon.';
  } catch (e) {
    status.textContent = '❌ ' + e.name + ': allow the microphone in the address-bar prompt or site settings, then try again.';
  }
});
