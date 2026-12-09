const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { io } = require('socket.io-client');
const { ThermalPrinter, PrinterTypes } = require('node-thermal-printer');

let sayLib = null;
try {
  sayLib = require('say');
} catch {
  sayLib = null;
}

let mainWindow = null;
let socket = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function loadConfig() {
  const defaults = {
    backendUrl: (process.env.BACKEND_URL || 'https://qrflow-cfme.onrender.com').replace(/\/$/, ''),
    businessId: (process.env.BUSINESS_ID || '').trim(),
    receptionKey: (process.env.RECEPTION_DESKTOP_KEY || '').trim(),
    printerMode: 'lan',
    printerIp: '192.168.1.100',
    printerPort: 9100,
    printerShare: 'POS-80',
    printerType: 'epson',
    voiceLang: 'hi-IN',
    voiceTemplate: '{name} ji, Motel Divine International Hotel mein aapka swagat hai',
    autoStart: false,
  };
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

function saveConfigToDisk(next) {
  const cfgPath = getConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify(next, null, 2), 'utf8');
}

let currentConfig = null;

function resolvePrinterInterface(cfg) {
  if (cfg.printerMode === 'simulator') {
    return 'simulator://pdf-preview';
  }
  if (cfg.printerMode === 'usb') {
    const clean = (cfg.printerShare || 'POS-80').trim();
    if (clean.startsWith('//') || clean.startsWith('printer:')) return clean;
    return `//localhost/${clean}`;
  }
  const ip = (cfg.printerIp || '192.168.1.100').trim();
  const port = Number(cfg.printerPort) || 9100;
  return `tcp://${ip}:${port}`;
}

