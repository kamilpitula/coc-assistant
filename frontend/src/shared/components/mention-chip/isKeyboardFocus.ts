/**
 * True when the element holds keyboard focus: it matches :focus-visible (specs/mentions/ux.md section 7.2). A mouse
 * click or a tap that moves focus does not match, so the summary card does not open at once for them.
 */
export function isKeyboardFocus(element: HTMLElement): boolean {
  return element.matches(':focus-visible')
}
