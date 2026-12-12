import React from "react";
import { RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected studio error occurred.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("Studio ErrorBoundary caught error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--ps-canvas,#ECE8FC)] text-[var(--ps-ink,#111318)]">
          <div className="max-w-md w-full rounded-[28px] liquid-glass-surface p-6 sm:p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              Something went out of tune
            </h1>
            <p className="text-sm text-[var(--ps-muted,#6B6D7C)] leading-relaxed">
              Your study booth ran into a sync or playback error. Reload to reconnect cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111318] text-white text-sm font-semibold hover:bg-[#242836] transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reload AIRROOM</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

