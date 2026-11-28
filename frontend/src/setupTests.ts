import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// main.tsx renders in StrictMode; match it so effects that break on remount fail here, not only in E2E.
configure({ reactStrictMode: true })

// jsdom has no ResizeObserver; Radix primitives (for example Checkbox inside a form) measure with it.
class NoopResizeObserver implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver ??= NoopResizeObserver

// jsdom lacks the pointer-capture and scrolling APIs Radix Select calls when it opens.
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.setPointerCapture ??= () => {}
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

// jsdom Ranges have no layout; Lexical measures the selection after its StrictMode remount.
Range.prototype.getBoundingClientRect ??= () => new DOMRect()
Range.prototype.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as DOMRectList
