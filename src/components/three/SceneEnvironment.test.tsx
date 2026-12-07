import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const environment = vi.hoisted(() => ({ fail: false, props: null as Record<string, unknown> | null }));

vi.mock('@react-three/drei', () => ({
  Environment: (props: Record<string, unknown>) => {
    if (environment.fail) throw new Error('Could not load potsdamer_platz_1k.hdr: Failed to fetch');
    environment.props = props;
    return <p>Éclairage</p>;
  },
}));

import { ENVIRONMENT_FILE, SceneEnvironment } from './SceneEnvironment';

afterEach(() => {
  vi.restoreAllMocks();
  environment.fail = false;
  environment.props = null;
});

describe('SceneEnvironment', () => {
  it('loads the lighting file served by the site, never a preset hosted elsewhere', () => {
    render(<SceneEnvironment background={false} environmentIntensity={0.3} />);
    expect(screen.getByText('Éclairage')).toBeInTheDocument();
    expect(environment.props).toEqual({ files: ENVIRONMENT_FILE, background: false, environmentIntensity: 0.3 });
    expect(ENVIRONMENT_FILE.startsWith('/')).toBe(true);
  });

  it('ships the lighting file in public/', () => {
    const file = path.join(process.cwd(), 'public', ENVIRONMENT_FILE);
    expect(fs.readFileSync(file).subarray(0, 10).toString('latin1')).toBe('#?RADIANCE');
  });

  it('keeps the rest of the scene when the lighting file cannot be loaded', () => {
    environment.fail = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <div>
        <p>Meuble</p>
        <SceneEnvironment />
      </div>
    );
    expect(screen.getByText('Meuble')).toBeInTheDocument();
    expect(screen.queryByText('Éclairage')).toBeNull();
    expect(warn).toHaveBeenCalledWith("Éclairage d'ambiance 3D indisponible :", expect.stringContaining('Failed to fetch'));
  });
});
