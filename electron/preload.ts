import { contextBridge, ipcRenderer } from "electron";

export interface DesktopWatchEvent {
  videoId: string;
  state: "playing" | "paused" | "ended" | "error";
  currentTime: number;
  duration: number;
}

contextBridge.exposeInMainWorld("airroomDesktop", {
  isDesktop: true,
  platform: process.platform,
  openConfigFolder: (): Promise<string> =>
    ipcRenderer.invoke("airroom:open-config-folder"),
  setFullScreen: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke("airroom:set-fullscreen", { enabled: Boolean(enabled) }),
  watchPlayer: {
    loadAndPlay: (videoId: string, volume: number): Promise<boolean> =>
      ipcRenderer.invoke("airroom:watch-load", { videoId, volume }),
    play: (): Promise<void> => ipcRenderer.invoke("airroom:watch-play"),
    pause: (): Promise<void> => ipcRenderer.invoke("airroom:watch-pause"),
    stop: (): Promise<void> => ipcRenderer.invoke("airroom:watch-stop"),
    seekTo: (seconds: number): Promise<void> =>
      ipcRenderer.invoke("airroom:watch-seek", { seconds }),
    setVolume: (volume: number): Promise<void> =>
      ipcRenderer.invoke("airroom:watch-volume", { volume }),
    onEvent: (listener: (event: DesktopWatchEvent) => void): (() => void) => {
      const handler = (
        _ipcEvent: Electron.IpcRendererEvent,
        payload: DesktopWatchEvent,
      ) => {
        if (payload && typeof payload === "object") {
          listener(payload);
        }
      };
      ipcRenderer.on("airroom:watch-event", handler);
      return () => {
        ipcRenderer.removeListener("airroom:watch-event", handler);
      };
    },
  },
  miniPlayer: {
    open: (): Promise<boolean> => ipcRenderer.invoke("airroom:mini-open"),
    close: (focusMain?: boolean): Promise<void> =>
      ipcRenderer.invoke("airroom:mini-close", { focusMain: Boolean(focusMain) }),
    sendState: (state: unknown): void => {
      ipcRenderer.send("airroom:mini-state", state);
    },
    onState: (listener: (state: unknown) => void): (() => void) => {
      const handler = (_ipcEvent: Electron.IpcRendererEvent, state: unknown) => {
        if (state && typeof state === "object") {
          listener(state);
        }
      };
      ipcRenderer.on("airroom:mini-state", handler);
      return () => {
        ipcRenderer.removeListener("airroom:mini-state", handler);
      };
    },
    sendAction: (action: string): void => {
      ipcRenderer.send("airroom:mini-action", action);
    },
    onAction: (listener: (action: string) => void): (() => void) => {
      const handler = (_ipcEvent: Electron.IpcRendererEvent, action: unknown) => {
        if (typeof action === "string") {
          listener(action);
        }
      };
      ipcRenderer.on("airroom:mini-action", handler);
      return () => {
        ipcRenderer.removeListener("airroom:mini-action", handler);
      };
    },
    onClosed: (listener: () => void): (() => void) => {
      const handler = () => {
        listener();
      };
      ipcRenderer.on("airroom:mini-closed", handler);
      return () => {
        ipcRenderer.removeListener("airroom:mini-closed", handler);
      };
    },
  },
});
