const el = (id) => document.getElementById(id);

let currentConfig = {};
let roomQueriesCache = [];
let allEdgeVoices = [];

// 5-Second Sequential Announcement Queue
const speechQueue = [];
let isSpeaking = false;

function updateQueueBadge() {
  const pill = el('queuePill');
  const count = el('queueCount');
  if (speechQueue.length > 0 || isSpeaking) {
    pill.classList.remove('hidden');
    count.textContent = String(speechQueue.length + (isSpeaking ? 1 : 0));
  } else {
    pill.classList.add('hidden');
  }
}

function enqueueSpeech(job) {
  speechQueue.push(job);
  updateQueueBadge();
  if (!isSpeaking) {
    void processSpeechQueue();
  }
}

async function playSpeechJob(job) {
  const speakerId =
    job.channel === 'room'
      ? currentConfig.roomSpeakerId || 'default'
      : currentConfig.welcomeSpeakerId || 'default';

  const voiceShortName =
    job.voiceShortName || currentConfig.voiceShortName || 'en-IN-NeerjaNeural';

  let audioDataUrl = null;
  try {
    audioDataUrl = await Promise.race([
      window.receptionAgent.synthesizeSpeech(job.text, voiceShortName),
      new Promise((resolve) => setTimeout(() => resolve(null), 12000)),
    ]);
  } catch {
    audioDataUrl = null;
  }

  if (audioDataUrl) {
    const played = await new Promise((resolve) => {
      const audio = new Audio(audioDataUrl);
      let settled = false;
      let safetyTimer = setTimeout(() => finish(true), 20000);
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        try {
          audio.pause();
          audio.src = '';
        } catch {
          // ignore cleanup errors
        }
        resolve(ok);
      };
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          clearTimeout(safetyTimer);
          safetyTimer = setTimeout(() => finish(true), Math.ceil(audio.duration * 1000) + 4000);
        }
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      (async () => {
        try {
          if (speakerId && speakerId !== 'default' && typeof audio.setSinkId === 'function') {
            try {
              await Promise.race([
                audio.setSinkId(speakerId),
                new Promise((_, reject) => setTimeout(() => reject(new Error('setSinkId timeout')), 3000)),
              ]);
            } catch {
              // Selected speaker unavailable/changed — fall back to system default speaker
              try {
                await audio.setSinkId('default');
              } catch {
                // ignore
              }
            }
          }
          await audio.play();
        } catch {
          finish(false);
        }
      })();
    });
    if (played) return;
  }

  // Fallback to browser SpeechSynthesis (with safety timeout so queue never deadlocks)
  if ('speechSynthesis' in window) {
    await new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => finish(), 12000);
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(job.text);
        u.lang = 'en-IN';
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.speak(u);
      } catch {
        finish();
      }
    });
  }
}

async function processSpeechQueue() {
  if (isSpeaking) return;
  isSpeaking = true;
  updateQueueBadge();
  try {
    while (speechQueue.length > 0) {
      const job = speechQueue.shift();
      updateQueueBadge();
      try {
        await Promise.race([
          playSpeechJob(job),
          new Promise((resolve) => setTimeout(resolve, 25000)),
        ]);
      } catch {
        // ignore individual job errors so remaining queue keeps playing
      }
      if (speechQueue.length > 0) {
        // 5-second gap between queued announcements
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  } finally {
    isSpeaking = false;
    updateQueueBadge();
  }
}

function togglePrinterModeUI() {
  const mode = el('printerMode').value;
  el('lanFields').classList.toggle('hidden', mode !== 'lan');
  el('usbFields').classList.toggle('hidden', mode !== 'usb' && mode !== 'windows');
  const lbl = el('printerShareLabel');
  if (lbl) {
    lbl.textContent =
      mode === 'windows'
        ? 'Windows Printer Name (Inkjet / Laser / Any)'
        : 'Windows Printer Share Name (Raw ESC/POS)';
  }
}

async function populateSpeakers() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    for (const selId of ['welcomeSpeakerId', 'roomSpeakerId']) {
      const sel = el(selId);
      const prev = sel.value || currentConfig[selId] || 'default';
      sel.innerHTML = '<option value="default">System Default Speaker</option>';
      outputs.forEach((d, idx) => {
        if (!d.deviceId || d.deviceId === 'default') return;
        const opt = document.createElement('option');
        opt.value = d.deviceId;
        opt.textContent = d.label || `Speaker ${idx + 1}`;
        sel.appendChild(opt);
      });
      const hasPrev = Array.from(sel.options).some((o) => o.value === prev);
      sel.value = hasPrev ? prev : 'default';
    }
  } catch {
    // ignore permission errors
  }
}

