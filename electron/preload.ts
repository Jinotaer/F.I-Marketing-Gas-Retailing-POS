import { contextBridge, ipcRenderer } from 'electron';

export interface PosDesktopApi {
  isElectron: true;
  redisHealth: () => Promise<{ connected: boolean; host: string; aofEnabled?: boolean; error?: string }>;
  loadState: () => Promise<Record<string, unknown> | null>;
  saveState: (state: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  nextReceiptSeq: () => Promise<number | null>;
  printReceipt: () => Promise<{ ok: boolean; error?: string }>;
}

const posApi: PosDesktopApi = {
  isElectron: true,
  redisHealth: () => ipcRenderer.invoke('pos:redisHealth'),
  loadState: () => ipcRenderer.invoke('pos:loadState'),
  saveState: (state) => ipcRenderer.invoke('pos:saveState', state),
  nextReceiptSeq: () => ipcRenderer.invoke('pos:nextReceiptSeq'),
  printReceipt: () => ipcRenderer.invoke('pos:printReceipt'),
};

contextBridge.exposeInMainWorld('posApi', posApi);
