import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultSatelliteSelection,
  formatSatelliteSector,
  getSatelliteImageFilenames,
  getSatelliteImageDirectory,
  getSatelliteForSector,
  getSatelliteProductLabel,
  getSatelliteSectorLabel,
  parseSatelliteSelection,
  parseSatelliteSector,
  selectClosestSatelliteImage,
  satelliteSectorsByType,
} from '../src/utils/satellite';
import { canCombine, parseView } from '../src/utils/source';
import { formatDate, parseDate } from '../src/utils/date';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('satellite archive parameters', () => {
  it('round-trips minute-precision times while preserving hour-only dates', () => {
    const date = new Date('2026-06-17T22:07:00Z');
    expect(formatDate(date)).toBe('2026-06-17 22:07z');
    expect(parseDate(formatDate(date))).toEqual(date);
    expect(formatDate(new Date('2026-06-17T22:00:00Z'), true)).toBe(
      '2026-06-17 22:00z',
    );
    expect(parseDate('2026-06-17 22z')).toEqual(
      new Date('2026-06-17T22:00:00Z'),
    );
  });
  it('validates shared sector query values', () => {
    expect(parseSatelliteSector('subregional-Texas')).toEqual({
      sectorType: 'subregional',
      sector: 'Texas',
    });
    expect(parseSatelliteSector('goes16-subregional-Texas')).toBeUndefined();
    expect(formatSatelliteSector({ sectorType: 'subregional', sector: 'Texas' })).toBe(
      'subregional-Texas',
    );
    expect(parseSatelliteSector('regional-Texas')).toBeUndefined();
    expect(parseSatelliteSector('__proto__-anything')).toBeUndefined();
    expect(parseSatelliteSector('regional-central-extra')).toBeUndefined();
    expect(parseSatelliteSector('unknown-regional-central')).toBeUndefined();
  });
  it('uses readable labels for satellite sectors', () => {
    expect(getSatelliteSectorLabel('southconus')).toBe('South CONUS');
    expect(getSatelliteSectorLabel('Cen_Plains')).toBe('Central Plains');
  });

  it('includes additional IEM subregional archive sectors', () => {
    expect(satelliteSectorsByType.subregional).toContain('ca_c_quebec');
    expect(satelliteSectorsByType.subregional).toContain('E_Gulf_Coast');
    expect(satelliteSectorsByType.subregional).toContain('Yucatan');
    expect(
      parseSatelliteSelection(
        'goes19-subregional-E_Gulf_Coast-abi09',
      ).sector,
    ).toBe('E_Gulf_Coast');
    expect(getSatelliteSectorLabel('ca_c_quebec')).toBe('Central Quebec');
  });

  it('uses the GOES-19 continental CONUS ABI-09 defaults', () => {
    expect(parseSatelliteSelection()).toEqual(defaultSatelliteSelection);
    expect(
      getSatelliteImageDirectory(
        new Date('2026-06-17T22:00:00Z'),
        defaultSatelliteSelection,
      ),
    ).toBe(
      'https://mtarchive.geol.iastate.edu/2026/06/17/cod/sat/goes19/continental/conus/abi09/',
    );
  });

  it('selects the closest timestamped archive image and skips invalid filenames', () => {
    expect(
      selectClosestSatelliteImage(
        [
          'conus_09_20260617222119.jpg',
          'not-an-image.jpg',
          'conus_09_20260617222619.jpg',
          'conus_09_20260617223119.jpg',
        ],
        new Date('2026-06-17T22:29:00Z'),
      ),
    ).toBe('conus_09_20260617223119.jpg');
  });

  it('parses satellite views as non-combinable archive selections', () => {
    const view = parseView('satellite-abi09');
    expect(view.source.key).toBe('satellite');
    expect(view.name).toBe('Satellite');
    expect(parseSatelliteSelection('abi13').plotType).toBe('abi13');
    expect(canCombine('satellite-abi09', 'satellite-abi13')).toBe(false);
  });

  it('resolves archived satellites by sector and date', () => {
    expect(getSatelliteForSector('conus', new Date('2025-04-06T12:00:00Z'))).toBe(
      'goes16',
    );
    expect(getSatelliteForSector('conus', new Date('2025-04-07T15:00:00Z'))).toBe(
      'goes19',
    );
    expect(getSatelliteForSector('conus', new Date('2025-04-07T14:59:00Z'))).toBe(
      'goes16',
    );
    expect(getSatelliteForSector('northwest', new Date('2024-07-24T12:00:00Z'))).toBe(
      'goes16',
    );
    expect(getSatelliteForSector('Baja', new Date('2026-06-25T00:00:00Z'))).toBe(
      'goes19',
    );
    expect(getSatelliteForSector('w_northwest', new Date('2024-07-24T12:00:00Z'))).toBe(
      'goes18',
    );
    expect(getSatelliteForSector('w_northwest', new Date('2023-01-04T17:59:00Z'))).toBe(
      'goes17',
    );
    expect(getSatelliteForSector('w_northwest', new Date('2023-01-04T18:00:00Z'))).toBe(
      'goes18',
    );
    expect(getSatelliteProductLabel('abi11')).toBe(
      '11: Cloud Top Phase',
    );
  });

  it('resolves every currently selectable sector to the east archive', () => {
    const date = new Date('2026-06-25T00:00:00Z');
    for (const sectors of Object.values(satelliteSectorsByType)) {
      for (const sector of sectors) {
        expect(getSatelliteForSector(sector, date), sector).toBe('goes19');
      }
    }
  });

  it('caches archive listings and shares concurrent lookups', async () => {
    const directoryUrl = `https://mtarchive.geol.iastate.edu/cache-test-${Date.now()}/`;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: () =>
        Promise.resolve(
          '<a href="conus_09_20260617223119.jpg">image</a>',
        ),
    });
    vi.stubGlobal('fetch', fetchMock);

    const [first, concurrent] = await Promise.all([
      getSatelliteImageFilenames(directoryUrl),
      getSatelliteImageFilenames(directoryUrl),
    ]);
    const cached = await getSatelliteImageFilenames(directoryUrl);

    expect(first).toEqual(['conus_09_20260617223119.jpg']);
    expect(concurrent).toBe(first);
    expect(cached).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
