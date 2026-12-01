import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  defaultSatelliteSelection,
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('satellite archive parameters', () => {
  it('validates shared sector query values', () => {
    expect(parseSatelliteSector('subregional-Texas')).toEqual({
      sectorType: 'subregional',
      sector: 'Texas',
    });
    expect(parseSatelliteSector('regional-Texas')).toBeUndefined();
    expect(parseSatelliteSector('__proto__-anything')).toBeUndefined();
    expect(parseSatelliteSector('regional-central-extra')).toBeUndefined();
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
    const view = parseView('satellite-goes19-continental-conus-abi09');
    expect(view.source.key).toBe('satellite');
    expect(view.name).toBe('Satellite');
    expect(canCombine('satellite-goes19-continental-conus-abi09', 'satellite-goes18-continental-conus-abi09')).toBe(false);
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
