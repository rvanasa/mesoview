import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/components/App';
import { FavoritesProvider } from '../src/contexts/FavoritesContext';

vi.mock('../src/components/ViewDropdown', () => ({ default: () => null }));
vi.mock('../src/utils/isDevMode', () => ({ isDevMode: false }));
vi.mock('../src/components/CachedImage', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    <img src={src} alt={alt} />
  ),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T22:29:55Z'));
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      text: async () => '<a href="conus_09_20260617220000.jpg">image</a>',
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(search: string) {
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <FavoritesProvider>
        <App />
      </FavoritesProvider>
    </MemoryRouter>,
  );
}

describe('satellite Now hour', () => {
  it('keeps the automatic Now hour live across the half-hour transition', async () => {
    setup('?view=satellite-abi09');
    expect(screen.getByText('2026-06-17 22z')).toBeInTheDocument();
    expect(screen.getByAltText('Latest satellite imagery')).toBeInTheDocument();

    await act(async () => vi.advanceTimersByTime(6000));
    expect(screen.getByText('2026-06-17 23z')).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByAltText('Latest satellite imagery')).toBeInTheDocument();

    await act(async () => fireEvent.keyDown(document, { key: 'ArrowLeft' }));
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617220000.jpg'),
    );
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByAltText('Latest satellite imagery')).toBeInTheDocument();
  });

  it('moves a fixed hour from Now to archive after the half-hour transition', async () => {
    setup('?view=satellite-abi09&time=2026-06-17+22z');
    expect(screen.getByAltText('Latest satellite imagery')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(6000));
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617220000.jpg'),
    );
  });
});
