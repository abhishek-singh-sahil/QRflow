const serverStatusEl = document.getElementById('serverStatus');
const printerStatusEl = document.getElementById('printerStatus');
const logBoxEl = document.getElementById('logBox');

const backendUrlEl = document.getElementById('backendUrl');
const businessIdEl = document.getElementById('businessId');
const receptionKeyEl = document.getElementById('receptionKey');
const printerModeEl = document.getElementById('printerMode');
const printerIpEl = document.getElementById('printerIp');
const printerPortEl = document.getElementById('printerPort');
const printerShareEl = document.getElementById('printerShare');
const voiceLangEl = document.getElementById('voiceLang');
const voiceTemplateEl = document.getElementById('voiceTemplate');
const autoStartEl = document.getElementById('autoStart');
const detectedBoxEl = document.getElementById('detectedBox');
const detectedListEl = document.getElementById('detectedList');
const infoModalEl = document.getElementById('infoModal');

function syncPrinterModeFields() {
  const mode = printerModeEl.value;
  document.querySelectorAll('.lan-only').forEach((el) => {
    el.style.display = mode === 'lan' ? 'block' : 'none';
  });
  document.querySelectorAll('.usb-only').forEach((el) => {
    el.style.display = mode === 'usb' ? 'block' : 'none';
  });
}

function appendLog(entry) {
  const row = document.createElement('div');
  row.className = 'log-row';
  row.textContent = `[${entry.time}] [${entry.type}] ${entry.message}`;
  if (entry.status === 'error') row.style.color = '#B94A48';
  logBoxEl.prepend(row);
}

async function init() {
  const cfg = await window.receptionAgent.getConfig();
  if (cfg) {
    backendUrlEl.value = cfg.backendUrl || '';
    businessIdEl.value = cfg.businessId || '';
    receptionKeyEl.value = cfg.receptionKey || '';
    printerModeEl.value = cfg.printerMode || 'lan';
    printerIpEl.value = cfg.printerIp || '192.168.1.100';
    printerPortEl.value = String(cfg.printerPort || 9100);
    printerShareEl.value = cfg.printerShare || 'POS-80';
    voiceLangEl.value = cfg.voiceLang || 'hi-IN';
    voiceTemplateEl.value =
      cfg.voiceTemplate || '{name} ji, Motel Divine International Hotel mein aapka swagat hai';
    autoStartEl.checked = Boolean(cfg.autoStart);
    syncPrinterModeFields();
  }
}

printerModeEl.addEventListener('change', syncPrinterModeFields);

document.getElementById('btnSaveConfig').addEventListener('click', async () => {
  const btn = document.getElementById('btnSaveConfig');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  try {
    await window.receptionAgent.saveConfig({
      backendUrl: backendUrlEl.value,
      businessId: businessIdEl.value,
      receptionKey: receptionKeyEl.value,
      printerMode: printerModeEl.value,
      printerIp: printerIpEl.value,
      printerPort: Number(printerPortEl.value) || 9100,
      printerShare: printerShareEl.value,
      voiceLang: voiceLangEl.value,
      voiceTemplate: voiceTemplateEl.value,
      autoStart: autoStartEl.checked,
    });
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save & Connect';
  }
});

document.getElementById('btnAutoDetect').addEventListener('click', async () => {
  const btn = document.getElementById('btnAutoDetect');
  btn.disabled = true;
  btn.textContent = 'Scanning Network...';
  detectedBoxEl.style.display = 'none';
  detectedListEl.innerHTML = '';

  try {
    const res = await window.receptionAgent.autoDetectPrinters();
    detectedBoxEl.style.display = 'block';

    if (res.lanPrinters.length === 0 && res.usbPrinters.length === 0) {
      detectedListEl.innerHTML = `<span style="font-size:12px;color:#958273">No LAN (port 9100) or Windows printers found. PC IP(s): ${(res.localIps || []).join(', ') || 'none'}. Click Setup &amp; Printer Guide for help.</span>`;
      return;
    }

    for (const lp of res.lanPrinters) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'pill';
      pill.textContent = `LAN: ${lp.ip}:${lp.port}`;
      pill.addEventListener('click', () => {
        printerModeEl.value = 'lan';
        printerIpEl.value = lp.ip;
        printerPortEl.value = String(lp.port);
        syncPrinterModeFields();
      });
      detectedListEl.appendChild(pill);
    }

    for (const up of res.usbPrinters) {
      const target = up.shareName || up.name;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'pill';
      pill.textContent = `Windows: ${up.name}${up.shareName ? ` (Share: ${up.shareName})` : ''}`;
      pill.addEventListener('click', () => {
        printerModeEl.value = 'usb';
        printerShareEl.value = target;
        syncPrinterModeFields();
      });
      detectedListEl.appendChild(pill);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Auto-Detect Printers (LAN & USB)';
  }
});

document.getElementById('btnInfo').addEventListener('click', () => {
  infoModalEl.classList.add('open');
});
document.getElementById('btnCloseInfo').addEventListener('click', () => {
  infoModalEl.classList.remove('open');
});
infoModalEl.addEventListener('click', (e) => {
  if (e.target === infoModalEl) infoModalEl.classList.remove('open');
});

window.receptionAgent.onServerStatus((data) => {
  serverStatusEl.textContent = data.label;
  serverStatusEl.className = `status ${data.connected ? 'ok' : 'err'}`;
});

window.receptionAgent.onPrinterStatus((data) => {
  printerStatusEl.textContent = data.label;
  printerStatusEl.className = `status ${data.ready ? 'ok' : 'err'}`;
});

window.receptionAgent.onLog(appendLog);

window.receptionAgent.onSpeakFallback((payload) => {
  if ('speechSynthesis' in window) {
    const text = typeof payload === 'string' ? payload : payload?.text || '';
    const lang = typeof payload === 'string' ? 'hi-IN' : payload?.lang || 'hi-IN';
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.94;
    const voices = window.speechSynthesis.getVoices();
    const matched = voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (matched) utter.voice = matched;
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

void init();
