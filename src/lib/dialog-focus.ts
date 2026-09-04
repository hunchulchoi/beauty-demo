const focusableSelector = [
  'button:not([disabled])', 'a[href]', 'input:not([disabled])',
  'select:not([disabled])', 'textarea:not([disabled])', 'iframe:not([tabindex="-1"])', '[tabindex]:not([tabindex="-1"])',
].join(',')

export function activateDialogFocus(dialog: HTMLElement, initial: HTMLElement | null, close: () => void, restore?: () => HTMLElement | null) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  initial?.focus()
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { close(); return }
    if (event.key !== 'Tab') return
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
    if (!focusable.length) return
    const first = focusable[0], last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  window.addEventListener('keydown', onKeyDown)
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    window.setTimeout(() => (restore?.() ?? previous)?.focus())
  }
}