function formatVoiceLabel(v) {
  const shortPart = String(v.ShortName || '').split('-').slice(2).join('-') || v.ShortName;
  const cleanName = shortPart.replace(/Neural$/i, '');
  return v.Gender ? `${cleanName} (${v.Gender})` : cleanName;
}

function renderVoiceOptionsForLocale(locale, preferredVoice) {
  const voiceSel = el('voiceShortName');
  const filtered = allEdgeVoices.filter((v) => v.Locale === locale);
  voiceSel.innerHTML = '';
  filtered.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.ShortName;
    opt.textContent = formatVoiceLabel(v);
    voiceSel.appendChild(opt);
  });
  if (preferredVoice && filtered.some((v) => v.ShortName === preferredVoice)) {
    voiceSel.value = preferredVoice;
  } else if (filtered.length > 0) {
    voiceSel.value = filtered[0].ShortName;
  }
}

async function populateVoices(savedVoiceShortName) {
  try {
    allEdgeVoices = await window.receptionAgent.getVoices();
    if (!Array.isArray(allEdgeVoices) || allEdgeVoices.length === 0) return;

    const localeMap = new Map();
    allEdgeVoices.forEach((v) => {
      if (!localeMap.has(v.Locale)) {
        localeMap.set(v.Locale, v.LocaleName || v.Locale);
      }
    });

    const priority = ['en-IN', 'hi-IN', 'en-US', 'en-GB'];
    const locales = Array.from(localeMap.entries()).sort((a, b) => {
      const ia = priority.indexOf(a[0]);
      const ib = priority.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a[1]).localeCompare(String(b[1]));
    });

    const locSel = el('voiceLocale');
    locSel.innerHTML = '';
    locales.forEach(([loc, name]) => {
      const opt = document.createElement('option');
      opt.value = loc;
      opt.textContent = `${name} [${loc}]`;
      locSel.appendChild(opt);
    });

    const targetVoice = savedVoiceShortName || 'en-IN-NeerjaNeural';
    const matched = allEdgeVoices.find((v) => v.ShortName === targetVoice);
    const targetLocale = matched ? matched.Locale : locales[0][0];
    locSel.value = targetLocale;
    renderVoiceOptionsForLocale(targetLocale, targetVoice);
  } catch {
    // ignore voice load error
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function refreshDashboard() {
  try {
    const data = await window.receptionAgent.fetchDashboard();
    const waRows = data.whatsappLogs || [];
    const roomRows = data.roomQueries || [];
    roomQueriesCache = roomRows;

    const waTbody = el('waTbody');
    if (waRows.length === 0) {
      waTbody.innerHTML =
        '<tr><td colspan="4" style="color:#6b7280;text-align:center;padding:20px;">No WhatsApp check-ins yet.</td></tr>';
    } else {
      waTbody.innerHTML = waRows
        .map((r) => {
          const dt = new Date(r.checkInTime);
          return `<tr>
            <td><strong>${escapeHtml(r.name)}</strong></td>
            <td class="mono">${escapeHtml(r.phone)}</td>
            <td style="color:#9ca3af;font-size:12px;">${escapeHtml(dt.toLocaleDateString())} · ${escapeHtml(dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</td>
            <td style="text-align:right;"><button class="btn" data-reprint="${escapeHtml(r.id)}">Reprint</button></td>
          </tr>`;
        })
        .join('');
    }

    const roomTbody = el('roomTbody');
    if (roomRows.length === 0) {
      roomTbody.innerHTML =
        '<tr><td colspan="5" style="color:#6b7280;text-align:center;padding:20px;">No room queries yet.</td></tr>';
    } else {
      roomTbody.innerHTML = roomRows
        .map((q) => {
          const dt = new Date(q.createdAt);
          return `<tr>
            <td><span class="badge-room">${escapeHtml(q.roomNumber)}</span></td>
            <td style="font-size:12px;color:#cbd5e1;">${escapeHtml(q.category)}</td>
            <td>${escapeHtml(q.message)}</td>
            <td style="color:#9ca3af;font-size:12px;">${escapeHtml(dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</td>
            <td style="text-align:right;white-space:nowrap;">
              <button class="btn" data-replay-room="${escapeHtml(q.id)}">Announce</button>
              <button class="btn" style="margin-left:4px;" data-reprint-room="${escapeHtml(q.id)}">Reprint</button>
            </td>
          </tr>`;
        })
        .join('');
    }
  } catch (err) {
    el('waTbody').innerHTML = `<tr><td colspan="4" style="color:#f87171;text-align:center;padding:18px;">${escapeHtml(err?.message || 'Configure Business ID in Setup')}</td></tr>`;
  }
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.dataset.tab;
    ['whatsapp', 'room', 'activity', 'setup'].forEach((t) => {
      el(`tab-${t}`).classList.toggle('hidden', t !== tab);
    });
  });
});

