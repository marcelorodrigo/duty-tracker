import { contextBridge, ipcRenderer } from 'electron'
import type { OperationName } from '../contract/operations'
import { createBridge } from './bridge'

// One named method per declared operation, and nothing else: no generic `invoke` reaches the
// renderer, so a channel the contract does not declare has no path across the boundary.
contextBridge.exposeInMainWorld(
  'dutyTracker',
  createBridge((channel: OperationName, payload: unknown) => ipcRenderer.invoke(channel, payload))
)
