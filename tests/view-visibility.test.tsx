import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import View from '../src/components/View';
import { FavoritesProvider } from '../src/contexts/FavoritesContext';

vi.mock('../src/components/MesoanalysisImage', () => ({
  default: ({ params }: { params: string[] }) => (
    <div>Content: {params.join(' ')}</div>
  ),
}));
vi.mock('../src/components/ViewDropdown', () => ({
  default: ({ view }: { view: { param: string } }) => <div>{view.param}</div>,
}));
vi.mock('../src/utils/isDevMode', () => ({ isDevMode: false }));
vi.mock('../src/contexts/FavoritesContext', () => ({
  FavoritesProvider: ({ children }: { children: ReactNode }) => children,
  useFavorites: () => ({
    toggleFavorite: () => {},
    isFavorite: () => false,
  }),
}));
function Views({ initialViews }: { initialViews: string[] }) {
  const [views, setViews] = useState(initialViews);
  const [collapsedViews, setCollapsedViews] = useState<boolean[]>([]);
  return (
    <FavoritesProvider>
      {views.map((view, index) => (
        <section key={index} data-testid={`view-${index}`}>
          <View
            view={view}
            index={index}
            views={views}
            setViews={setViews}
            collapsed={!!collapsedViews[index]}
            setCollapsedViews={setCollapsedViews}
            darkMode={false}
            date={new Date('2025-01-01T00:00:00Z')}
            sectorNumber={19}
            sector="s19"
            layers={[]}
            radar={false}
            detailedSoundings={false}
            onClickImage={() => {}}
            satelliteSector={{ satellite: 'goes19', sectorType: 'continental', sector: 'conus' }}
            onChangeSatelliteSector={() => {}}
            onClickSatelliteImage={() => {}}
          />
        </section>
      ))}
    </FavoritesProvider>
  );
}

function selectOption(index: number, option: string) {
  fireEvent.click(
    within(screen.getByTestId(`view-${index}`)).getByRole('button', {
      name: /View options/,
    }),
  );
  fireEvent.click(screen.getByText(option));
}

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterAll(() => vi.unstubAllGlobals());

afterEach(() => {
  cleanup();
});

describe('view visibility', () => {
  it('hides and shows only the selected view while keeping its controls available', () => {
    render(<Views initialViews={['spc-3cvr', 'spc-mlcp']} />);
    selectOption(0, 'Hide View');
    expect(screen.queryByText('Content: 3cvr')).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('view-0')).getByRole('button', { name: 'Show view' }),
    ).toBeVisible();
    expect(
      within(screen.getByTestId('view-1')).queryByRole('button', { name: 'Show view' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Content: mlcp')).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('view-0')).getByRole('button', { name: 'Show view' }));
    expect(screen.getByText('Content: 3cvr')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show view' })).not.toBeInTheDocument();
  });

  it('keeps hidden state with a view when moving or removing other views', () => {
    render(<Views initialViews={['spc-3cvr', 'spc-mlcp', 'spc-sbcp']} />);
    selectOption(1, 'Hide View');
    selectOption(1, 'Move Up');
    expect(
      within(screen.getByTestId('view-0')).queryByText('Content: mlcp'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Content: 3cvr')).toBeInTheDocument();
    selectOption(1, 'Remove');
    selectOption(0, 'Show View');
    expect(screen.getByText('Content: mlcp')).toBeInTheDocument();
    expect(screen.getByText('Content: sbcp')).toBeInTheDocument();
  });

  it('preserves the hidden state when unstacking a view', () => {
    render(<Views initialViews={['spc-3cvr mlcp']} />);
    selectOption(0, 'Hide View');
    selectOption(0, 'Unstack');
    expect(screen.queryByText('Content: 3cvr')).not.toBeInTheDocument();
    expect(screen.queryByText('Content: mlcp')).not.toBeInTheDocument();
    selectOption(1, 'Show View');
    expect(screen.getByText('Content: mlcp')).toBeInTheDocument();
  });

  it('keeps remaining hidden views collapsed when stacking or removing earlier views', () => {
    render(<Views initialViews={['spc-3cvr', 'spc-mlcp', 'spc-sbcp']} />);
    selectOption(2, 'Hide View');
    selectOption(1, 'Stack with Above');
    expect(screen.getByText('Content: 3cvr mlcp')).toBeInTheDocument();
    expect(screen.queryByText('Content: sbcp')).not.toBeInTheDocument();
    selectOption(0, 'Remove');
    selectOption(0, 'Show View');
    expect(screen.getByText('Content: sbcp')).toBeInTheDocument();
  });
});
