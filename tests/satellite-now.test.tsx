import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/components/App';
import { FavoritesProvider } from '../src/contexts/FavoritesContext';

vi.mock('../src/components/ViewDropdown', () => ({ default: () => null }));
vi.mock('../src/utils/isDevMode', () => ({ isDevMode: false }));
vi.mock('../src/components/CachedImage', () => ({
  default: ({
    src,
    alt,
    style,
  }: {
    src: string;
    alt: string;
    style?: React.CSSProperties;
  }) => <img src={src} alt={alt} style={style} />,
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
    vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      text: async () =>
        url.includes('/2026/06/18/')
          ? '<a href="conus_09_20260618000000.jpg">image</a>'
          : '<a href="conus_09_20260617220000.jpg">image</a>' +
            '<a href="conus_09_20260617220100.jpg">image</a>' +
            '<a href="conus_09_20260617222900.jpg">image</a>' +
            '<a href="conus_09_20260617223000.jpg">image</a>',
    })),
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

describe('satellite time selection', () => {
  it('moves the mixed-view slider by minutes and selects the closest archive image', async () => {
    await act(async () =>
      setup('?view=surface&view=satellite-abi09&time=2026-06-17+22z'),
    );
    expect(screen.getByText('2026-06-17 22:00z')).toBeInTheDocument();
    expect(screen.getByText('-29m')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617220000.jpg'),
    );
    await act(async () =>
      fireEvent.keyDown(screen.getByRole('slider'), {
        key: 'ArrowRight',
        keyCode: 39,
      }),
    );
    expect(screen.getByText('2026-06-17 22:01z')).toBeInTheDocument();
    expect(screen.getByText('-28m')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617220100.jpg'),
    );
    await act(async () =>
      fireEvent.keyDown(screen.getByRole('slider'), {
        key: 'ArrowLeft',
        keyCode: 37,
      }),
    );
    expect(screen.getByText('2026-06-17 22:00z')).toBeInTheDocument();
    await act(async () =>
      fireEvent.keyDown(screen.getByRole('slider'), {
        key: 'ArrowLeft',
        keyCode: 37,
      }),
    );
    expect(screen.getByText('2026-06-17 21:59z')).toBeInTheDocument();
  });

  it('preserves minutes from a time query when changing hours', async () => {
    await act(async () =>
      setup('?view=satellite-abi09&time=2026-06-17+22:07z'),
    );
    expect(screen.getByText('2026-06-17 22:07z')).toBeInTheDocument();
    await act(async () => fireEvent.keyDown(document, { key: 'ArrowRight' }));
    expect(screen.getByText('2026-06-17 23:07z')).toBeInTheDocument();
  });

  it('uses archived imagery for current and future times as Now advances', async () => {
    await act(async () => setup('?view=satellite-abi09'));
    expect(screen.getByText('2026-06-17 22:29z')).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617222900.jpg'),
    );
    await act(async () => vi.advanceTimersByTime(6000));
    expect(screen.getByText('2026-06-17 22:30z')).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617223000.jpg'),
    );
    expect(screen.getByAltText('Satellite imagery')).toHaveStyle({
      opacity: '1',
    });
    await act(async () => fireEvent.keyDown(document, { key: 'ArrowRight' }));
    expect(screen.getByText('2026-06-17 23:30z')).toBeInTheDocument();
    expect(screen.getByText('+1h')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260617223000.jpg'),
    );
    expect(screen.getByAltText('Satellite imagery')).toHaveStyle({
      opacity: '0.75',
      transition: 'opacity 200ms ease-out',
    });
  });

  it('keeps the latest archived imagery for times more than a day ahead', async () => {
    await act(async () =>
      setup('?view=satellite-abi09&time=2026-06-19+22z'),
    );

    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining(
        '/2026/06/17/cod/sat/goes19/continental/conus/abi09/conus_09_20260617223000.jpg',
      ),
    );
    expect(screen.getByAltText('Satellite imagery')).toHaveStyle({
      opacity: '0.75',
    });
  });

  it('updates Now across midnight', async () => {
    vi.setSystemTime(new Date('2026-06-17T23:59:55Z'));
    await act(async () => setup('?view=satellite-abi09'));
    expect(screen.getByText('2026-06-17 23:59z')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(screen.getByText('2026-06-18 00:00z')).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByAltText('Satellite imagery')).toHaveAttribute(
      'src',
      expect.stringContaining('conus_09_20260618000000.jpg'),
    );
  });

  it('updates the relative label for a fixed time at the minute boundary', async () => {
    await act(async () =>
      setup('?view=satellite-abi09&time=2026-06-17+22:29z'),
    );
    expect(screen.getByText('Now')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(screen.getByText('2026-06-17 22:29z')).toBeInTheDocument();
    expect(screen.getByText('-1m')).toBeInTheDocument();
  });

  it.each([
    ['23:28', '+59m'],
    ['23:30', '+1h'],
    ['23:59', '+2h'],
    ['21:28', '-1h'],
  ])('shows a single unit for the relative time %s', async (time, label) => {
    await act(async () =>
      setup(`?view=satellite-abi09&time=2026-06-17+${time}z`),
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('switches clock precision when a satellite view is added or removed', async () => {
    function ChangeView() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate('?view=surface&view=satellite-abi09')}>
            Add satellite
          </button>
          <button onClick={() => navigate('?view=surface')}>Remove satellite</button>
        </>
      );
    }

    await act(async () =>
      render(
        <MemoryRouter initialEntries={['/?view=surface']}>
          <FavoritesProvider>
            <App />
            <ChangeView />
          </FavoritesProvider>
        </MemoryRouter>,
      ),
    );
    expect(screen.getByText('2026-06-17 22z')).toBeInTheDocument();
    vi.setSystemTime(new Date('2026-06-17T22:30:05Z'));
    await act(async () => fireEvent.click(screen.getByText('Add satellite')));
    expect(screen.getByText('2026-06-17 22:30z')).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByText('Remove satellite')));
    expect(screen.getByText('2026-06-17 23z')).toBeInTheDocument();
  });

  it('retains the configured hourly slider step without satellite', () => {
    setup('?view=surface&time=2026-06-17+22z&interval=2');
    expect(screen.getByText('2026-06-17 22z')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('slider'), {
      key: 'ArrowRight',
      keyCode: 39,
    });
    expect(screen.getByText('2026-06-18 00z')).toBeInTheDocument();
  });

  it('uses the configured minute slider step with satellite views', async () => {
    setup('?view=satellite-abi09&time=2026-06-17+22z&minterval=5');
    await act(async () =>
      fireEvent.keyDown(screen.getByRole('slider'), {
        key: 'ArrowRight',
        keyCode: 39,
      }),
    );
    expect(screen.getByText('2026-06-17 22:05z')).toBeInTheDocument();

    const buttons = document.querySelectorAll('.button');
    await act(async () => fireEvent.click(buttons[buttons.length - 1]));
    expect(screen.getByText('Slider interval (minutes):')).toBeInTheDocument();
  });
});
