import { useEffect, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import MiniBroadcastPlayer from "./components/MiniBroadcastPlayer";
import PopStudio from "./components/PopStudio";
import type {
  AirroomDesktopBridge,
  MiniBroadcastAction,
  MiniBroadcastState,
} from "./types";

function MiniWindowHost() {
  const [miniState, setMiniState] = useState<MiniBroadcastState | null>(null);

  useEffect(() => {
    const bridge = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;
    if (!bridge) return;
    return bridge.onState((nextState) => {
      setMiniState(nextState);
    });
  }, []);

  const handleAction = (action: MiniBroadcastAction) => {
    const bridge = (
      window as Window & { airroomDesktop?: AirroomDesktopBridge }
    ).airroomDesktop?.miniPlayer;
    bridge?.sendAction(action);
  };

  return (
    <MiniBroadcastPlayer
      state={miniState}
      onAction={handleAction}
      variant="window"
    />
  );
}

export default function App() {
  const isMiniMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mini") === "1";

  return (
    <ErrorBoundary>
      {isMiniMode ? <MiniWindowHost /> : <PopStudio />}
    </ErrorBoundary>
  );
}