// Delegated clicks for Reprint and Announce
el('waTbody').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-reprint]');
  if (!btn) return;
  const id = btn.getAttribute('data-reprint');
  btn.disabled = true;
  try {
    await window.receptionAgent.reprintLog(id);
  } finally {
    btn.disabled = false;
  }
});

el('roomTbody').addEventListener('click', async (e) => {
  const replayBtn = e.target.closest('[data-replay-room]');
  if (replayBtn) {
    const id = replayBtn.getAttribute('data-replay-room');
    replayBtn.disabled = true;
    try {
      await window.receptionAgent.replayRoomQuery(id);
    } finally {
      replayBtn.disabled = false;
    }
    return;
  }
  const reprintBtn = e.target.closest('[data-reprint-room]');
  if (reprintBtn) {
    const id = reprintBtn.getAttribute('data-reprint-room');
    reprintBtn.disabled = true;
    try {
      await window.receptionAgent.reprintRoomQuery(id);
    } finally {
      reprintBtn.disabled = false;
    }
  }
});

el('btnRepeatLastRoom').addEventListener('click', async () => {
  const latest = roomQueriesCache[0];
  if (!latest) return;
  await window.receptionAgent.replayRoomQuery(latest.id);
});

el('btnRefreshWa').addEventListener('click', () => void refreshDashboard());
el('btnRefreshRoom').addEventListener('click', () => void refreshDashboard());
el('btnRefreshSpeakers').addEventListener('click', () => void populateSpeakers());
el('printerMode').addEventListener('change', togglePrinterModeUI);

el('btnSave').addEventListener('click', async () => {
  currentConfig = await window.receptionAgent.saveConfig({
    backendUrl: el('backendUrl').value,
    businessId: el('businessId').value,
    receptionKey: el('receptionKey').value,
    printerMode: el('printerMode').value,
    printerIp: el('printerIp').value,
    printerPort: Number(el('printerPort').value) || 9100,
    printerShare: el('printerShare').value,
    welcomeSpeakerId: el('welcomeSpeakerId').value,
    roomSpeakerId: el('roomSpeakerId').value,
    voiceTemplate: el('voiceTemplate').value,
    roomVoiceTemplate: el('roomVoiceTemplate').value,
    voiceShortName: el('voiceShortName').value || 'en-IN-NeerjaNeural',
    hotelLogoDataUrl: currentConfig.hotelLogoDataUrl || '',
    paymentQrDataUrl: currentConfig.paymentQrDataUrl || '',
    autoStart: el('autoStart').checked,
  });
  void refreshDashboard();
});

function renderLocalImagePreview(imgId, dataUrl) {
  const img = el(imgId);
  if (!img) return;
  if (dataUrl) {
    img.src = dataUrl;
    img.classList.remove('hidden');
  } else {
    img.removeAttribute('src');
    img.classList.add('hidden');
  }
}

function readImageFileAsPngDataUrl(file, maxSize = 420) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width || 1, image.height || 1));
        const w = Math.max(1, Math.round(image.width * scale));
        const h = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(image, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      image.onerror = () => reject(new Error('Invalid image file'));
      image.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

el('hotelLogoFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const pngUrl = await readImageFileAsPngDataUrl(file, 300);
    currentConfig.hotelLogoDataUrl = pngUrl;
    renderLocalImagePreview('logoPreviewImg', pngUrl);
    currentConfig = await window.receptionAgent.saveConfig({ ...currentConfig, hotelLogoDataUrl: pngUrl });
  } catch {
    // ignore invalid file
  }
});

