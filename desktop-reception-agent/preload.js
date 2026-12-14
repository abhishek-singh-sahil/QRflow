const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receptionAgent', {
  getConfig: () => ipcRenderer.invoke('agent:get-config'),
  saveConfig: (cfg) => ipcRenderer.invoke('agent:save-config', cfg),
  autoDetectPrinters: () => ipcRenderer.invoke('agent:auto-detect-printers'),
  testVoice: () => ipcRenderer.invoke('agent:test-voice'),
  testRoomVoice: () => ipcRenderer.invoke('agent:test-room-voice'),
  testPrint: () => ipcRenderer.invoke('agent:test-print'),
  checkPrinter: () => ipcRenderer.invoke('agent:check-printer'),
  fetchDashboard: () => ipcRenderer.invoke('agent:fetch-dashboard'),
  reprintLog: (logId) => ipcRenderer.invoke('agent:reprint-log', logId),
  replayRoomQuery: (queryId) => ipcRenderer.invoke('agent:replay-room-query', queryId),
  reprintRoomQuery: (queryId) => ipcRenderer.invoke('agent:reprint-room-query', queryId),
  getVoices: () => ipcRenderer.invoke('agent:get-voices'),
  synthesizeSpeech: (text, voiceShortName) =>
    ipcRenderer.invoke('agent:synthesize-speech', text, voiceShortName),
  getVersion: () => ipcRenderer.invoke('agent:get-version'),
  checkUpdates: () => ipcRenderer.invoke('agent:check-updates'),
  installUpdate: () => ipcRenderer.invoke('agent:install-update'),
  onServerStatus: (cb) => ipcRenderer.on('agent:server-status', (_e, data) => cb(data)),
  onPrinterStatus: (cb) => ipcRenderer.on('agent:printer-status', (_e, data) => cb(data)),
  onLog: (cb) => ipcRenderer.on('agent:log', (_e, data) => cb(data)),
  onSpeakJob: (cb) => ipcRenderer.on('agent:speak-job', (_e, data) => cb(data)),
  onDataRefresh: (cb) => ipcRenderer.on('agent:data-refresh', (_e, data) => cb(data)),
  onUpdateStatus: (cb) => ipcRenderer.on('agent:update-status', (_e, data) => cb(data)),
});
