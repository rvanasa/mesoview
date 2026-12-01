import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import App from '../src/components/App';
import { getMesoSectorForLocation } from '../src/utils/carto';

vi.mock('../src/components/View', () => ({ default: () => null }));
vi.mock('../src/components/ViewDropdown', () => ({ default: () => null }));
vi.mock('usehooks-ts', async () => {
  const { useState } = await import('react');
  return { useLocalStorage: (_key: string, value: unknown) => useState(value) };
});
vi.mock('timeplace', async (importOriginal) => {
  const actual = await importOriginal<typeof import('timeplace')>();
  return {
    ...actual,
    createNominatimGeocoder: () => async (query: string) => {
      if (query === 'Slow Place') {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return query === 'Arnett, OK'
        ? new actual.Place(36.135, -99.775, query)
        : null;
    },
  };
});

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function setup(search = '?view=surface&time=2024-01-01+00z&sector=19') {
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <App />
      <Search />
    </MemoryRouter>,
  );
}

function params() {
  return new URLSearchParams(screen.getByTestId('search').textContent || '');
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('date and location input', () => {
  it('does not focus the text field on small screens, but still allows manual focus', () => {
    vi.stubGlobal('innerWidth', 639);
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    const input = screen.getByLabelText('Custom time');
    expect(input).not.toHaveFocus();
    input.focus();
    expect(input).toHaveFocus();
  });

  it('focuses the text field at the desktop breakpoint', () => {
    vi.stubGlobal('innerWidth', 640);
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    expect(screen.getByLabelText('Custom time')).toHaveFocus();
  });

  it('places the text input before the calendar', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    const input = screen.getByLabelText('Custom time');
    const calendar = input.closest('form')?.parentElement?.querySelector('.react-calendar');
    if (!calendar) throw new Error('Calendar not found');
    expect(input.compareDocumentPosition(calendar)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the displayed hour as the placeholder and enables apply only for nonblank input', () => {
    setup();
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.click(screen.getByLabelText('Select date and time'));
    const input = screen.getByPlaceholderText('2024-01-01 01z');
    const apply = screen.getByRole('button', { name: 'Apply custom time' });
    expect(apply).toBeDisabled();
    expect(getComputedStyle(apply).cursor).toBe('default');
    fireEvent.change(input, { target: { value: '   ' } });
    expect(apply).toBeDisabled();
    fireEvent.change(input, { target: { value: '2025-05-18' } });
    expect(apply).toBeEnabled();
  });

  it('opens the calendar from the displayed date and applies a local time and named place together', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /2024-01-01 00z/i }));
    expect(screen.getByLabelText('Custom time')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Apply custom time' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Custom time'), {
      target: { value: '2025-05-18 5:30pm Arnett, OK' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    await waitFor(() => expect(params().get('time')).toBe('2025-05-18 23z'));
    expect(params().get('location')).toBe('36.135,-99.775');
    expect(params().get('sector')).toBe('14');
    expect(params().get('view')).toBe('surface');
    expect(screen.queryByLabelText('Custom time')).not.toBeInTheDocument();
  });

  it('shows a spinner while applying a custom time with a location', async () => {
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    fireEvent.change(screen.getByLabelText('Custom time'), {
      target: { value: '2025-05-18 Slow Place' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));

    const apply = screen.getByRole('button', { name: 'Looking up location' });
    expect(apply).toHaveAttribute('aria-busy', 'true');
    expect(await screen.findByRole('alert')).toHaveTextContent('Location not found');
  });

  it('opens the date and time panel when clicking the area around its controls', () => {
    setup();
    const dateTimeArea =
      screen.getByLabelText('Select date and time').parentElement;
    if (!dateTimeArea) throw new Error('Date/time control area not found');
    fireEvent.click(dateTimeArea);
    expect(screen.getByLabelText('Custom time')).toHaveFocus();
  });

  it('keeps the existing location and sector when applying only a time', async () => {
    setup('?view=surface&time=2024-01-01+00z&location=40,-105&sector=22');
    fireEvent.click(screen.getByLabelText('Select date and time'));
    fireEvent.change(screen.getByLabelText('Custom time'), {
      target: { value: '2025-05-18 17:45z' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    await waitFor(() => expect(params().get('time')).toBe('2025-05-18 18z'));
    expect(params().get('location')).toBe('40,-105');
    expect(params().get('sector')).toBe('22');
  });

  it('keeps the existing date when applying only coordinates', async () => {
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    fireEvent.change(screen.getByLabelText('Custom time'), {
      target: { value: '40,-105' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    await waitFor(() => expect(params().get('location')).toBe('40,-105'));
    expect(params().get('time')).toBe('2024-01-01 00z');
    expect(params().get('sector')).not.toBe('19');
  });

  it('reports unresolved places without changing the existing selection', async () => {
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    fireEvent.change(screen.getByLabelText('Custom time'), {
      target: { value: '2025-05-18 23z Missing Place' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Location not found');
    expect(params().get('time')).toBe('2024-01-01 00z');
    expect(params().get('location')).toBeNull();
  });

  it('supports date-only input and rejects invalid dates', async () => {
    setup();
    fireEvent.click(screen.getByLabelText('Select date and time'));
    const input = screen.getByLabelText('Custom time');
    fireEvent.change(input, { target: { value: '2025-02-30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid date');
    fireEvent.change(input, { target: { value: '2025-02-28' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply custom time' }));
    await waitFor(() => expect(params().get('time')).toBe('2025-02-28 23z'));
  });
});

describe('regional sector selection', () => {
  it('chooses a nearby regional sector and falls back outside the regional maps', () => {
    expect(getMesoSectorForLocation(36.135, -99.775)).toBe(14);
    expect(getMesoSectorForLocation(-33.87, 151.21)).toBe(19);
  });
});
