import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/components/App';
import { FavoritesProvider } from '../src/contexts/FavoritesContext';
import { SatelliteSelection } from '../src/utils/satellite';

vi.mock('../src/components/ViewDropdown', () => ({ default: () => null }));
vi.mock('../src/utils/isDevMode', () => ({ isDevMode: false }));
vi.mock('../src/components/SatelliteImage', () => ({
  default: ({
    selection,
    onClick,
  }: {
    selection: SatelliteSelection;
    onClick: () => void;
  }) => (
    <button data-testid="satellite-image" onClick={onClick}>
      {`${selection.satellite}/${selection.sectorType}/${selection.sector}/${selection.plotType}`}
    </button>
  ),
}));

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function setup(search: string) {
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <FavoritesProvider>
        <App />
        <Search />
      </FavoritesProvider>
    </MemoryRouter>,
  );
}

function params() {
  return new URLSearchParams(screen.getByTestId('search').textContent || '');
}

beforeEach(() => {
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
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('shared satellite sector', () => {
  it('shares selected sectors and toggles CONUS independently of mesoanalysis', () => {
    setup('?view=satellite&view=satellite-goes19-continental-conus-abi13&sector=14&time=2026-06-25+00z');
    fireEvent.click(screen.getAllByRole('button', { name: 'CONUS' })[0]);
    fireEvent.click(screen.getByText('Regional'));
    fireEvent.click(screen.getByText('Northwest'));

    expect(screen.getAllByTestId('satellite-image').map((image) => image.textContent)).toEqual([
      'goes19/regional/northwest/abi09',
      'goes19/regional/northwest/abi13',
    ]);
    expect(params().get('satsector')).toBe('regional-northwest');
    expect(params().get('satSector')).toBeNull();
    expect(params().getAll('view')).toEqual(['satellite-abi09', 'satellite-abi13']);
    expect(params().get('sector')).toBe('14');

    fireEvent.click(screen.getAllByTestId('satellite-image')[1]);
    expect(screen.getAllByTestId('satellite-image')[0]).toHaveTextContent(
      'goes19/continental/conus/abi09',
    );
    expect(params().get('sector')).toBe('14');
    fireEvent.click(screen.getAllByTestId('satellite-image')[0]);
    expect(screen.getAllByTestId('satellite-image')[1]).toHaveTextContent(
      'goes19/regional/northwest/abi13',
    );

    fireEvent.click(screen.getByRole('button', { name: '9: Mid-level WV' }));
    fireEvent.click(screen.getByText('1: Visible Blue'));
    expect(screen.getAllByTestId('satellite-image')[0]).toHaveTextContent(
      'goes19/regional/northwest/abi01',
    );
    expect(screen.getAllByTestId('satellite-image')[1]).toHaveTextContent(
      'goes19/regional/northwest/abi13',
    );
    expect(params().get('satsector')).toBe('regional-northwest');
    expect(params().getAll('view')).toEqual(['satellite-abi01', 'satellite-abi13']);
  });

  it('initializes from a legacy view and keeps that sector when the view is removed', () => {
    setup('?view=satellite-goes18-subregional-Baja-abi09&view=satellite-goes19-continental-conus-abi13&time=2024-01-01+00z');
    expect(params().get('satsector')).toBe('subregional-Baja');
    expect(params().getAll('view')).toEqual(['satellite-abi09', 'satellite-abi13']);
    expect(screen.getAllByTestId('satellite-image')[1]).toHaveTextContent(
      'goes16/subregional/Baja/abi13',
    );
    const firstView = screen.getAllByTestId('satellite-image')[0].parentElement;
    if (!firstView) throw new Error('View not found');
    fireEvent.click(within(firstView).getByRole('button', { name: /View options/ }));
    fireEvent.click(screen.getByText('Remove'));
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/subregional/Baja/abi13',
    );
    fireEvent.click(screen.getByTestId('satellite-image'));
    fireEvent.click(screen.getByTestId('satellite-image'));
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/subregional/Baja/abi13',
    );
  });

  it('uses the default regional sector when toggling CONUS without a previous selection', () => {
    setup('?view=satellite&time=2026-06-25+00z');
    fireEvent.click(screen.getByTestId('satellite-image'));
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes19/regional/central/abi09',
    );
  });

  it('uses the shared URL sector over legacy per-view sectors', () => {
    setup('?view=satellite-goes19-regional-central-abi09&view=satellite-goes19-subregional-Baja-abi13&satsector=subregional-Texas&time=2026-06-25+00z');
    expect(screen.getAllByTestId('satellite-image').map((image) => image.textContent)).toEqual([
      'goes19/subregional/Texas/abi09',
      'goes19/subregional/Texas/abi13',
    ]);
    expect(params().get('satsector')).toBe('subregional-Texas');
  });

  it('accepts a satellite-free shared sector without rewriting it', () => {
    setup('?view=satellite-abi09&satsector=regional-northwest&time=2024-01-01+00z');
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/regional/northwest/abi09',
    );
    expect(params().get('satsector')).toBe('regional-northwest');
  });

  it('resolves the satellite again when the displayed time crosses a handoff', () => {
    setup('?view=satellite-abi09&satsector=continental-conus&time=2025-04-07+15z');
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes19/continental/conus/abi09',
    );
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/continental/conus/abi09',
    );
    expect(params().get('satsector')).toBe('continental-conus');
  });

  it('remembers the last satellite sector after reopening a CONUS view', () => {
    setup('?view=satellite&satsector=subregional-Texas&time=2026-06-25+00z');
    fireEvent.click(screen.getByTestId('satellite-image'));
    cleanup();
    setup('?view=satellite&time=2026-06-25+00z');
    fireEvent.click(screen.getByTestId('satellite-image'));
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes19/subregional/Texas/abi09',
    );
  });

  it('migrates the previous shared sector query and legacy param links', () => {
    setup('?param=satellite-goes19-regional-central-abi13&satSector=subregional-Baja&time=2024-01-01+00z');
    expect(params().getAll('view')).toEqual(['satellite-abi13']);
    expect(params().get('satSector')).toBeNull();
    expect(params().get('satsector')).toBe('subregional-Baja');
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/subregional/Baja/abi13',
    );
  });

  it('migrates legacy satellite favorites to product-only views', () => {
    localStorage.setItem(
      'mesoview.favorites',
      JSON.stringify(['satellite-goes18-subregional-Baja-abi13']),
    );
    setup('?view=satellite-abi13&satsector=subregional-Texas&time=2026-06-25+00z');
    fireEvent.click(screen.getByRole('button', { name: /View options/ }));
    expect(screen.getByText('Unfavorite')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('mesoview.favorites') || '[]')).toEqual([
      'satellite-abi13',
    ]);
  });

  it('restores a previously stored sector without a satellite identifier', () => {
    localStorage.setItem(
      'mesoview.toggleSatelliteSector',
      JSON.stringify('regional-northwest'),
    );
    setup('?view=satellite-abi09&time=2024-01-01+00z');
    fireEvent.click(screen.getByTestId('satellite-image'));
    expect(params().get('satsector')).toBe('regional-northwest');
    expect(screen.getByTestId('satellite-image')).toHaveTextContent(
      'goes16/regional/northwest/abi09',
    );
  });

});
