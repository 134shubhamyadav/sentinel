import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F8FC] p-6">
        <div className="w-full max-w-md rounded-xl border border-[#E5EAF0] bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#E5484D]" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-[#102A43]">Something went wrong</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#00BAF2] px-4 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#00a6d9]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reload application
          </button>
        </div>
      </div>
    );
  }
}
