import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectCapabilities } from './fx/capabilities';

function mockMedia({ reduced = false, fine = true } = {}) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('reduced-motion') ? reduced : query.includes('pointer: fine') ? fine : false,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.__FORCE_WEBGL__;
});

describe('detectCapabilities', () => {
  it('turns everything off when matchMedia is unavailable', () => {
    expect(detectCapabilities()).toEqual({ motion: false, finePointer: false, webgl: false });
  });

  it('respects prefers-reduced-motion', () => {
    mockMedia({ reduced: true });
    expect(detectCapabilities()).toMatchObject({ motion: false, webgl: false });
  });

  it('keeps motion but skips 3D on narrow screens', () => {
    mockMedia();
    vi.stubGlobal('innerWidth', 390);
    expect(detectCapabilities()).toMatchObject({ motion: true, webgl: false });
  });

  it('skips 3D when WebGL is not available', () => {
    mockMedia();
    vi.stubGlobal('innerWidth', 1280);
    window.__FORCE_WEBGL__ = true;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(detectCapabilities().webgl).toBe(false);
  });
});
