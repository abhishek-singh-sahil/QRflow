const path = require('node:path');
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

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/$/, '');
const BUSINESS_ID = (process.env.BUSINESS_ID || '').trim();
const RECEPTION_KEY = (process.env.RECEPTION_DESKTOP_KEY || '').trim();
const PRINTER_INTERFACE = (process.env.PRINTER_INTERFACE || 'printer:POS-80').trim();
const PRINTER_TYPE =
  (process.env.PRINTER_TYPE || 'epson').toLowerCase() === 'star'
    ? PrinterTypes.STAR
    : PrinterTypes.EPSON;

let mainWindow = null;
let socket = null;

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

function createPrinterInstance() {
  return new ThermalPrinter({
    type: PRINTER_TYPE,
    interface: PRINTER_INTERFACE,
    width: 48,
    removeSpecialCharacters: false,
    lineCharacter: '-',
  });
}

async function checkPrinterHealth() {
  try {
    const printer = createPrinterInstance();
    const connected = await printer.isPrinterConnected();
    sendToUi('agent:printer-status', {
      ready: connected,
      label: connected ? `Ready (${PRINTER_INTERFACE})` : `Not Connected (${PRINTER_INTERFACE})`,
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

function speakWelcome(name) {
  const spokenText = `Welcome to Motel Divine, ${name || 'Guest'}`;
  logJob('VOICE', spokenText, 'ok');

  if (sayLib && typeof sayLib.speak === 'function') {
    sayLib.speak(spokenText, undefined, 1.0, (err) => {
      if (err) {
        // Fallback to Chromium Web Speech API inside renderer
        sendToUi('agent:speak-fallback', spokenText);
      }
    });
  } else {
    sendToUi('agent:speak-fallback', spokenText);
  }
}

async function printCouponSlip(slip) {
  const printer = createPrinterInstance();
  try {
    const isConnected = await printer.isPrinterConnected();
    if (!isConnected) {
      throw new Error(`Printer unreachable at ${PRINTER_INTERFACE}`);
    }

    printer.alignCenter();
    printer.setTextDoubleHeight();
    printer.setTextDoubleWidth();
    printer.bold(true);
    printer.println('MOTEL DIVINE');
    printer.bold(false);
    printer.setTextNormal();
    printer.println('WELCOME COUPON SLIP');
    printer.drawLine();

    printer.alignLeft();
    printer.println(`Guest : ${slip.name || 'Guest'}`);
    printer.println(`Phone : ${slip.phone || '-'}`);
    printer.println(`Date  : ${new Date(slip.timestamp || Date.now()).toLocaleString()}`);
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
    sendToUi('agent:printer-status', { ready: true, label: `Ready (${PRINTER_INTERFACE})` });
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
    if (RECEPTION_KEY) {
      headers['x-reception-key'] = RECEPTION_KEY;
    }
    const res = await fetch(`${BACKEND_URL}/api/logs/${encodeURIComponent(logId)}/ack`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ voiceAnnounced: true, printed: true }),
    });
    if (!res.ok) {
      logJob('ACK', `Ack HTTP ${res.status} for log ${logId}`, 'error');
    }
  } catch (err) {
    logJob('ACK', `Ack failed: ${err.message}`, 'error');
  }
}

function connectSocket() {
  socket = io(BACKEND_URL, {
    auth: {
      businessId: BUSINESS_ID,
      role: 'desktop',
      receptionKey: RECEPTION_KEY,
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 15000,
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    sendToUi('agent:server-status', { connected: true, label: `Connected (${BACKEND_URL})` });
    logJob('SOCKET', 'Connected to QRFlow backend', 'ok');
  });

  socket.on('disconnect', (reason) => {
    sendToUi('agent:server-status', { connected: false, label: `Reconnecting (${reason})...` });
    logJob('SOCKET', `Disconnected: ${reason}`, 'error');
  });

  socket.on('connect_error', (err) => {
    sendToUi('agent:server-status', { connected: false, label: `Reconnecting (${err.message})...` });
  });

  socket.on('guest:welcome-voice', (payload) => {
    speakWelcome(payload?.name);
  });

  socket.on('guest:print-slip', (payload) => {
    void printCouponSlip(payload);
  });

  socket.on('guest:confirm-reprint', async (payload) => {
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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 680,
    height: 600,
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
