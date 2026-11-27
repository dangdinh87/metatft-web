import React from 'react';
import { tx } from '../../lib/i18n/tx';

/**
 * Catches render errors in one page so a bad payload does not blank the whole app.
 * Key it by route (tab + detail id) so navigating away resets the error state.
 */
interface ErrorBoundaryProps {
  lang: 'vi' | 'en';
  onReset?: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[MetaTFT] page crashed', error, info.componentStack);
  }

  private reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="rounded-[10px] border border-white/[0.08] bg-[#181B22] px-5 py-8 text-center"
      >
        <h2 className="text-[15px] font-semibold text-[#F3F4F6]">
          {tx('This page failed to load', 'Trang này không tải được')}
        </h2>
        <p className="mt-1 text-[12px] text-[#9CA3AF]">
          {tx(
            'The rest of the app still works. Try again or pick another tab.',
            'Các trang khác vẫn dùng bình thường. Thử tải lại hoặc chọn tab khác.'
          )}
        </p>
        <button
          type="button"
          onClick={this.reset}
          className="mt-4 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer"
        >
          {tx('Try again', 'Thử lại')}
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
