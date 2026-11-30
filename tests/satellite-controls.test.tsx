import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SatelliteControls from '../src/components/SatelliteControls';
import { defaultSatelliteSelection } from '../src/utils/satellite';

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

describe('satellite sector controls', () => {
  it('searches and selects sectors across sector types', () => {
    const onChange = vi.fn();
    render(
      <SatelliteControls
        date={new Date('2026-06-25T00:00:00Z')}
        selection={defaultSatelliteSelection}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /CONUS/ }));
    fireEvent.change(screen.getByLabelText('Search satellite sectors'), {
      target: { value: 'st lawrence' },
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    fireEvent.click(screen.getByText('St. Lawrence'));

    expect(onChange).toHaveBeenCalledWith({
      ...defaultSatelliteSelection,
      sectorType: 'subregional',
      sector: 'St_Lawrence',
      satellite: 'goes19',
    });
  });

  it('groups Canadian subregional sectors in a Canada submenu', () => {
    const onChange = vi.fn();
    render(
      <SatelliteControls
        date={new Date('2026-06-25T00:00:00Z')}
        selection={defaultSatelliteSelection}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /CONUS/ }));
    fireEvent.click(screen.getByText('Subregional'));
    fireEvent.click(screen.getByText('Canada'));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    fireEvent.click(screen.getByText('Central Quebec'));

    expect(onChange).toHaveBeenCalledWith({
      ...defaultSatelliteSelection,
      sectorType: 'subregional',
      sector: 'ca_c_quebec',
      satellite: 'goes19',
    });
  });
});
