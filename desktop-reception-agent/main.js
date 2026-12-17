const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { app, BrowserWindow, dialog, ipcMain, nativeImage } = require('electron');
const { autoUpdater } = require('electron-updater');
const { io } = require('socket.io-client');
const { ThermalPrinter, PrinterTypes } = require('node-thermal-printer');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

let cachedEdgeVoices = null;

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
    backendUrl: (process.env.BACKEND_URL || 'https://qrflow-ing2.onrender.com').replace(/\/$/, ''),
    businessId: (process.env.BUSINESS_ID || '').trim(),
    receptionKey: (process.env.RECEPTION_DESKTOP_KEY || '').trim(),
    printerMode: 'simulator',
    printerIp: '192.168.1.100',
    printerPort: 9100,
    printerShare: 'POS-80',
    printerType: 'epson',
    voiceTemplate: 'Welcome to Motel Divine, {name}',
    roomVoiceTemplate: 'Attention reception. {name} from {room} needs {category}. {message}',
    voiceShortName: 'en-IN-NeerjaNeural',
    welcomeSpeakerId: 'default',
    roomSpeakerId: 'default',
    hotelLogoDataUrl: '',
    paymentQrDataUrl: '',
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
  if (cfg.printerMode === 'windows') {
    return `windows://${(cfg.printerShare || 'Default Printer').trim()}`;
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
  if (currentConfig.printerMode === 'windows') {
    try {
      const printers =
        mainWindow && !mainWindow.isDestroyed()
          ? await mainWindow.webContents.getPrintersAsync()
          : [];
      const target = (currentConfig.printerShare || '').trim();
      const matched = target
        ? printers.find((p) => p.name.toLowerCase() === target.toLowerCase())
        : printers.find((p) => p.isDefault) || printers[0];
      const ready = Boolean(matched);
      sendToUi('agent:printer-status', {
        ready,
        label: ready ? `Ready (${matched.name})` : `Printer not found: ${target || 'Default'}`,
      });
      return ready;
    } catch (err) {
      sendToUi('agent:printer-status', {
        ready: false,
        label: `Error: ${err.message || 'Windows printer unavailable'}`,
      });
      return false;
    }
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
  logJob('VOICE', spokenText, 'ok');
  sendToUi('agent:speak-job', { channel: 'welcome', text: spokenText });
}

function speakRoomQuery(payload) {
  const room = payload?.roomNumber || 'Room';
  const name = payload?.guestName || payload?.name || 'Guest';
  const category = payload?.category || 'Request';
  const message = payload?.message || '';
  const defaultTpl = 'Attention reception. {name} from {room} needs {category}. {message}';
  const savedTpl = currentConfig.roomVoiceTemplate && String(currentConfig.roomVoiceTemplate).trim();
  const isLegacyDefault =
    savedTpl === 'Attention reception. Room {room}, {category}. {message}' ||
    savedTpl === 'Attention reception. {room}, {category}. {message}';
  const tpl = !savedTpl || isLegacyDefault ? defaultTpl : savedTpl;
  const spokenText = tpl
    .replace(/\{name\}/gi, name)
    .replace(/\{room\}/gi, room)
    .replace(/\{category\}/gi, category)
    .replace(/\{message\}/gi, message);
  logJob('ROOM', spokenText, 'ok');
  sendToUi('agent:speak-job', { channel: 'room', text: spokenText });
}

const FALLBACK_EDGE_VOICES = [
  { ShortName: 'en-IN-NeerjaNeural', Gender: 'Female', Locale: 'en-IN', LocaleName: 'English (India)', FriendlyName: 'Microsoft Neerja Online (Natural) - English (India)' },
  { ShortName: 'en-IN-PrabhatNeural', Gender: 'Male', Locale: 'en-IN', LocaleName: 'English (India)', FriendlyName: 'Microsoft Prabhat Online (Natural) - English (India)' },
  { ShortName: 'hi-IN-SwaraNeural', Gender: 'Female', Locale: 'hi-IN', LocaleName: 'Hindi (India)', FriendlyName: 'Microsoft Swara Online (Natural) - Hindi (India)' },
  { ShortName: 'hi-IN-MadhurNeural', Gender: 'Male', Locale: 'hi-IN', LocaleName: 'Hindi (India)', FriendlyName: 'Microsoft Madhur Online (Natural) - Hindi (India)' },
  { ShortName: 'en-US-JennyNeural', Gender: 'Female', Locale: 'en-US', LocaleName: 'English (United States)', FriendlyName: 'Microsoft Jenny Online (Natural) - English (United States)' },
  { ShortName: 'en-US-GuyNeural', Gender: 'Male', Locale: 'en-US', LocaleName: 'English (United States)', FriendlyName: 'Microsoft Guy Online (Natural) - English (United States)' },
];

async function getEdgeVoices() {
  if (cachedEdgeVoices && cachedEdgeVoices.length > 0) return cachedEdgeVoices;
  try {
    const tts = new MsEdgeTTS();
    const voices = await tts.getVoices();
    if (Array.isArray(voices) && voices.length > 0) {
      cachedEdgeVoices = voices.map((v) => ({
        ShortName: v.ShortName,
        Gender: v.Gender,
        Locale: v.Locale,
        LocaleName: v.LocaleName || v.Locale,
        FriendlyName: v.FriendlyName || v.ShortName,
      }));
      return cachedEdgeVoices;
    }
  } catch (err) {
    pushLog('VOICE', `Failed to fetch Edge voices: ${err?.message || err}`, 'error');
  }
  return FALLBACK_EDGE_VOICES;
}

async function synthesizeSpeechEdge(text, voiceShortName) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return null;
  let voice = String(voiceShortName || currentConfig?.voiceShortName || 'en-IN-NeerjaNeural').trim();
  // English Edge voices skip Devanagari Hindi characters; auto-route to bilingual Hindi neural voice when Hindi text is present
  if (/[\u0900-\u097F]/.test(cleanText) && !voice.toLowerCase().startsWith('hi-')) {
    const isMale = /prabhat|madhur|guy|andrew|brian|christopher|eric|roger|steffan|ryan|liam|connor|william/i.test(voice);
    voice = isMale ? 'hi-IN-MadhurNeural' : 'hi-IN-SwaraNeural';
  }
  let timer;
  try {
    const synthPromise = (async () => {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(cleanText);
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      if (!chunks.length) return null;
      const buf = Buffer.concat(chunks);
      return `data:audio/mpeg;base64,${buf.toString('base64')}`;
    })();
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Edge TTS timed out after 10s')), 10000);
    });
    return await Promise.race([synthPromise, timeoutPromise]);
  } catch (err) {
    pushLog('VOICE', `Edge TTS failed (${voice}): ${err?.message || err}`, 'error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseSlipContacts(raw) {
  return String(raw || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(':');
      if (idx !== -1) {
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      }
      const m = line.match(/^(.+?)\s+([+\d][\d\s-]{5,})$/);
      if (m) return { label: m[1].trim(), value: m[2].trim() };
      return { label: line, value: '' };
    });
}

