import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetWebGLAvailabilityForTests, WebGLUnavailableError } from '@/lib/webgl';
import { CONTEXT_RESTORE_WAIT_MS, MAX_SCENE_REMOUNTS, WebGLGuard } from './WebGLGuard';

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

describe('WebGLGuard, contexte graphique perdu', () => {
  // Scène factice : un canvas, et le nombre de fois où elle a été montée
  function setup() {
    withWebGL(true);
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const mounts = vi.fn();
    const Scene = () => {
      mounts();
      return <canvas data-testid="scene" />;
    };
    const onUnavailable = vi.fn();
    render(
      <WebGLGuard fallback={<p>Pas de 3D</p>} onUnavailable={onUnavailable}>
        <Scene />
      </WebGLGuard>
    );
    // Comme le navigateur : l'événement ne remonte pas (bubbles: false)
    const fire = (type: 'webglcontextlost' | 'webglcontextrestored') =>
      act(() => {
        screen.getByTestId('scene').dispatchEvent(new Event(type));
      });
    const wait = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    return { mounts, onUnavailable, fire, wait };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves the scene alone when the browser gives the context back', () => {
    const { mounts, onUnavailable, fire, wait } = setup();
    expect(mounts).toHaveBeenCalledTimes(1);
    fire('webglcontextlost');
    wait(CONTEXT_RESTORE_WAIT_MS / 2);
    fire('webglcontextrestored');
    wait(CONTEXT_RESTORE_WAIT_MS * 2);
    expect(mounts).toHaveBeenCalledTimes(1);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('mounts the scene again on a new canvas when the context never comes back', () => {
    const { mounts, onUnavailable, fire, wait } = setup();
    const firstCanvas = screen.getByTestId('scene');
    fire('webglcontextlost');
    wait(CONTEXT_RESTORE_WAIT_MS);
    expect(mounts).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('scene')).not.toBe(firstCanvas);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('waits while the tab is in the background', () => {
    const { mounts, fire, wait } = setup();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fire('webglcontextlost');
    wait(CONTEXT_RESTORE_WAIT_MS * 3);
    expect(mounts).toHaveBeenCalledTimes(1);
    hidden.mockReturnValue(false);
    wait(CONTEXT_RESTORE_WAIT_MS);
    expect(mounts).toHaveBeenCalledTimes(2);
  });

  it('gives up and shows the fallback when the context keeps getting lost', () => {
    const { onUnavailable, fire, wait } = setup();
    for (let i = 0; i <= MAX_SCENE_REMOUNTS; i++) {
      fire('webglcontextlost');
      wait(CONTEXT_RESTORE_WAIT_MS);
    }
    expect(screen.getByText('Pas de 3D')).toBeInTheDocument();
    expect(screen.queryByTestId('scene')).toBeNull();
    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onUnavailable.mock.calls[0][0]).toBeInstanceOf(WebGLUnavailableError);
  });
});
