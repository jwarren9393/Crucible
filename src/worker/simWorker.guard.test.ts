import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression: importing simWorker on the main thread must NOT bind
 * globalThis.onmessage (window.postMessage exists and would recurse).
 */
describe('simWorker main-thread guard', () => {
  const originalOnMessage = Object.getOwnPropertyDescriptor(
    globalThis,
    'onmessage',
  );

  afterEach(() => {
    if (originalOnMessage) {
      Object.defineProperty(globalThis, 'onmessage', originalOnMessage);
    } else {
      Reflect.deleteProperty(globalThis, 'onmessage');
    }
    vi.resetModules();
  });

  it('does not assign globalThis.onmessage outside a DedicatedWorker', async () => {
    Reflect.deleteProperty(globalThis, 'onmessage');
    expect(
      typeof (globalThis as { importScripts?: unknown }).importScripts,
    ).not.toBe('function');

    await import('./simWorker');

    expect(globalThis.onmessage).toBeFalsy();
  });
});
