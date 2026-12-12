import * as React from 'react';
import { LogVisibility } from '../pages/game-view/defs';
import { MobileIcon } from './icon';
import { MobileSheet } from './sheet';

interface Options {
  dialog: React.RefObject<HTMLDialogElement>;
}

export function SpeechOptionsButton({
  dialog,
  visibility,
}: Options & { visibility: LogVisibility }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label="发言与记录选项"
      onClick={() => dialog.current?.showModal()}
    >
      <MobileIcon name="SlidersHorizontal" />
      {visibility.type !== 'all' && (
        <span className="log-range">
          {visibility.type === 'today' ? '今日' : `第${visibility.day}天`}
        </span>
      )}
    </button>
  );
}

export function SpeechOptions({
  dialog,
  controls,
  report,
  children,
}: Options & {
  controls: React.ReactNode;
  report?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <MobileSheet ref={dialog} className="speech-sheet" title="发言与记录">
      <div className="speech-settings">{controls}</div>
      {children}
      {report && (
        <div onSubmitCapture={() => dialog.current?.close()}>{report}</div>
      )}
    </MobileSheet>
  );
}