el('btnClearLogo').addEventListener('click', async () => {
  el('hotelLogoFile').value = '';
  currentConfig.hotelLogoDataUrl = '';
  renderLocalImagePreview('logoPreviewImg', '');
  currentConfig = await window.receptionAgent.saveConfig({ ...currentConfig, hotelLogoDataUrl: '' });
});

el('paymentQrFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const pngUrl = await readImageFileAsPngDataUrl(file, 420);
    currentConfig.paymentQrDataUrl = pngUrl;
    renderLocalImagePreview('qrPreviewImg', pngUrl);
    currentConfig = await window.receptionAgent.saveConfig({ ...currentConfig, paymentQrDataUrl: pngUrl });
  } catch {
    // ignore invalid file
  }
});

el('btnClearQr').addEventListener('click', async () => {
  el('paymentQrFile').value = '';
  currentConfig.paymentQrDataUrl = '';
  renderLocalImagePreview('qrPreviewImg', '');
  currentConfig = await window.receptionAgent.saveConfig({ ...currentConfig, paymentQrDataUrl: '' });
});

el('btnAutoDetect').addEventListener('click', async () => {
  const box = el('detectedBox');
  box.classList.remove('hidden');
  box.textContent = 'Scanning LAN & Windows printers...';
  const res = await window.receptionAgent.autoDetectPrinters();
  box.innerHTML = '';
  if (!res.lanPrinters.length && !res.usbPrinters.length) {
    box.textContent = 'No printers found. Use Virtual PDF Preview to test without hardware.';
    return;
  }
  res.lanPrinters.forEach((p) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.style.marginRight = '6px';
    b.textContent = `Use LAN ${p.ip}:${p.port}`;
    b.onclick = () => {
      el('printerMode').value = 'lan';
      el('printerIp').value = p.ip;
      el('printerPort').value = p.port;
      togglePrinterModeUI();
    };
    box.appendChild(b);
  });
  res.usbPrinters.forEach((p) => {
    const printerName = typeof p === 'string' ? p : p?.name || p?.shareName || '';
    if (!printerName) return;
    const b = document.createElement('button');
    b.className = 'btn';
    b.style.marginRight = '6px';
    b.style.marginBottom = '6px';
    b.textContent = p?.isDefault ? `Use Printer: ${printerName} (Default)` : `Use Printer: ${printerName}`;
    b.onclick = () => {
      el('printerMode').value = 'windows';
      el('printerShare').value = printerName;
      togglePrinterModeUI();
    };
    box.appendChild(b);
  });
  const dl = el('windowsPrinterList');
  if (dl) {
    dl.innerHTML = '';
    res.usbPrinters.forEach((p) => {
      const printerName = typeof p === 'string' ? p : p?.name || p?.shareName || '';
      if (!printerName) return;
      const opt = document.createElement('option');
      opt.value = printerName;
      dl.appendChild(opt);
    });
  }
});

el('voiceLocale').addEventListener('change', () => {
  renderVoiceOptionsForLocale(el('voiceLocale').value);
});

el('btnPreviewVoice').addEventListener('click', () => {
  const selectedVoice = el('voiceShortName').value || 'en-IN-NeerjaNeural';
  const sampleText = 'Mr Abhishek Singh, welcome to our hotel.';
  enqueueSpeech({ channel: 'welcome', text: sampleText, voiceShortName: selectedVoice });
});

el('btnTestVoice').addEventListener('click', () => {
  const tpl =
    (el('voiceTemplate')?.value && el('voiceTemplate').value.trim()) ||
    currentConfig.voiceTemplate ||
    'Welcome to Motel Divine, {name}';
  const selectedVoice =
    el('voiceShortName')?.value || currentConfig.voiceShortName || 'en-IN-NeerjaNeural';
  const spokenText = tpl.replace(/\{name\}/gi, 'Mr. Shyam');
  enqueueSpeech({ channel: 'welcome', text: spokenText, voiceShortName: selectedVoice });
});
el('btnTestRoomVoice').addEventListener('click', () => void window.receptionAgent.testRoomVoice());
el('btnTestPrint').addEventListener('click', () => void window.receptionAgent.testPrint());
el('btnCheckUpdates')?.addEventListener('click', async () => {
  const btn = el('btnCheckUpdates');
  if (btn) btn.textContent = 'Checking...';
  await window.receptionAgent.checkUpdates();
  if (btn) btn.textContent = 'Check Updates';
});
el('btnInstallUpdate')?.addEventListener('click', () => void window.receptionAgent.installUpdate());
el('btnInfo').addEventListener('click', () => el('infoModal').classList.remove('hidden'));
el('btnCloseInfo').addEventListener('click', () => el('infoModal').classList.add('hidden'));

