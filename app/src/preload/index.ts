import { contextBridge } from 'electron'

// The IPC spine (#487) exposes the named operations here. Until then the bridge is empty and
// frozen: the renderer has no generic `invoke` escape hatch to reach the main process with.
contextBridge.exposeInMainWorld('dutyTracker', Object.freeze({}))