function sendToUi(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function logJob(type, message, status = 'ok') {
  sendToUi('agent:log', {
    type,
    message,
    status,
    time: new Date().toLocaleTimeString(),
  });
}

function createPrinterInstance(cfg) {
  const iface = resolvePrinterInterface(cfg);
  return new ThermalPrinter({
    type: cfg.printerType === 'star' ? PrinterTypes.STAR : PrinterTypes.EPSON,
    interface: iface,
    width: 48,
    removeSpecialCharacters: false,
    lineCharacter: '-',
  });
}

async function checkPrinterHealth() {
  if (currentConfig.printerMode === 'simulator') {
    sendToUi('agent:printer-status', {
      ready: true,
      label: 'Virtual Simulator / PDF Preview Ready',
    });
    return true;
  }
  const iface = resolvePrinterInterface(currentConfig);
  try {
    const printer = createPrinterInstance(currentConfig);
    const connected = await printer.isPrinterConnected();
    sendToUi('agent:printer-status', {
      ready: connected,
      label: connected ? `Ready (${iface})` : `Not Connected (${iface})`,
    });
    return connected;
  } catch (err) {
    sendToUi('agent:printer-status', {
      ready: false,
      label: `Error: ${err.message || 'Printer unavailable'}`,
    });
    return false;
  }
}

const recentEventKeys = new Map();

function isDuplicateEvent(type, id) {
  if (!id) return false;
  const key = `${type}:${id}`;
  const now = Date.now();
  const prev = recentEventKeys.get(key);
  if (prev && now - prev < 10_000) {
    return true;
  }
  recentEventKeys.set(key, now);
  return false;
}

function speakWelcome(name) {
  const guestName = name || 'Guest';
  const tpl =
    (currentConfig.voiceTemplate && String(currentConfig.voiceTemplate).trim()) ||
    'Welcome to Motel Divine, {name}';
  const spokenText = tpl.replace(/\{name\}/gi, guestName);
  const lang = currentConfig.voiceLang || 'hi-IN';
  logJob('VOICE', spokenText, 'ok');

  if (lang === 'hi-IN') {
    // Web Speech API supports hi-IN voices directly in Chromium/Electron
    sendToUi('agent:speak-fallback', { text: spokenText, lang: 'hi-IN' });
    return;
  }

  if (sayLib && typeof sayLib.speak === 'function') {
    sayLib.speak(spokenText, undefined, 1.0, (err) => {
      if (err) {
        sendToUi('agent:speak-fallback', { text: spokenText, lang: 'en-IN' });
      }
    });
  } else {
    sendToUi('agent:speak-fallback', { text: spokenText, lang: 'en-IN' });
  }
}

async function renderSimulatedPdfSlip(slip) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const payImg = slip.paymentQrDataUrl
    ? `<div style="text-align:center;margin:10px 0;"><img src="${slip.paymentQrDataUrl}" style="width:140px;height:140px;border:1px solid #ccc;padding:4px;"/><div style="font-size:11px;font-weight:bold;">SCAN TO PAY</div></div>`
    : '';
  const html = `<!doctype html><html><body style="font-family:monospace;width:280px;margin:16px auto;color:#111;font-size:12px;">
    <div style="text-align:center;border-bottom:1px dashed #666;padding-bottom:8px;">
      <div style="font-size:16px;font-weight:900;">MOTEL DIVINE INTERNATIONAL</div>
      <div style="font-size:11px;">We welcome you at Motel Divine International</div>
    </div>
    ${payImg}
    <div style="border-bottom:1px dashed #666;padding:8px 0;">
      <div><b>Name :</b> ${esc(slip.name || 'Guest')}</div>
      <div><b>Mobile :</b> ${esc(slip.phone || '-')}</div>
      <div><b>Date :</b> ${esc(new Date(slip.timestamp || Date.now()).toLocaleString())}</div>
    </div>
    <div style="border:2px solid #111;padding:8px;margin:10px 0;text-align:center;">
      <div style="font-weight:bold;">${esc(slip.offerTitle || 'WELCOME OFFER')}</div>
      <div>${esc(slip.discountText || '')}</div>
      <div style="font-size:15px;font-weight:900;margin-top:6px;">[ ${esc(slip.couponCode)} ]</div>
    </div>
    <div style="font-size:10px;text-align:center;color:#444;">${esc(slip.termsAndConditions)}</div>
  </body></html>`;

  const previewWin = new BrowserWindow({
    width: 360,
    height: 620,
    title: `Receipt Preview - ${slip.couponCode}`,
  });
  await previewWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

  try {
    const outDir = path.join(app.getPath('documents'), 'MotelDivineReceipts');
    fs.mkdirSync(outDir, { recursive: true });
    const pdfPath = path.join(outDir, `${String(slip.couponCode || 'receipt').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
    const pdfBuf = await previewWin.webContents.printToPDF({ pageSize: 'A5', printBackground: true });
    fs.writeFileSync(pdfPath, pdfBuf);
    logJob('PDF', `Saved virtual receipt PDF: ${pdfPath}`, 'ok');
  } catch (err) {
    logJob('PDF', `Preview opened (PDF save note: ${err.message})`, 'ok');
  }
}

async function printCouponSlip(slip) {
  if (currentConfig.printerMode === 'simulator') {
    await renderSimulatedPdfSlip(slip);
    logJob('PRINT', `Simulated slip ${slip.couponCode} for ${slip.name}`, 'ok');
    if (slip.logId && !String(slip.logId).startsWith('test-')) {
      await acknowledgeLog(slip.logId);
    }
    return;
  }

  const iface = resolvePrinterInterface(currentConfig);
  const printer = createPrinterInstance(currentConfig);
  try {
    const isConnected = await printer.isPrinterConnected();
    if (!isConnected) {
      throw new Error(`Printer unreachable at ${iface}`);
    }

    printer.alignCenter();
    printer.setTextDoubleHeight();
    printer.setTextDoubleWidth();
    printer.bold(true);
    printer.println('MOTEL DIVINE INTERNATIONAL');
    printer.bold(false);
    printer.setTextNormal();
    printer.println('We welcome you at Motel Divine International');
    printer.drawLine();

    if (slip.paymentQrDataUrl && String(slip.paymentQrDataUrl).startsWith('data:image/')) {
      const b64 = String(slip.paymentQrDataUrl).split(',')[1];
      if (b64) {
        await printer.printImageBuffer(Buffer.from(b64, 'base64'));
        printer.println('Scan to Pay');
        printer.drawLine();
      }
    }

    printer.alignLeft();
    printer.println(`Name   : ${slip.name || 'Guest'}`);
    printer.println(`Mobile : ${slip.phone || '-'}`);
    printer.println(`Date   : ${new Date(slip.timestamp || Date.now()).toLocaleString()}`);
    printer.drawLine();

    printer.alignCenter();
    printer.bold(true);
    printer.println(String(slip.offerTitle || 'WELCOME OFFER').toUpperCase());
    printer.bold(false);
    printer.println(slip.discountText || '');
    printer.newLine();
    printer.setTextDoubleHeight();
    printer.bold(true);
    printer.println(`[ ${slip.couponCode} ]`);
    printer.bold(false);
    printer.setTextNormal();
    printer.newLine();

    if (slip.landingPageUrl) {
      await printer.printQR(slip.landingPageUrl, {
        cellSize: 6,
        correction: 'M',
        model: 2,
      });
      printer.println('Scan QR to start your journey');
    }

    printer.drawLine();
    if (slip.termsAndConditions) {
      printer.println(slip.termsAndConditions);
    }
    printer.newLine();
    printer.cut();

    await printer.execute();
    sendToUi('agent:printer-status', { ready: true, label: `Ready (${iface})` });
    logJob('PRINT', `Printed slip ${slip.couponCode} for ${slip.name}`, 'ok');

    if (slip.logId && !String(slip.logId).startsWith('test-')) {
      await acknowledgeLog(slip.logId);
    }
  } catch (err) {
    const msg = err?.message || 'Thermal print failed';
    sendToUi('agent:printer-status', { ready: false, label: `Error: ${msg}` });
    logJob('PRINT', `Print failed (${slip.couponCode}): ${msg}`, 'error');
  }
}

async function acknowledgeLog(logId) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (currentConfig.receptionKey) {
      headers['x-reception-key'] = currentConfig.receptionKey;
    }
    const res = await fetch(
      `${currentConfig.backendUrl}/api/logs/${encodeURIComponent(logId)}/ack`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ voiceAnnounced: true, printed: true }),
      },
    );
    if (!res.ok) {
      logJob('ACK', `Ack HTTP ${res.status} for log ${logId}`, 'error');
    }
  } catch (err) {
    logJob('ACK', `Ack failed: ${err.message}`, 'error');
  }
}

function connectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  if (!currentConfig.backendUrl || !currentConfig.businessId) {
    sendToUi('agent:server-status', {
      connected: false,
      label: 'Enter Backend URL & Business ID below, then Save & Connect',
    });
    return;
  }

  socket = io(currentConfig.backendUrl, {
    auth: {
      businessId: currentConfig.businessId,
      role: 'desktop',
      receptionKey: currentConfig.receptionKey,
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 15000,
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    sendToUi('agent:server-status', {
      connected: true,
      label: `Connected (${currentConfig.backendUrl})`,
    });
    logJob('SOCKET', 'Connected to QRFlow backend', 'ok');
  });

  socket.on('disconnect', (reason) => {
    sendToUi('agent:server-status', {
      connected: false,
      label: `Reconnecting (${reason})...`,
    });
    logJob('SOCKET', `Disconnected: ${reason}`, 'error');
  });

  socket.on('connect_error', (err) => {
    sendToUi('agent:server-status', {
      connected: false,
      label: `Reconnecting (${err.message})...`,
    });
  });

  socket.on('guest:welcome-voice', (payload) => {
    if (isDuplicateEvent('voice', payload?.id)) return;
    speakWelcome(payload?.name);
  });

  socket.on('guest:print-slip', (payload) => {
    if (isDuplicateEvent('print', payload?.logId)) return;
    void printCouponSlip(payload);
  });

  socket.on('guest:confirm-reprint', async (payload) => {
    if (isDuplicateEvent('confirm', payload?.logId)) return;
    logJob(
      'DUPLICATE',
      `Repeat check-in today for ${payload?.name || 'Guest'} (${payload?.phone || ''}) — awaiting confirmation`,
      'error',
    );
    const res = await dialog.showMessageBox(mainWindow, {
      type: 'question',
      buttons: ['Skip (Do Not Print)', 'Print Slip Again'],
      defaultId: 0,
      cancelId: 0,
      title: 'Same-Day Repeat Check-In',
      message: `${payload?.name || 'Guest'} (${payload?.phone || ''}) already checked in today.`,
      detail: `Coupon ${payload?.couponCode || ''} was already issued earlier today. Do you want to print the slip again?`,
    });
    if (res.response === 1) {
      await printCouponSlip(payload);
    } else {
      logJob('DUPLICATE', `Skipped duplicate reprint for ${payload?.name || 'Guest'}`, 'ok');
    }
  });
}

function scanTcpPort(ip, port, timeoutMs = 260) {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false));
    sock.once('error', () => done(false));
    sock.connect(port, ip);
  });
}

function getLocalSubnets() {
  const nets = os.networkInterfaces();
  const subnets = new Set();
  const localIps = [];
  for (const entries of Object.values(nets)) {
    for (const info of entries || []) {
      if (info.family === 'IPv4' && !info.internal) {
        localIps.push(info.address);
        const parts = info.address.split('.');
        if (parts.length === 4) {
          subnets.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
        }
      }
    }
  }
  return { subnets: Array.from(subnets), localIps };
}

function listWindowsPrinters() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Get-Printer | Select-Object Name,PortName,ShareName | ConvertTo-Json -Compress',
      ],
      { timeout: 5000 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          const parsed = JSON.parse(stdout.trim());
          const arr = Array.isArray(parsed) ? parsed : [parsed];
          resolve(
            arr.map((p) => ({
              name: p.Name || '',
              portName: p.PortName || '',
              shareName: p.ShareName || '',
            })),
          );
        } catch {
          resolve([]);
        }
      },
    );
  });
}

async function autoDetectPrinters() {
  const { subnets, localIps } = getLocalSubnets();
  const lanPrinters = [];

  for (const prefix of subnets.slice(0, 2)) {
    const batch = [];
    for (let i = 1; i <= 254; i++) {
      const ip = `${prefix}.${i}`;
      batch.push(
        scanTcpPort(ip, 9100, 260).then((open) => {
          if (open) lanPrinters.push({ ip, port: 9100 });
        }),
      );
    }
    await Promise.all(batch);
  }

  const usbPrinters = await listWindowsPrinters();
  return { lanPrinters, usbPrinters, localIps };
}

function createWindow() {
  currentConfig = loadConfig();
  mainWindow = new BrowserWindow({
    width: 920,
    height: 760,
    title: 'Motel Divine — Reception Companion',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.webContents.on('did-finish-load', () => {
    void checkPrinterHealth();
    connectSocket();
  });
}

ipcMain.handle('agent:get-config', () => currentConfig);

ipcMain.handle('agent:save-config', async (_e, next) => {
  currentConfig = {
    ...currentConfig,
    ...next,
    backendUrl: String(next.backendUrl || '').trim().replace(/\/$/, ''),
    businessId: String(next.businessId || '').trim(),
    receptionKey: String(next.receptionKey || '').trim(),
    printerIp: String(next.printerIp || '').trim(),
    printerPort: Number(next.printerPort) || 9100,
    printerShare: String(next.printerShare || '').trim(),
    voiceLang: next.voiceLang === 'en-US' ? 'en-US' : 'hi-IN',
    voiceTemplate: String(next.voiceTemplate || '').trim() || '{name} ji, Motel Divine International Hotel mein aapka swagat hai',
    autoStart: Boolean(next.autoStart),
  };
  saveConfigToDisk(currentConfig);
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: currentConfig.autoStart });
  }
  logJob('CONFIG', 'Settings saved & reconnecting...', 'ok');
  connectSocket();
  await checkPrinterHealth();
  return currentConfig;
});

ipcMain.handle('agent:auto-detect-printers', async () => {
  logJob('PRINTER', 'Scanning LAN (port 9100) and Windows printers...', 'ok');
  const res = await autoDetectPrinters();
  logJob(
    'PRINTER',
    `Scan complete: ${res.lanPrinters.length} LAN printer(s), ${res.usbPrinters.length} Windows printer(s)`,
    'ok',
  );
  return res;
});

ipcMain.handle('agent:test-voice', () => {
  speakWelcome('Mr. Shyam');
  return { ok: true };
});

ipcMain.handle('agent:test-print', async () => {
  await printCouponSlip({
    logId: `test-${Date.now()}`,
    name: 'Mr. Shyam (Test)',
    phone: '+91 9876543210',
    couponCode: 'DIVINE-TEST-1001',
    offerTitle: 'Morning Printer Check',
    discountText: 'Flat 15% OFF on Dine-In & Room Service',
    termsAndConditions: 'Test receipt generated from Reception Companion App.',
    landingPageUrl: 'https://qrformflow.vercel.app',
    timestamp: new Date().toISOString(),
  });
  return { ok: true };
});

ipcMain.handle('agent:check-printer', () => checkPrinterHealth());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