function parseSlipMenu(raw) {
  return String(raw || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.includes('|')) {
        const [left, ...rest] = line.split('|');
        return { type: 'item', left: left.trim(), right: rest.join('|').trim() };
      }
      const m = line.match(/^(.+?)\s+(₹\s*\d+[\d,.*]*)$/i);
      if (m) {
        return { type: 'item', left: m[1].trim(), right: m[2].replace(/\s+/g, '') };
      }
      return { type: 'header', text: line };
    });
}

function buildSlipHtml(slip) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const contacts = parseSlipContacts(slip.importantContacts);
  const contactsHtml = contacts.length
    ? `<div style="border:1px solid #94a3b8;background:#f8fafc;padding:7px 9px;margin:8px 0;">
        <div style="font-size:12px;font-weight:800;text-align:center;letter-spacing:0.06em;border-bottom:1px dashed #cbd5e1;padding-bottom:4px;margin-bottom:5px;color:#0f172a;">IMPORTANT TELEPHONE NUMBERS</div>
        ${contacts
          .map(
            (c) =>
              `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13px;line-height:1.5;"><span style="font-weight:800;color:#0f172a;">${esc(c.label)}</span><span style="font-weight:800;color:#0f172a;white-space:nowrap;">${esc(c.value)}</span></div>`,
          )
          .join('')}
      </div>`
    : '';

  const menuItems = parseSlipMenu(slip.menuHighlights);
  const menuHtml = menuItems.length
    ? `<div style="border-top:1px dashed #cbd5e1;padding-top:7px;margin-top:8px;">
        ${menuItems
          .map((m) =>
            m.type === 'header'
              ? `<div style="font-size:12px;font-weight:800;text-align:center;text-transform:uppercase;letter-spacing:0.06em;background:#f1f5f9;border-top:1px solid #94a3b8;border-bottom:1px solid #94a3b8;padding:4px 0;margin:6px 0 4px;color:#0f172a;">${esc(m.text)}</div>`
              : `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13px;line-height:1.5;"><span style="font-weight:800;color:#0f172a;">${esc(m.left)}</span><span style="font-weight:800;color:#0f172a;white-space:nowrap;">${esc(m.right)}</span></div>`,
          )
          .join('')}
      </div>`
    : '';

  const payImg = slip.paymentQrDataUrl
    ? `<div style="text-align:center;padding:6px 0;border-top:1px dashed #cbd5e1;margin-top:8px;"><img src="${slip.paymentQrDataUrl}" style="width:116px;height:116px;border:1px solid #cbd5e1;padding:4px;display:block;margin:0 auto;"/><div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#334155;margin-top:4px;">Scan to Pay</div></div>`
    : '';

  const logoImg = slip.hotelLogoDataUrl
    ? `<img src="${slip.hotelLogoDataUrl}" style="width:40px;height:40px;object-fit:contain;border:1px solid #cbd5e1;background:#fff;padding:2px;flex-shrink:0;"/>`
    : '';
  const headerAlign = slip.hotelLogoDataUrl ? 'text-align:left;' : 'text-align:center;';

  if (slip.slipType === 'room-query') {
    const dt = new Date(slip.timestamp || Date.now());
    return `<!doctype html><html><body style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;width:300px;margin:14px auto;color:#0f172a;font-size:13px;background:#fff;padding:16px;border:1px dashed #94a3b8;">
      <div style="border:2px solid #0f172a;background:#f8fafc;padding:8px 8px;margin-bottom:8px;display:flex;align-items:center;gap:8px;">
        ${logoImg}
        <div style="${headerAlign}flex:1;">
          <div style="font-size:14px;font-weight:800;letter-spacing:0.04em;line-height:1.2;">MOTEL DIVINE INTERNATIONAL</div>
          <div style="font-size:10px;color:#475569;margin-top:2px;">Room Service &amp; Guest Request Slip</div>
        </div>
      </div>
      <div style="border-bottom:1px dashed #cbd5e1;padding:6px 0 8px;margin-bottom:8px;font-size:13.5px;line-height:1.55;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Room :</span><span style="font-size:14px;font-weight:800;color:#0f172a;">${esc(slip.roomNumber || '-')}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Guest :</span><span style="font-size:14px;font-weight:800;color:#0f172a;">${esc(slip.name || 'Guest')}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Mobile :</span><span style="font-weight:800;color:#0f172a;">${esc(slip.phone || '-')}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Date :</span><span style="font-weight:800;color:#0f172a;">${esc(dt.toLocaleDateString())}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Time :</span><span style="font-weight:800;color:#0f172a;">${esc(dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></div>
      </div>
      ${contactsHtml}
      <div style="border:2px solid #0f172a;background:#f8fafc;padding:10px;margin:8px 0;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#334155;border-bottom:1px dashed #cbd5e1;padding-bottom:4px;margin-bottom:6px;">Guest Query / Order (${esc(slip.category || 'General')})</div>
        <div style="font-size:13.5px;font-weight:800;color:#0f172a;line-height:1.45;white-space:pre-wrap;">${esc(slip.message || '')}</div>
      </div>
      ${payImg}
    </body></html>`;
  }

  return `<!doctype html><html><body style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;width:300px;margin:14px auto;color:#0f172a;font-size:12px;background:#fff;padding:16px;border:1px dashed #94a3b8;">
    <div style="min-height:11cm;display:flex;flex-direction:column;justify-content:space-between;">
    <div>
    <div style="border:2px solid #0f172a;background:#f8fafc;padding:8px 8px;margin-bottom:8px;display:flex;align-items:center;gap:8px;">
      ${logoImg}
      <div style="${headerAlign}flex:1;">
        <div style="font-size:14px;font-weight:800;letter-spacing:0.04em;line-height:1.2;">MOTEL DIVINE INTERNATIONAL</div>
        <div style="font-size:10px;color:#475569;margin-top:2px;">We welcome you at Motel Divine International</div>
      </div>
    </div>
    <div style="border-bottom:1px dashed #cbd5e1;padding:6px 0 8px;margin-bottom:8px;font-size:13.5px;line-height:1.55;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Guest :</span><span style="font-size:14px;font-weight:800;color:#0f172a;">${esc(slip.name || 'Guest')}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Mobile :</span><span style="font-weight:800;color:#0f172a;">${esc(slip.phone || '-')}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Date :</span><span style="font-weight:800;color:#0f172a;">${esc(new Date(slip.timestamp || Date.now()).toLocaleDateString())}</span></div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;"><span style="font-weight:700;color:#334155;">Time :</span><span style="font-weight:800;color:#0f172a;">${esc(new Date(slip.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></div>
    </div>
    ${contactsHtml}
    <div style="border:2px solid #0f172a;background:#f8fafc;padding:9px;margin:8px 0;text-align:center;">
      <div style="font-weight:700;font-size:12px;text-transform:uppercase;">${esc(slip.offerTitle || 'WELCOME OFFER')}</div>
      <div style="font-size:11px;margin-top:2px;">${esc(slip.discountText || '')}</div>
      <div style="background:#0f172a;color:#fff;font-size:13px;font-weight:800;letter-spacing:0.12em;padding:4px 6px;margin-top:6px;">${esc(slip.couponCode)}</div>
      <div style="font-size:10px;color:#64748b;margin-top:4px;">Valid: ${esc(slip.validHours || 'Valid Today')}</div>
    </div>
    ${menuHtml}
    </div>
    <div style="border-top:1px dashed #cbd5e1;padding-top:7px;margin-top:10px;font-size:10px;text-align:center;color:#475569;">${esc(slip.termsAndConditions)}<div style="margin-top:4px;font-weight:700;color:#0f172a;">THANK YOU · VISIT AGAIN</div></div>
    </div>
    ${payImg}
  </body></html>`;
}

