import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultSatelliteSelection,
  getSatelliteImageFilenames,
  getSatelliteImageDirectory,
  getSatelliteForSector,
  getSatelliteProductLabel,
  getRealtimeSatelliteImageUrl,
  getSatelliteSectorLabel,
  isRealtimeSatelliteDate,
  parseSatelliteSelection,
  parseSatelliteSector,
  selectClosestSatelliteImage,
  satelliteSectorsByType,
} from '../src/utils/satellite';
import { canCombine, parseView } from '../src/utils/source';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('satellite archive parameters', () => {
  it('validates shared sector query values', () => {
    expect(parseSatelliteSector('goes19-subregional-Texas')).toEqual({
      satellite: 'goes19',
      sectorType: 'subregional',
      sector: 'Texas',
    });
    expect(parseSatelliteSector('goes19-regional-Texas')).toBeUndefined();
    expect(parseSatelliteSector('goes19-__proto__-anything')).toBeUndefined();
    expect(parseSatelliteSector('goes19-regional-central-extra')).toBeUndefined();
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

  it('uses live imagery for Now and future hours across the half-hour boundary', () => {
    const now = new Date('2026-06-17T22:29:00Z');
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T22:00:00Z'), now),
    ).toBe(true);
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T23:00:00Z'), now),
    ).toBe(true);
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T21:00:00Z'), now),
    ).toBe(false);
    const halfHour = new Date('2026-06-17T22:30:00Z');
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T22:00:00Z'), halfHour),
    ).toBe(true);
    const afterHalfHour = new Date('2026-06-17T22:30:00.001Z');
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T22:00:00Z'), afterHalfHour),
    ).toBe(false);
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-17T23:00:00Z'), afterHalfHour),
    ).toBe(true);
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-18T00:00:00Z'), afterHalfHour),
    ).toBe(true);
    const beforeMidnight = new Date('2026-06-17T23:30:00.001Z');
    expect(
      isRealtimeSatelliteDate(new Date('2026-06-18T00:00:00Z'), beforeMidnight),
    ).toBe(true);
  });

  it('builds a direct CoD live image URL matching the selected sector and product', () => {
    expect(getRealtimeSatelliteImageUrl(defaultSatelliteSelection)).toBe(
      'https://weather.cod.edu/wxdata/satellite/continental/conus/current/conus.09.jpg',
    );
    expect(
      getRealtimeSatelliteImageUrl({
        ...defaultSatelliteSelection,
        sectorType: 'subregional',
        sector: 'Cen_Plains',
        plotType: 'truecolor',
      }),
    ).toBe(
      'https://weather.cod.edu/wxdata/satellite/subregional/Cen_Plains/current/Cen_Plains.truecolor.jpg',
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
    expect(getSatelliteForSector('conus', new Date('2025-04-07T12:00:00Z'))).toBe(
      'goes19',
    );
    expect(getSatelliteForSector('northwest', new Date('2024-07-24T12:00:00Z'))).toBe(
      'goes18',
    );
    expect(getSatelliteForSector('northwest', new Date('2022-07-01T12:00:00Z'))).toBe(
      'goes17',
    );
    expect(getSatelliteProductLabel('abi11')).toBe(
      '11: Cloud Top Phase',
    );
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
