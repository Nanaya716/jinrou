import * as React from 'react';
import { MobileIcon } from './icon';

// TypeScript 4.4's DOM library declares the element without its methods.
declare global {
  interface HTMLDialogElement {
    showModal(): void;
    close(): void;
  }
}

interface SheetProps {
  title: string;
  className?: string;
  onClose?(): void;
  children: React.ReactNode;
}

// Keep contents mounted so closing a panel doesn't discard a draft or selection.
export const MobileSheet = React.forwardRef<HTMLDialogElement, SheetProps>(
  ({ title, className = '', onClose, children }, ref) => (
    <dialog
      ref={ref}
      className={`game-sheet ${className}`}
      aria-label={title}
      onClose={onClose}
      onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button
            className="mobile-action"
            type="button"
            aria-label="关闭"
            onClick={event => event.currentTarget.closest('dialog')?.close()}
          >
            <MobileIcon name="X" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  ),
);