window.receptionAgent.onServerStatus((s) => {
  el('serverDot').classList.toggle('ok', Boolean(s.connected));
  el('serverLabel').textContent = s.connected ? 'Server Online' : 'Connecting...';
});

window.receptionAgent.onPrinterStatus((p) => {
  el('printerDot').classList.toggle('ok', Boolean(p.ready));
  el('printerLabel').textContent = p.ready ? 'Printer Ready' : 'Printer Offline';
});

window.receptionAgent.onLog((entry) => {
  const div = document.createElement('div');
  div.className = `log-row ${entry.status === 'error' ? 'log-err' : 'log-ok'}`;
  div.textContent = `[${entry.time}] [${entry.type}] ${entry.message}`;
  const box = el('logBox');
  box.prepend(div);
  while (box.children.length > 60) box.removeChild(box.lastChild);
});

window.receptionAgent.onSpeakJob((job) => {
  if (job?.text) enqueueSpeech(job);
});

window.receptionAgent.onDataRefresh(() => {
  void refreshDashboard();
});

window.receptionAgent.onUpdateStatus((u) => {
  const pill = el('versionPill');
  const banner = el('updateBanner');
  const text = el('updateText');
  if (u?.state === 'ready') {
    if (banner && text) {
      text.textContent = u.message || 'New update downloaded and ready!';
      banner.classList.remove('hidden');
      banner.style.display = 'flex';
    }
  } else if (pill && u?.message) {
    pill.title = u.message;
    if (u.state === 'downloading' || u.state === 'latest') {
      pill.textContent = u.message;
    }
  }
});

async function init() {
  const ver = await window.receptionAgent.getVersion().catch(() => '1.1.1');
  if (el('versionPill')) el('versionPill').textContent = `v${ver}`;
  currentConfig = await window.receptionAgent.getConfig();
  el('backendUrl').value = currentConfig.backendUrl || '';
  el('businessId').value = currentConfig.businessId || '';
  el('receptionKey').value = currentConfig.receptionKey || '';
  el('printerMode').value = currentConfig.printerMode || 'simulator';
  el('printerIp').value = currentConfig.printerIp || '192.168.1.100';
  el('printerPort').value = currentConfig.printerPort || 9100;
  el('printerShare').value = currentConfig.printerShare || 'POS-80';
  el('voiceTemplate').value = currentConfig.voiceTemplate || 'Welcome to Motel Divine, {name}';
  const savedRoomTpl = (currentConfig.roomVoiceTemplate || '').trim();
  const isLegacyRoomTpl =
    savedRoomTpl === 'Attention reception. Room {room}, {category}. {message}' ||
    savedRoomTpl === 'Attention reception. {room}, {category}. {message}';
  el('roomVoiceTemplate').value =
    !savedRoomTpl || isLegacyRoomTpl
      ? 'Attention reception. {name} from {room} needs {category}. {message}'
      : savedRoomTpl;
  el('autoStart').checked = Boolean(currentConfig.autoStart);
  renderLocalImagePreview('logoPreviewImg', currentConfig.hotelLogoDataUrl || '');
  renderLocalImagePreview('qrPreviewImg', currentConfig.paymentQrDataUrl || '');
  togglePrinterModeUI();
  await Promise.all([
    populateSpeakers(),
    populateVoices(currentConfig.voiceShortName || 'en-IN-NeerjaNeural'),
  ]);
  if (currentConfig.welcomeSpeakerId) el('welcomeSpeakerId').value = currentConfig.welcomeSpeakerId;
  if (currentConfig.roomSpeakerId) el('roomSpeakerId').value = currentConfig.roomSpeakerId;
  await refreshDashboard();
  setInterval(() => {
    void refreshDashboard();
  }, 30000);
}

void init();
