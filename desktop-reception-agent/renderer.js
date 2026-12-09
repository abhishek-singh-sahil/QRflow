const serverStatusEl = document.getElementById('serverStatus');
const printerStatusEl = document.getElementById('printerStatus');
const logBoxEl = document.getElementById('logBox');

function appendLog(entry) {
  const row = document.createElement('div');
  row.className = 'log-row';
  row.textContent = `[${entry.time}] [${entry.type}] ${entry.message}`;
  if (entry.status === 'error') row.style.color = '#B94A48';
  logBoxEl.prepend(row);
}

window.receptionAgent.onServerStatus((data) => {
  serverStatusEl.textContent = data.label;
  serverStatusEl.className = `status ${data.connected ? 'ok' : 'err'}`;
});

window.receptionAgent.onPrinterStatus((data) => {
  printerStatusEl.textContent = data.label;
  printerStatusEl.className = `status ${data.ready ? 'ok' : 'err'}`;
});

window.receptionAgent.onLog(appendLog);

window.receptionAgent.onSpeakFallback((text) => {
  if ('speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  }
});

document.getElementById('btnVoice').addEventListener('click', () => {
  void window.receptionAgent.testVoice();
});

document.getElementById('btnPrint').addEventListener('click', () => {
  void window.receptionAgent.testPrint();
});

document.getElementById('btnCheckPrinter').addEventListener('click', () => {
  void window.receptionAgent.checkPrinter();
});
