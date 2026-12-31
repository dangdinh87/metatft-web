import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { retryWhenOnline } from '../../utils/apiClient';
import { isChunkLoadError, reloadOnceForChunkError } from '../../lib/chunk-reload';
import { countPageError } from '../../lib/track-beacon';
import { Mascot } from './mascot';

/**
 * Catches render errors in one page so a bad payload does not blank the whole app.
 * Key it by route (tab + detail id) so navigating away resets the error state.
 * A missing page chunk (stale tab after a deploy) reloads once by itself; its retry button reloads too,
 * because React.lazy caches the failed import and a re-render would only throw it again.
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
  private stopWaiting = () => {};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[MetaTFT] page crashed', error, info.componentStack);
    if (isChunkLoadError(error)) reloadOnceForChunkError();
    else countPageError(error, 'page');
  }

  /** Another page by now: coming back online must not reload it */
  componentWillUnmount() {
    this.stopWaiting();
  }

  private reset = () => {
    if (isChunkLoadError(this.state.error)) {
      // Offline, a reload lands on the browser's own error page: it waits for the connection
      this.stopWaiting();
      if (navigator.onLine === false) this.stopWaiting = retryWhenOnline(() => window.location.reload());
      else window.location.reload();
      return;
    }
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="rounded-[10px] bg-[#181B22] px-5 py-8 text-center"
      >
        <Mascot size={64} mood="dizzy" className="mx-auto mb-3" />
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
          className="mt-4 h-8 px-3 rounded-[8px] bg-[#262A34] hover:bg-[#2E333F] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer"
        >
          {tx('Try again', 'Thử lại')}
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
