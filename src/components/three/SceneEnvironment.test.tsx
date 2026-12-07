import fs from 'node:fs';
import path from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const environment = vi.hoisted(() => ({ unreadable: false, props: null as Record<string, unknown> | null }));

vi.mock('@react-three/drei', () => ({
  Environment: (props: Record<string, unknown>) => {
    if (environment.unreadable && props.files) throw new Error('Could not load potsdamer_platz_1k.hdr: bad header');
    environment.props = props;
    return <p>{props.files ? 'Éclairage' : 'Éclairage sans fichier'}</p>;
  },
}));

vi.mock('./RoomEnvironmentFallback', () => ({
  default: (props: Record<string, unknown>) => {
    environment.props = props;
    return <p>Éclairage sans fichier</p>;
  },
}));

import {
  ENVIRONMENT_FILE,
  ENVIRONMENT_TIMEOUT_MS,
  SceneEnvironment,
  resetEnvironmentCheckForTests,
} from './SceneEnvironment';

function scene() {
  return render(
    <div>
      <p>Meuble</p>
      <SceneEnvironment background={false} environmentIntensity={0.3} />
    </div>
  );
}

beforeEach(() => {
  resetEnvironmentCheckForTests();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  environment.unreadable = false;
  environment.props = null;
});

describe('SceneEnvironment', () => {
  it('loads the lighting file served by the site, never a preset hosted elsewhere', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([35, 63])));
    vi.stubGlobal('fetch', fetchMock);
    scene();
    expect(await screen.findByText('Éclairage')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(ENVIRONMENT_FILE, expect.anything());
    expect(environment.props).toEqual({ files: ENVIRONMENT_FILE, background: false, environmentIntensity: 0.3 });
    expect(ENVIRONMENT_FILE.startsWith('/')).toBe(true);
  });

  it('ships the lighting file in public/', () => {
    const file = path.join(process.cwd(), 'public', ENVIRONMENT_FILE);
    expect(fs.readFileSync(file).subarray(0, 10).toString('latin1')).toBe('#?RADIANCE');
  });

  it('shows the furniture right away, before the lighting file has arrived', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    scene();
    expect(screen.getByText('Meuble')).toBeInTheDocument();
    expect(screen.queryByText(/Éclairage/)).toBeNull();
  });

  it('draws reflections without any file when the network refuses the lighting file, with no uncaught error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error');
    scene();
    expect(await screen.findByText('Éclairage sans fichier')).toBeInTheDocument();
    expect(screen.getByText('Meuble')).toBeInTheDocument();
    expect(environment.props).toEqual({ environmentIntensity: 0.3 });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Éclairage d\'ambiance 3D indisponible'));
    expect(error).not.toHaveBeenCalled();
  });

  it('treats an error page (filter, 404) as a refusal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"success":false}', { status: 404 })));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    scene();
    expect(await screen.findByText('Éclairage sans fichier')).toBeInTheDocument();
  });

  it('gives up on a connection that never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    scene();
    expect(screen.queryByText(/Éclairage/)).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ENVIRONMENT_TIMEOUT_MS);
    });
    expect(screen.getByText('Éclairage sans fichier')).toBeInTheDocument();
  });

  it('checks the file once for every scene of the visit', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1])));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <>
        <SceneEnvironment />
        <SceneEnvironment />
      </>
    );
    expect(await screen.findAllByText('Éclairage')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back when the file arrives but cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Uint8Array([1]))));
    environment.unreadable = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    scene();
    expect(await screen.findByText('Éclairage sans fichier')).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith("Éclairage d'ambiance 3D illisible :", expect.stringContaining('bad header'));
  });
});
