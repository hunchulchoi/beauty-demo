import '@testing-library/jest-dom/vitest'

// jsdom has no layout observer; browser tests exercise actual node measurement.
class TestResizeObserver { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver = TestResizeObserver
// React Flow reads CSS scale from DOMMatrix; jsdom's untransformed test layout is 1:1.
Object.defineProperty(window, 'DOMMatrixReadOnly', { configurable: true, value: class { m22 = 1 } })
