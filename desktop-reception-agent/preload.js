const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('receptionAgent', {
  getConfig: () => ipcRenderer.invoke('agent:get-config'),
  saveConfig: (cfg) => ipcRenderer.invoke('agent:save-config', cfg),
  autoDetectPrinters: () => ipcRenderer.invoke('agent:auto-detect-printers'),
  testVoice: () => ipcRenderer.invoke('agent:test-voice'),
  testPrint: () => ipcRenderer.invoke('agent:test-print'),
  checkPrinter: () => ipcRenderer.invoke('agent:check-printer'),
  onServerStatus: (cb) => ipcRenderer.on('agent:server-status', (_e, data) => cb(data)),
  onPrinterStatus: (cb) => ipcRenderer.on('agent:printer-status', (_e, data) => cb(data)),
  onLog: (cb) => ipcRenderer.on('agent:log', (_e, data) => cb(data)),
  onSpeakFallback: (cb) => ipcRenderer.on('agent:speak-fallback', (_e, text) => cb(text)),
});
