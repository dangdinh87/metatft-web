/**
 * Keeps a failure of the suggested comps (a lazy chunk) inside the answer: the picker, the picks and the tabs stay. With
 * the site's page boundary alone the whole page went away when that chunk could not load. React.lazy keeps the failed
 * import, so only a reload recovers from it; the address bar has the picks and the tab.
 */
import React from 'react';
import { isChunkLoadError, reloadOnceForChunkError } from '../../lib/chunk-reload';
import { countPageError } from '../../lib/track-beacon';
import { retryWhenOnline } from '../../utils/apiClient';
import { LoadFailedState } from '../primitives/TacticalStateView';

interface Props {
  /** The picks answered: other picks get another try after a failure that was about these */
  answerKey: string;
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class EmblemAnswerBoundary extends React.Component<Props, State> {
  state: State = { error: null };
  private stopWaiting = () => {};

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(before: Props) {
    if (this.state.error && before.answerKey !== this.props.answerKey && !isChunkLoadError(this.state.error)) this.setState({ error: null });
  }

  componentDidCatch(error: Error) {
    console.error('[MetaTFT] emblem answer failed', error);
    if (!isChunkLoadError(error)) {
      countPageError(error, 'page');
      return;
    }
    if (navigator.onLine === false) this.stopWaiting = retryWhenOnline(() => window.location.reload());
    else reloadOnceForChunkError();
  }

  componentWillUnmount() {
    this.stopWaiting();
  }

  private retry = () => {
    // Offline, a reload would land on the browser's error page: the 'online' event above does it
    if (!isChunkLoadError(this.state.error)) this.setState({ error: null });
    else if (navigator.onLine !== false) window.location.reload();
  };

  render() {
    return this.state.error ? <LoadFailedState onRetry={this.retry} /> : this.props.children;
  }
}
