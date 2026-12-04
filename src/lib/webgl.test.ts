import { afterEach, describe, expect, it, vi } from 'vitest';
import { isWebGLAvailable, resetWebGLAvailabilityForTests, WebGLUnavailableError } from './webgl';

afterEach(() => {
  vi.restoreAllMocks();
  resetWebGLAvailabilityForTests();
});

describe('isWebGLAvailable', () => {
  it('is true when the browser gives a WebGL 2 context, which it releases right away', () => {
    const loseContext = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ getExtension: () => ({ loseContext }) } as never);
    expect(isWebGLAvailable()).toBe(true);
    expect(getContext).toHaveBeenCalledWith('webgl2');
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('is false when WebGL 2 is refused (blocked site, enterprise policy, old browser)', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(isWebGLAvailable()).toBe(false);
  });

  it('is false when asking for a context throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('GPU process unavailable');
    });
    expect(isWebGLAvailable()).toBe(false);
  });

  it('checks only once per page', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    isWebGLAvailable();
    isWebGLAvailable();
    expect(getContext).toHaveBeenCalledOnce();
  });
});

describe('WebGLUnavailableError', () => {
  it('carries a message the customer can read', () => {
    expect(new WebGLUnavailableError().message).toBe("La 3D n'est pas disponible sur cet appareil.");
  });
});