async function renderSimulatedPdfSlip(slip) {
  const html = buildSlipHtml(slip);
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

const printQueue = [];
let isPrinting = false;

async function normalizeImageToPngDataUrl(src) {
  if (!src) return null;
  const str = String(src).trim();
  if (!str) return null;
  try {
    if (str.startsWith('data:image/')) {
      const img = nativeImage.createFromDataURL(str);
      if (!img.isEmpty()) {
        return `data:image/png;base64,${img.toPNG().toString('base64')}`;
      }
      return str;
    }
    if (/^https?:\/\//i.test(str)) {
      const res = await fetch(str);
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      const img = nativeImage.createFromBuffer(buf);
      if (!img.isEmpty()) {
        return `data:image/png;base64,${img.toPNG().toString('base64')}`;
      }
    }
  } catch (err) {
    logJob('IMAGE', `Could not load slip image: ${err?.message || err}`, 'error');
  }
  return null;
}

async function resolveSlipImages(slip) {
  const rawLogo = currentConfig.hotelLogoDataUrl || slip.hotelLogoDataUrl || null;
  const rawQr = currentConfig.paymentQrDataUrl || slip.paymentQrDataUrl || null;
  const [hotelLogoDataUrl, paymentQrDataUrl] = await Promise.all([
    normalizeImageToPngDataUrl(rawLogo),
    normalizeImageToPngDataUrl(rawQr),
  ]);
  return {
    ...slip,
    hotelLogoDataUrl,
    paymentQrDataUrl,
  };
}

function writeDataUrlAsPngFile(dataUrl, outPath) {
  if (!dataUrl || !String(dataUrl).startsWith('data:image/')) return false;
  const img = nativeImage.createFromDataURL(String(dataUrl));
  if (!img.isEmpty()) {
    fs.writeFileSync(outPath, img.toPNG());
    return true;
  }
  const m = String(dataUrl).match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  if (m && m[1]) {
    fs.writeFileSync(outPath, Buffer.from(m[1], 'base64'));
    return true;
  }
  return false;
}

function printWindowsNativeGdi(slip, resolvedDevice) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      return reject(new Error('Native GDI printing only available on Windows'));
    }

    const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tmpJsonPath = path.join(os.tmpdir(), `hotmag-data-${uid}.json`);
    const tmpPs1Path = path.join(os.tmpdir(), `hotmag-print-${uid}.ps1`);
    let tmpQrPath = '';
    let tmpLogoPath = '';

    const candidateQrPath = path.join(os.tmpdir(), `hotmag-qr-${uid}.png`);
    if (writeDataUrlAsPngFile(slip.paymentQrDataUrl, candidateQrPath)) {
      tmpQrPath = candidateQrPath;
    }
    const candidateLogoPath = path.join(os.tmpdir(), `hotmag-logo-${uid}.png`);
    if (writeDataUrlAsPngFile(slip.hotelLogoDataUrl, candidateLogoPath)) {
      tmpLogoPath = candidateLogoPath;
    }

    const dtObj = new Date(slip.timestamp || Date.now());
    const isRoomQuery = slip.slipType === 'room-query';
    const payload = {
      printerName: resolvedDevice || '',
      slipType: isRoomQuery ? 'room-query' : 'offer',
      header: 'MOTEL DIVINE INTERNATIONAL',
      subheader: isRoomQuery
        ? 'Room Service & Guest Request Slip'
        : 'We welcome you at Motel Divine International',
      roomNumber: String(slip.roomNumber || ''),
      category: String(slip.category || 'General'),
      message: String(slip.message || ''),
      name: String(slip.name || 'Guest'),
      phone: String(slip.phone || '-'),
      date: dtObj.toLocaleDateString(),
      time: dtObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      offerTitle: String(slip.offerTitle || 'WELCOME OFFER').toUpperCase(),
      discountText: String(slip.discountText || ''),
      couponCode: String(slip.couponCode || ''),
      validHours: String(slip.validHours || 'Valid Today'),
      terms: String(slip.termsAndConditions || ''),
      contacts: parseSlipContacts(slip.importantContacts),
      menu: isRoomQuery ? [] : parseSlipMenu(slip.menuHighlights),
      qrPath: tmpQrPath,
      logoPath: tmpLogoPath,
    };
    fs.writeFileSync(tmpJsonPath, '\uFEFF' + JSON.stringify(payload), 'utf8');

    const psLines = [
      'param([string]$DataPath)',
      '$ErrorActionPreference = "Stop"',
      'Add-Type -AssemblyName System.Drawing',
      '$data = Get-Content -Raw -Path $DataPath -Encoding UTF8 | ConvertFrom-Json',
      '$pd = New-Object System.Drawing.Printing.PrintDocument',
      '$pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController',
      'if ($data.printerName -and $data.printerName.Trim().Length -gt 0) {',
      '  $pd.PrinterSettings.PrinterName = $data.printerName',
      '}',
      'if (-not $pd.PrinterSettings.IsValid) {',
      '  throw "Invalid Windows printer: $($pd.PrinterSettings.PrinterName)"',
      '}',
      '$pd.DocumentName = "HotMag-" + $data.couponCode',
      '$targetPrinter = $pd.PrinterSettings.PrinterName',
      '$fHead = New-Object System.Drawing.Font("Segoe UI", 10.5, [System.Drawing.FontStyle]::Bold)',
      '$fSub = New-Object System.Drawing.Font("Segoe UI", 7.5)',
      '$fMono = New-Object System.Drawing.Font("Consolas", 8)',
      '$fMonoBold = New-Object System.Drawing.Font("Consolas", 8.5, [System.Drawing.FontStyle]::Bold)',
      '$fGuest = New-Object System.Drawing.Font("Consolas", 10, [System.Drawing.FontStyle]::Bold)',
      '$fGuestInfo = New-Object System.Drawing.Font("Consolas", 10, [System.Drawing.FontStyle]::Bold)',
      '$fNumBold = New-Object System.Drawing.Font("Consolas", 10, [System.Drawing.FontStyle]::Bold)',
      '$fBold = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)',
      '$fCode = New-Object System.Drawing.Font("Consolas", 11, [System.Drawing.FontStyle]::Bold)',
      '$paperW = [Math]::Max(280, [int]$pd.DefaultPageSettings.PaperSize.Width)',
      '$isThermal = ($targetPrinter -match "tm-t|epson|pos|80mm|58mm|thermal|xprinter|rongta|tvs|bixolon|star|citizen|sewoo|receipt") -or ($paperW -le 360)',
      '$w = if ($isThermal) { 272 } else { [Math]::Min(270, [Math]::Max(200, $paperW - 24)) }',
      '$x = if ($isThermal) { 8 } elseif ($paperW -gt 350) { 24 } else { 8 }',
      '$bmpM = New-Object System.Drawing.Bitmap(10, 10)',
      '$gM = [System.Drawing.Graphics]::FromImage($bmpM)',
      '$needY = 14 + 54 + 74',
      'if ($data.slipType -eq "room-query") { $needY += 18 }',
      'if ($data.contacts -and $data.contacts.Count -gt 0) {',
      '  $needY += 24',
      '  foreach ($c in $data.contacts) {',
      '    $cs = $gM.MeasureString($c.label, $fNumBold, [int]($w - 94))',
      '    $needY += [Math]::Max(18, [int][Math]::Ceiling($cs.Height) + 2)',
      '  }',
      '  $needY += 5',
      '}',
      'if ($data.slipType -eq "room-query") {',
      '  $qs = $gM.MeasureString($data.message, $fNumBold, [int]($w - 14))',
      '  $needY += [Math]::Max(48, [int][Math]::Ceiling($qs.Height) + 34) + 10',
      '} else {',
      '  $needY += 74 + 4 + 18',
      '  if ($data.menu -and $data.menu.Count -gt 0) {',
      '    $needY += 5',
      '    foreach ($m in $data.menu) {',
      '      if ($m.type -eq "header") { $needY += 21 } else {',
      '        $ms = $gM.MeasureString($m.left, $fNumBold, [int]($w - 58))',
      '        $needY += [Math]::Max(18, [int][Math]::Ceiling($ms.Height) + 2)',
      '      }',
      '    }',
      '    $needY += 4',
      '  }',
      '  if ($data.terms -and $data.terms.Trim().Length -gt 0) { $needY += 52 }',
      '  $needY = [Math]::Max($needY, 420) + 20',
      '}',
      'if ($data.qrPath -and (Test-Path $data.qrPath)) { $needY += 128 }',
      '$gM.Dispose()',
      '$bmpM.Dispose()',
      '$calcH = [Math]::Max(450, [int]$needY + 36)',
      'function Draw-HotMagSlip($g, $x, $w) {',
      '  $y = [float]14',
      '  $center = New-Object System.Drawing.StringFormat',
      '  $center.Alignment = [System.Drawing.StringAlignment]::Center',
      '  $rightFmt = New-Object System.Drawing.StringFormat',
      '  $rightFmt.Alignment = [System.Drawing.StringAlignment]::Far',
      '  $penDash = New-Object System.Drawing.Pen([System.Drawing.Color]::Gray, 1)',
      '  $penDash.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash',
      '  $penBox = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1.5)',
      '  $g.DrawRectangle($penBox, $x, $y, $w, 46)',
      '  if ($data.logoPath -and (Test-Path $data.logoPath)) {',
      '    $g.FillRectangle([System.Drawing.Brushes]::White, ($x + 5), ($y + 5), 36, 36)',
      '    $limg = [System.Drawing.Image]::FromFile($data.logoPath)',
      '    $g.DrawImage($limg, ($x + 5), ($y + 5), 36, 36)',
      '    $limg.Dispose()',
      '    $r = New-Object System.Drawing.RectangleF(($x + 45), ($y + 6), ($w - 48), 20)',
      '    $g.DrawString($data.header, $fHead, [System.Drawing.Brushes]::Black, $r)',
      '    $r = New-Object System.Drawing.RectangleF(($x + 45), ($y + 25), ($w - 48), 16)',
      '    $g.DrawString($data.subheader, $fSub, [System.Drawing.Brushes]::DimGray, $r)',
      '  } else {',
      '    $r = New-Object System.Drawing.RectangleF($x, ($y + 6), $w, 20)',
      '    $g.DrawString($data.header, $fHead, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $r = New-Object System.Drawing.RectangleF($x, ($y + 25), $w, 16)',
      '    $g.DrawString($data.subheader, $fSub, [System.Drawing.Brushes]::DimGray, $r, $center)',
      '  }',
      '  $y += 54',
      '  if ($data.slipType -eq "room-query") {',
      '    $g.DrawString(("Room   : " + $data.roomNumber), $fGuest, [System.Drawing.Brushes]::Black, $x, $y)',
      '    $y += 18',
      '  }',
      '  $g.DrawString(("Guest  : " + $data.name), $fGuest, [System.Drawing.Brushes]::Black, $x, $y)',
      '  $y += 18',
      '  $g.DrawString(("Mobile : " + $data.phone), $fGuestInfo, [System.Drawing.Brushes]::Black, $x, $y)',
      '  $y += 18',
      '  $g.DrawString(("Date   : " + $data.date), $fGuestInfo, [System.Drawing.Brushes]::Black, $x, $y)',
      '  $y += 18',
      '  $g.DrawString(("Time   : " + $data.time), $fGuestInfo, [System.Drawing.Brushes]::Black, $x, $y)',
      '  $y += 20',
      '  if ($data.contacts -and $data.contacts.Count -gt 0) {',
      '    $g.DrawLine($penDash, $x, $y, ($x + $w), $y)',
      '    $y += 5',
      '    $r = New-Object System.Drawing.RectangleF($x, $y, $w, 18)',
      '    $g.DrawString("IMPORTANT TELEPHONE NUMBERS", $fNumBold, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y += 19',
      '    foreach ($c in $data.contacts) {',
      '      $cSize = $g.MeasureString($c.label, $fNumBold, [int]($w - 94))',
      '      $cH = [Math]::Max(18, [int][Math]::Ceiling($cSize.Height) + 2)',
      '      $rL = New-Object System.Drawing.RectangleF($x, $y, ($w - 94), $cH)',
      '      $g.DrawString($c.label, $fNumBold, [System.Drawing.Brushes]::Black, $rL)',
      '      if ($c.value) {',
      '        $rr = New-Object System.Drawing.RectangleF($x, $y, $w, 18)',
      '        $g.DrawString($c.value, $fNumBold, [System.Drawing.Brushes]::Black, $rr, $rightFmt)',
      '      }',
      '      $y += $cH',
      '    }',
      '    $y += 5',
      '  }',
      '  if ($data.slipType -eq "room-query") {',
      '    $qTitle = "GUEST QUERY / ORDER (" + $data.category + ")"',
      '    $qSize = $g.MeasureString($data.message, $fNumBold, [int]($w - 14))',
      '    $qBoxH = [Math]::Max(48, [int][Math]::Ceiling($qSize.Height) + 34)',
      '    $g.DrawRectangle($penBox, $x, $y, $w, $qBoxH)',
      '    $r = New-Object System.Drawing.RectangleF(($x + 6), ($y + 6), ($w - 12), 16)',
      '    $g.DrawString($qTitle.ToUpper(), $fMonoBold, [System.Drawing.Brushes]::Black, $r)',
      '    $rMsg = New-Object System.Drawing.RectangleF(($x + 6), ($y + 24), ($w - 12), ($qBoxH - 28))',
      '    $g.DrawString($data.message, $fNumBold, [System.Drawing.Brushes]::Black, $rMsg)',
      '    $y += $qBoxH + 10',
      '  } else {',
      '    $boxTop = $y',
      '    $boxH = 74',
      '    $g.DrawRectangle($penBox, $x, $boxTop, $w, $boxH)',
      '    $y += 6',
      '    $r = New-Object System.Drawing.RectangleF(($x + 4), $y, ($w - 8), 18)',
      '    $g.DrawString($data.offerTitle, $fBold, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y += 17',
      '    $r = New-Object System.Drawing.RectangleF(($x + 4), $y, ($w - 8), 20)',
      '    $g.DrawString($data.discountText, $fSub, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y += 18',
      '    $r = New-Object System.Drawing.RectangleF(($x + 4), $y, ($w - 8), 20)',
      '    $g.DrawString($data.couponCode, $fCode, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y = $boxTop + $boxH + 4',
      '    $r = New-Object System.Drawing.RectangleF($x, $y, $w, 15)',
      '    $g.DrawString(("Valid: " + $data.validHours), $fSub, [System.Drawing.Brushes]::DimGray, $r, $center)',
      '    $y += 18',
      '    if ($data.menu -and $data.menu.Count -gt 0) {',
      '      $g.DrawLine($penDash, $x, $y, ($x + $w), $y)',
      '      $y += 5',
      '      foreach ($m in $data.menu) {',
      '        if ($m.type -eq "header") {',
      '          $y += 2',
      '          $r = New-Object System.Drawing.RectangleF($x, $y, $w, 18)',
      '          $g.DrawString($m.text.ToUpper(), $fNumBold, [System.Drawing.Brushes]::Black, $r, $center)',
      '          $y += 19',
      '        } else {',
      '          $mSize = $g.MeasureString($m.left, $fNumBold, [int]($w - 58))',
      '          $mH = [Math]::Max(18, [int][Math]::Ceiling($mSize.Height) + 2)',
      '          $rL = New-Object System.Drawing.RectangleF($x, $y, ($w - 58), $mH)',
      '          $g.DrawString($m.left, $fNumBold, [System.Drawing.Brushes]::Black, $rL)',
      '          $rR = New-Object System.Drawing.RectangleF($x, $y, $w, 18)',
      '          $g.DrawString($m.right, $fNumBold, [System.Drawing.Brushes]::Black, $rR, $rightFmt)',
      '          $y += $mH',
      '        }',
      '      }',
      '      $y += 4',
      '    }',
      '    if ($data.terms -and $data.terms.Trim().Length -gt 0) {',
      '      $g.DrawLine($penDash, $x, $y, ($x + $w), $y)',
      '      $y += 6',
      '      $r = New-Object System.Drawing.RectangleF($x, $y, $w, 44)',
      '      $g.DrawString($data.terms, $fSub, [System.Drawing.Brushes]::DimGray, $r, $center)',
      '      $y += 46',
      '    }',
      '    $y = [Math]::Max($y, 420)',
      '    $r = New-Object System.Drawing.RectangleF($x, $y, $w, 16)',
      '    $g.DrawString("THANK YOU · VISIT AGAIN", $fMonoBold, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y += 18',
      '  }',
      '  if ($data.qrPath -and (Test-Path $data.qrPath)) {',
      '    $g.DrawLine($penDash, $x, $y, ($x + $w), $y)',
      '    $y += 6',
      '    $qrSize = 100',
      '    $qrX = $x + (($w - $qrSize) / 2)',
      '    $g.FillRectangle([System.Drawing.Brushes]::White, $qrX, $y, $qrSize, $qrSize)',
      '    $img = [System.Drawing.Image]::FromFile($data.qrPath)',
      '    $g.DrawImage($img, $qrX, $y, $qrSize, $qrSize)',
      '    $img.Dispose()',
      '    $y += $qrSize + 3',
      '    $r = New-Object System.Drawing.RectangleF($x, $y, $w, 15)',
      '    $g.DrawString("SCAN TO PAY", $fSub, [System.Drawing.Brushes]::Black, $r, $center)',
      '    $y += 16',
      '  }',
      '}',
      'if ($isThermal) {',
      '  $csCode = @"',
      'using System;',
      'using System.Drawing;',
      'using System.Drawing.Imaging;',
      'using System.IO;',
      'using System.Runtime.InteropServices;',
      'public class RawEscPosPrinter {',
      '    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]',
      '    public class DOCINFOA {',
      '        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;',
      '        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;',
      '        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;',
      '    }',
      '    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]',
      '    public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);',
      '    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true)]',
      '    public static extern bool ClosePrinter(IntPtr hPrinter);',
      '    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi)]',
      '    public static extern bool StartDocPrinter(IntPtr hPrinter, int level, [In] DOCINFOA di);',
      '    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true)]',
      '    public static extern bool EndDocPrinter(IntPtr hPrinter);',
      '    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true)]',
      '    public static extern bool StartPagePrinter(IntPtr hPrinter);',
      '    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true)]',
      '    public static extern bool EndPagePrinter(IntPtr hPrinter);',
      '    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true)]',
      '    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int dwCount, out int dwWritten);',
      '    public static byte[] BitmapToEscPos(Bitmap bmp) {',
      '        int w = bmp.Width; int h = bmp.Height; int bytesPerRow = (w + 7) / 8;',
      '        var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);',
      '        try {',
      '            int stride = data.Stride;',
      '            byte[] rgb = new byte[Math.Abs(stride) * h];',
      '            Marshal.Copy(data.Scan0, rgb, 0, rgb.Length);',
      '            using (var ms = new MemoryStream()) {',
      '                ms.Write(new byte[] { 0x1B, 0x40 }, 0, 2);',
      '                int stripH = 256;',
      '                for (int y0 = 0; y0 < h; y0 += stripH) {',
      '                    int rows = Math.Min(stripH, h - y0);',
      '                    ms.Write(new byte[] { 0x1D, 0x76, 0x30, 0x00, (byte)(bytesPerRow & 0xFF), (byte)((bytesPerRow >> 8) & 0xFF), (byte)(rows & 0xFF), (byte)((rows >> 8) & 0xFF) }, 0, 8);',
      '                    byte[] rowBuf = new byte[bytesPerRow];',
      '                    for (int y = y0; y < y0 + rows; y++) {',
      '                        Array.Clear(rowBuf, 0, bytesPerRow);',
      '                        int rowOffset = y * stride;',
      '                        for (int x = 0; x < w; x++) {',
      '                            int idx = rowOffset + x * 3;',
      '                            if ((rgb[idx + 2] * 299 + rgb[idx + 1] * 587 + rgb[idx] * 114) < 160000) {',
      '                                rowBuf[x >> 3] |= (byte)(0x80 >> (x & 7));',
      '                            }',
      '                        }',
      '                        ms.Write(rowBuf, 0, bytesPerRow);',
      '                    }',
      '                }',
      '                ms.Write(new byte[] { 0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00 }, 0, 7);',
      '                return ms.ToArray();',
      '            }',
      '        } finally { bmp.UnlockBits(data); }',
      '    }',
      '    public static void SendRaw(string printerName, byte[] bytes) {',
      '        IntPtr hPrinter;',
      '        if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) throw new Exception("OpenPrinter failed: " + Marshal.GetLastWin32Error());',
      '        try {',
      '            var di = new DOCINFOA { pDocName = "HotMagSlip", pDataType = "RAW" };',
      '            if (!StartDocPrinter(hPrinter, 1, di)) throw new Exception("StartDocPrinter failed");',
      '            try {',
      '                if (!StartPagePrinter(hPrinter)) throw new Exception("StartPagePrinter failed");',
      '                try {',
      '                    IntPtr p = Marshal.AllocCoTaskMem(bytes.Length);',
      '                    try { Marshal.Copy(bytes, 0, p, bytes.Length); int w; if (!WritePrinter(hPrinter, p, bytes.Length, out w)) throw new Exception("WritePrinter failed"); }',
      '                    finally { Marshal.FreeCoTaskMem(p); }',
      '                } finally { EndPagePrinter(hPrinter); }',
      '            } finally { EndDocPrinter(hPrinter); }',
      '        } finally { ClosePrinter(hPrinter); }',
      '    }',
      '}',
      '"@',
      '  Add-Type -TypeDefinition $csCode -ReferencedAssemblies System.Drawing',
      '  $bmpR = New-Object System.Drawing.Bitmap(576, [int]($calcH * 2))',
      '  $gR = [System.Drawing.Graphics]::FromImage($bmpR)',
      '  $gR.Clear([System.Drawing.Color]::White)',
      '  $gR.ScaleTransform(2.0, 2.0)',
      '  $gR.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit',
      '  Draw-HotMagSlip $gR $x $w',
      '  $gR.Dispose()',
      '  $rawBytes = [RawEscPosPrinter]::BitmapToEscPos($bmpR)',
      '  $bmpR.Dispose()',
      '  [RawEscPosPrinter]::SendRaw($targetPrinter, $rawBytes)',
      '} else {',
      '  $pd.add_PrintPage({',
      '    param($sender, $ev)',
      '    $ev.Graphics.Clear([System.Drawing.Color]::White)',
      '    Draw-HotMagSlip $ev.Graphics $x $w',
      '    $ev.HasMorePages = $false',
      '  })',
      '  $pd.Print()',
      '}',
      '$pd.Dispose()',
      'Write-Output "NATIVE_PRINT_OK"',
    ];
    fs.writeFileSync(tmpPs1Path, '\uFEFF' + psLines.join('\r\n'), 'utf8');

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs1Path, '-DataPath', tmpJsonPath],
      { timeout: 25000 },
      (err, stdout, stderr) => {
        for (const f of [tmpJsonPath, tmpPs1Path, tmpQrPath, tmpLogoPath]) {
          if (f) {
            try { fs.unlinkSync(f); } catch {}
          }
        }
        if (err) {
          return reject(new Error(stderr?.trim() || err.message || 'Native GDI print failed'));
        }
        resolve(stdout?.trim() || 'NATIVE_PRINT_OK');
      },
    );
  });
}

