const focusableSelector = [
  'button:not([disabled])', 'a[href]', 'input:not([disabled])',
  'select:not([disabled])', 'textarea:not([disabled])', 'iframe:not([tabindex="-1"])', '[tabindex]:not([tabindex="-1"])',
].join(',')

function dialogFocusableElements(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
}

export function focusDialogEdge(dialog: HTMLElement, edge: 'first' | 'last') {
  const focusable = dialogFocusableElements(dialog)
  focusable[edge === 'first' ? 0 : focusable.length - 1]?.focus()
}

function containDialogBackground(dialog: HTMLElement) {
  const backdrop = dialog.parentElement
  const container = backdrop?.parentElement
  if (!backdrop || !container) return () => undefined

  const background = Array.from(container.children).filter((element): element is HTMLElement => element !== backdrop && element instanceof HTMLElement)
  const previous = background.map(element => ({
    element,
    inert: element.inert,
    ariaHidden: element.getAttribute('aria-hidden'),
  }))
  background.forEach(element => {
    element.inert = true
    element.setAttribute('aria-hidden', 'true')
  })

  return () => previous.forEach(({ element, inert, ariaHidden }) => {
    element.inert = inert
    if (ariaHidden === null) element.removeAttribute('aria-hidden')
    else element.setAttribute('aria-hidden', ariaHidden)
  })
}

export function activateDialogFocus(dialog: HTMLElement, initial: HTMLElement | null, close: () => void, restore?: () => HTMLElement | null) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const restoreBackground = containDialogBackground(dialog)
  initial?.focus()
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { close(); return }
    if (event.key !== 'Tab') return
    const focusable = dialogFocusableElements(dialog)
    if (!focusable.length) return
    const first = focusable[0], last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  window.addEventListener('keydown', onKeyDown)
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    restoreBackground()
    window.setTimeout(() => (restore?.() ?? previous)?.focus())
  }
}
