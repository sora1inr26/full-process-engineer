import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableIn(node: HTMLElement | null): HTMLElement[] {
  if (!node) return [];
  return Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => !element.hasAttribute('hidden') && element.getClientRects().length > 0,
  );
}

/**
 * Moves focus into an open dialog, keeps Tab inside it, and returns focus to the
 * element that opened it when the dialog closes. Apple's modality guidance: a modal
 * view gets an obvious way out and never strands keyboard users behind the backdrop.
 *
 * `prefer` picks the first stop: the dialog container (screen readers announce its name
 * and role, and Enter cannot fire a control by accident) or the first control, which is
 * what a command palette wants.
 */
export function useDialogFocus(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  prefer: 'container' | 'first' = 'container',
) {
  const opener = useRef<HTMLElement | null>(null);

  /* The element that had focus before the dialog opened. A field's autoFocus runs during
     commit, before effects, so it cannot be read once the dialog is on screen. */
  useEffect(() => {
    const track = (event: FocusEvent) => {
      const element = event.target;
      if (element instanceof HTMLElement && !element.closest('[role="dialog"]')) {
        opener.current = element;
      }
    };
    document.addEventListener('focusin', track, true);
    return () => document.removeEventListener('focusin', track, true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    const restoreTo =
      opener.current ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    if (!node.contains(document.activeElement)) {
      const first = focusableIn(node)[0];
      const target =
        prefer === 'first' || node.getAttribute('tabindex') === null ? (first ?? node) : node;
      target.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = focusableIn(node);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        node.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement;
      const outside = active === null || !node.contains(active);
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      restoreTo?.focus({ preventScroll: true });
    };
  }, [open, ref, prefer]);
}