async function acknowledgeSlipPrint(slip) {
  if (slip.slipType === 'room-query' && slip.queryId) {
    try {
      await fetchBackendJson(`/api/room-queries/${encodeURIComponent(slip.queryId)}/ack-print`, {
        method: 'POST',
      });
    } catch {
      // ignore ack failure
    }
    return;
  }
  if (slip.logId && !String(slip.logId).startsWith('test-')) {
    await acknowledgeLog(slip.logId);
  }
}

async function printWindowsSilentSlip(slip) {
  const printers =
    mainWindow && !mainWindow.isDestroyed()
      ? await mainWindow.webContents.getPrintersAsync().catch(() => [])
      : [];
  const wanted = (currentConfig.printerShare || '').trim();
  const matched = wanted
    ? printers.find((p) => p.name.toLowerCase() === wanted.toLowerCase())
    : printers.find((p) => p.isDefault) || printers[0];
  const resolvedDevice = matched ? matched.name : wanted;

  // 1. Primary: Native Windows GDI+ PrintDocument (direct to Windows spooler, bypasses Chromium PDF blockers)
  try {
    await printWindowsNativeGdi(slip, resolvedDevice);
    sendToUi('agent:printer-status', {
      ready: true,
      label: `Ready (${resolvedDevice || 'Default'})`,
    });
    logJob(
      'PRINT',
      `Direct-printed slip ${slip.couponCode || slip.roomNumber || ''} to ${resolvedDevice || 'Default Printer'}`,
      'ok',
    );
    await acknowledgeSlipPrint(slip);
    return;
  } catch (gdiErr) {
    logJob('PRINT', `Native GDI note (${resolvedDevice}): ${gdiErr.message} — trying Electron fallback`, 'error');
  }

  // 2. Fallback: Electron BrowserWindow silent print
  const html = buildSlipHtml(slip);
  const tmpHtmlPath = path.join(
    os.tmpdir(),
    `hotmag-slip-${Date.now()}-${Math.random().toString(36).slice(2)}.html`,
  );
  fs.writeFileSync(tmpHtmlPath, html, 'utf8');

  const printWin = new BrowserWindow({
    show: false,
    width: 420,
    height: 700,
    webPreferences: {
      backgroundThrottling: false,
    },
  });

  const runPrint = (opts) =>
    new Promise((resolve, reject) => {
      printWin.webContents.print(opts, (success, failureReason) => {
        if (success) resolve();
        else reject(new Error(failureReason || 'Windows print failed'));
      });
    });

  try {
    await printWin.loadFile(tmpHtmlPath);
    await new Promise((r) => setTimeout(r, 300));

    const baseOpts = {
      silent: true,
      printBackground: true,
      ...(resolvedDevice ? { deviceName: resolvedDevice } : {}),
    };

    try {
      await runPrint({ ...baseOpts, margins: { marginType: 'printableArea' } });
    } catch {
      await runPrint(baseOpts);
    }

    sendToUi('agent:printer-status', {
      ready: true,
      label: `Ready (${resolvedDevice || 'Default'})`,
    });
    logJob(
      'PRINT',
      `Auto-printed slip ${slip.couponCode || slip.roomNumber || ''} to ${resolvedDevice || 'Default Printer'}`,
      'ok',
    );
    await acknowledgeSlipPrint(slip);
  } finally {
    if (!printWin.isDestroyed()) printWin.close();
    try {
      fs.unlinkSync(tmpHtmlPath);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

function enqueuePrintSlip(slip) {
  printQueue.push(slip);
  if (!isPrinting) {
    void drainPrintQueue();
  }
}

async function drainPrintQueue() {
  isPrinting = true;
  while (printQueue.length > 0) {
    const slip = printQueue.shift();
    await printCouponSlip(slip);
  }
  isPrinting = false;
}

async function printCouponSlip(rawSlip) {
  const slip = await resolveSlipImages(rawSlip);
  if (currentConfig.printerMode === 'simulator') {
    await renderSimulatedPdfSlip(slip);
    logJob('PRINT', `Simulated slip ${slip.couponCode || slip.roomNumber || ''} for ${slip.name}`, 'ok');
    await acknowledgeSlipPrint(slip);
    return;
  }
  if (currentConfig.printerMode === 'windows') {
    try {
      await printWindowsSilentSlip(slip);
    } catch (err) {
      const msg = err?.message || 'Windows print failed';
      sendToUi('agent:printer-status', { ready: false, label: `Error: ${msg}` });
      logJob('PRINT', `Print failed (${slip.couponCode}): ${msg}`, 'error');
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
    printer.println(
      slip.slipType === 'room-query'
        ? 'Room Service & Guest Request Slip'
        : 'We welcome you at Motel Divine International',
    );
    printer.drawLine();

    if (slip.slipType === 'room-query') {
      printer.alignLeft();
      printer.bold(true);
      printer.setTextDoubleHeight();
      printer.println(`Room   : ${slip.roomNumber || '-'}`);
      printer.println(`Guest  : ${slip.name || 'Guest'}`);
      printer.setTextNormal();
      printer.println(`Mobile : ${slip.phone || '-'}`);
      printer.println(`Date   : ${new Date(slip.timestamp || Date.now()).toLocaleString()}`);
      printer.bold(false);
      printer.drawLine();

      const contacts = parseSlipContacts(slip.importantContacts);
      if (contacts.length > 0) {
        printer.alignCenter();
        printer.bold(true);
        printer.println('IMPORTANT TELEPHONE NUMBERS');
        printer.alignLeft();
        for (const c of contacts) {
          printer.println(`${c.label}: ${c.value}`);
        }
        printer.bold(false);
        printer.drawLine();
      }

      printer.alignLeft();
      printer.bold(true);
      printer.println(`GUEST QUERY / ORDER (${String(slip.category || 'General').toUpperCase()})`);
      printer.setTextDoubleHeight();
      printer.println(slip.message || '');
      printer.setTextNormal();
      printer.bold(false);
      printer.drawLine();

      if (slip.paymentQrDataUrl && String(slip.paymentQrDataUrl).startsWith('data:image/')) {
        const b64 = String(slip.paymentQrDataUrl).split(',')[1];
        if (b64) {
          printer.alignCenter();
          await printer.printImageBuffer(Buffer.from(b64, 'base64'));
          printer.println('Scan to Pay');
        }
      }
      printer.newLine();
      printer.cut();

      await printer.execute();
      sendToUi('agent:printer-status', { ready: true, label: `Ready (${iface})` });
      logJob('PRINT', `Printed room query slip for ${slip.roomNumber}`, 'ok');
      await acknowledgeSlipPrint(slip);
      return;
    }

    if (slip.paymentQrDataUrl && String(slip.paymentQrDataUrl).startsWith('data:image/')) {
      const b64 = String(slip.paymentQrDataUrl).split(',')[1];
      if (b64) {
        await printer.printImageBuffer(Buffer.from(b64, 'base64'));
        printer.println('Scan to Pay');
        printer.drawLine();
      }
    }

    printer.alignLeft();
    printer.bold(true);
    printer.setTextDoubleHeight();
    printer.println(`Name   : ${slip.name || 'Guest'}`);
    printer.setTextNormal();
    printer.println(`Mobile : ${slip.phone || '-'}`);
    printer.println(`Date   : ${new Date(slip.timestamp || Date.now()).toLocaleString()}`);
    printer.bold(false);
    printer.drawLine();

    printer.alignCenter();
    printer.bold(true);
    printer.println(String(slip.offerTitle || 'WELCOME OFFER').toUpperCase());
    printer.bold(false);
    printer.println(slip.discountText || '');
    printer.newLine();
    printer.setTextDoubleHeight();
    printer.bold(true);
    printer.println(slip.couponCode);
    printer.bold(false);
    printer.setTextNormal();
    printer.println(`Valid: ${slip.validHours || 'Valid Today'}`);
    printer.newLine();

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
    const headers = {
      'Content-Type': 'application/json',
      'x-reception-key': currentConfig.receptionKey || 'hotmag_reception_2026',
    };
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
    logJob('SOCKET', 'Connected to HotMag backend', 'ok');
    sendToUi('agent:data-refresh', {});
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
    sendToUi('agent:data-refresh', {});
  });

  socket.on('log:created', () => sendToUi('agent:data-refresh', {}));
  socket.on('log:updated', () => sendToUi('agent:data-refresh', {}));

  socket.on('room:query-voice', (payload) => {
    if (isDuplicateEvent('room-voice', payload?.id)) return;
    speakRoomQuery(payload);
    sendToUi('agent:data-refresh', {});
  });
  socket.on('room:query-created', () => sendToUi('agent:data-refresh', {}));
  socket.on('room:query-updated', () => sendToUi('agent:data-refresh', {}));

  socket.on('room:query-print', (payload) => {
    const dedupKey = payload?.reprint
      ? `reprint-${payload?.queryId}-${Date.now()}`
      : payload?.queryId;
    if (isDuplicateEvent('room-print', dedupKey)) return;
    logJob(
      'PRINT',
      `Room query slip received for ${payload?.roomNumber || 'Room'} (${payload?.category || 'General'})`,
      'ok',
    );
    enqueuePrintSlip(payload);
  });

  socket.on('guest:print-slip', (payload) => {
    if (isDuplicateEvent('print', payload?.logId)) return;
    logJob(
      'SOCKET',
      `Live print received for ${payload?.name || 'Guest'} (${payload?.couponCode || ''})`,
      'ok',
    );
    enqueuePrintSlip(payload);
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
      enqueuePrintSlip(payload);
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

async function listWindowsPrinters() {
  const byName = new Map();
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const electronPrinters = await mainWindow.webContents.getPrintersAsync();
      for (const p of electronPrinters) {
        if (!p?.name) continue;
        byName.set(p.name.toLowerCase(), {
          name: p.name,
          displayName: p.displayName || p.name,
          isDefault: Boolean(p.isDefault),
          portName: '',
          shareName: '',
        });
      }
    }
  } catch {
    // ignore
  }

  if (process.platform === 'win32') {
    await new Promise((resolve) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Get-Printer | Select-Object Name,PortName,ShareName | ConvertTo-Json -Compress',
        ],
        { timeout: 5000 },
        (err, stdout) => {
          if (!err && stdout) {
            try {
              const parsed = JSON.parse(stdout.trim());
              const arr = Array.isArray(parsed) ? parsed : [parsed];
              for (const p of arr) {
                if (!p?.Name) continue;
                const key = String(p.Name).toLowerCase();
                const existing = byName.get(key) || {
                  name: p.Name,
                  displayName: p.Name,
                  isDefault: false,
                };
                byName.set(key, {
                  ...existing,
                  portName: p.PortName || existing.portName || '',
                  shareName: p.ShareName || existing.shareName || '',
                });
              }
            } catch {
              // ignore
            }
          }
          resolve();
        },
      );
    });
  }
  return Array.from(byName.values());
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
    width: 1020,
    height: 780,
    backgroundColor: '#0b0f17',
    title: 'HotMag Reception',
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
    voiceTemplate: String(next.voiceTemplate || '').trim() || 'Welcome to Motel Divine, {name}',
    roomVoiceTemplate:
      String(next.roomVoiceTemplate || '').trim() ||
      'Attention reception. {name} from {room} needs {category}. {message}',
    voiceShortName: String(next.voiceShortName || '').trim() || 'en-IN-NeerjaNeural',
    welcomeSpeakerId: String(next.welcomeSpeakerId || 'default'),
    roomSpeakerId: String(next.roomSpeakerId || 'default'),
    hotelLogoDataUrl:
      typeof next.hotelLogoDataUrl === 'string'
        ? next.hotelLogoDataUrl
        : currentConfig.hotelLogoDataUrl || '',
    paymentQrDataUrl:
      typeof next.paymentQrDataUrl === 'string'
        ? next.paymentQrDataUrl
        : currentConfig.paymentQrDataUrl || '',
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

ipcMain.handle('agent:get-voices', async () => getEdgeVoices());

ipcMain.handle('agent:synthesize-speech', async (_e, text, voiceShortName) => {
  return synthesizeSpeechEdge(text, voiceShortName);
});

ipcMain.handle('agent:test-room-voice', () => {
  speakRoomQuery({
    guestName: 'Shyam Ji',
    roomNumber: 'Room 101',
    category: 'Room Service',
    message: 'Please send two bottles of water.',
  });
  return { ok: true };
});

async function fetchBackendJson(urlPath, options = {}) {
  if (!currentConfig.backendUrl || !currentConfig.businessId) {
    throw new Error('Configure Backend URL & Business ID first');
  }
  const headers = {
    'Content-Type': 'application/json',
    'x-reception-key': currentConfig.receptionKey || 'hotmag_reception_2026',
    ...(options.headers || {}),
  };
  const sep = urlPath.includes('?') ? '&' : '?';
  const fullUrl = `${currentConfig.backendUrl}${urlPath}${sep}businessId=${encodeURIComponent(currentConfig.businessId)}`;
  const res = await fetch(fullUrl, { ...options, headers });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }
  return res.json();
}

ipcMain.handle('agent:fetch-dashboard', async () => {
  const [waRes, roomRes] = await Promise.all([
    fetchBackendJson('/api/logs?limit=50'),
    fetchBackendJson('/api/room-queries'),
  ]);
  return {
    whatsappLogs: waRes.logs || [],
    roomQueries: roomRes.items || [],
  };
});

ipcMain.handle('agent:reprint-log', async (_e, logId) => {
  await fetchBackendJson(`/api/logs/${encodeURIComponent(logId)}/reprint`, { method: 'POST' });
  return { ok: true };
});

ipcMain.handle('agent:replay-room-query', async (_e, queryId) => {
  await fetchBackendJson(`/api/room-queries/${encodeURIComponent(queryId)}/replay-voice`, {
    method: 'POST',
  });
  return { ok: true };
});

ipcMain.handle('agent:reprint-room-query', async (_e, queryId) => {
  await fetchBackendJson(`/api/room-queries/${encodeURIComponent(queryId)}/reprint`, {
    method: 'POST',
  });
  return { ok: true };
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
  let liveOffer = null;
  try {
    const res = await fetchBackendJson('/api/logs/active-offer');
    liveOffer = res?.offer || null;
  } catch {
    liveOffer = null;
  }

  enqueuePrintSlip({
    logId: `test-${Date.now()}`,
    name: 'Mr. Shyam Kumar',
    phone: '+91 9876543210',
    couponCode: `${liveOffer?.couponPrefix || 'DIVINE'}-TEST-4821`,
    offerTitle: liveOffer?.offerTitle || 'Morning Printer Check',
    discountText: liveOffer?.discountText || 'Flat 15% OFF on Dine-In & Room Service',
    validHours: liveOffer?.validHours || 'Valid Today',
    termsAndConditions:
      liveOffer?.termsAndConditions || 'Test receipt generated from HotMag Reception.',
    paymentQrDataUrl: liveOffer?.paymentQrDataUrl || null,
    hotelLogoDataUrl: liveOffer?.hotelLogoDataUrl || null,
    importantContacts: liveOffer?.importantContacts || '',
    menuHighlights: liveOffer?.menuHighlights || '',
    timestamp: new Date().toISOString(),
  });
  return { ok: true };
});

ipcMain.handle('agent:check-printer', () => checkPrinterHealth());

ipcMain.handle('agent:get-version', () => app.getVersion());

ipcMain.handle('agent:check-updates', async () => {
  if (!app.isPackaged) {
    sendToUi('agent:update-status', {
      state: 'idle',
      message: 'Auto-update runs only in packaged .exe builds.',
    });
    return { dev: true };
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    const msg = err?.message || 'Update check failed';
    sendToUi('agent:update-status', { state: 'error', message: msg });
    return { ok: false, error: msg };
  }
});

ipcMain.handle('agent:install-update', () => {
  if (app.isPackaged) {
    autoUpdater.quitAndInstall(false, true);
  }
  return { ok: true };
});

function setupAutoUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    sendToUi('agent:update-status', { state: 'checking', message: 'Checking for updates...' });
  });
  autoUpdater.on('update-available', (info) => {
    logJob('UPDATE', `New version v${info.version} found — downloading...`, 'ok');
    sendToUi('agent:update-status', {
      state: 'downloading',
      version: info.version,
      message: `Downloading v${info.version}...`,
    });
  });
  autoUpdater.on('update-not-available', () => {
    sendToUi('agent:update-status', {
      state: 'latest',
      message: `Up to date (v${app.getVersion()})`,
    });
  });
  autoUpdater.on('download-progress', (p) => {
    const pct = Math.round(p?.percent || 0);
    sendToUi('agent:update-status', {
      state: 'downloading',
      message: `Downloading update... ${pct}%`,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    logJob('UPDATE', `v${info.version} ready — click Restart to install.`, 'ok');
    sendToUi('agent:update-status', {
      state: 'ready',
      version: info.version,
      message: `Update v${info.version} ready to install`,
    });
  });
  autoUpdater.on('error', (err) => {
    logJob('UPDATE', `Auto-update check error: ${err?.message || err}`, 'error');
    sendToUi('agent:update-status', {
      state: 'error',
      message: 'Update check unavailable right now',
    });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, 3500);
    setInterval(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, 4 * 60 * 60 * 1000);
  }
}

app.whenReady().then(() => {
  createWindow();
  setupAutoUpdater();
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
