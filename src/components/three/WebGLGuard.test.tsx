import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetWebGLAvailabilityForTests, WebGLUnavailableError } from '@/lib/webgl';
import { WebGLGuard } from './WebGLGuard';

const withWebGL = (available: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(available ? ({ getExtension: () => null } as never) : null);

function CrashingScene(): never {
  throw new Error('Error creating WebGL context.');
}

afterEach(() => {
  vi.restoreAllMocks();
  resetWebGLAvailabilityForTests();
});

describe('WebGLGuard', () => {
  it('shows the scene when WebGL is available', async () => {
    withWebGL(true);
    const onUnavailable = vi.fn();
    render(
      <WebGLGuard fallback={<p>Pas de 3D</p>} onUnavailable={onUnavailable}>
        <p>Scène 3D</p>
      </WebGLGuard>
    );
    expect(await screen.findByText('Scène 3D')).toBeInTheDocument();
    expect(screen.queryByText('Pas de 3D')).toBeNull();
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('shows the fallback without mounting the scene when WebGL is unavailable', async () => {
    withWebGL(false);
    const onUnavailable = vi.fn();
    const scene = vi.fn(() => <p>Scène 3D</p>);
    const Scene = () => scene();
    render(
      <WebGLGuard fallback={<p>Pas de 3D</p>} onUnavailable={onUnavailable}>
        <Scene />
      </WebGLGuard>
    );
    expect(await screen.findByText('Pas de 3D')).toBeInTheDocument();
    expect(scene).not.toHaveBeenCalled();
    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onUnavailable.mock.calls[0][0]).toBeInstanceOf(WebGLUnavailableError);
  });

  it('keeps the page alive when the scene itself crashes', async () => {
    withWebGL(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onUnavailable = vi.fn();
    render(
      <main>
        <h1>Configurateur</h1>
        <WebGLGuard fallback={<p>Pas de 3D</p>} onUnavailable={onUnavailable}>
          <CrashingScene />
        </WebGLGuard>
      </main>
    );
    expect(await screen.findByText('Pas de 3D')).toBeInTheDocument();
    expect(screen.getByText('Configurateur')).toBeInTheDocument();
    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onUnavailable.mock.calls[0][0].message).toBe('Error creating WebGL context.');
  });
});
