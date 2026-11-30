export interface SatelliteSelection {
  satellite: string;
  sectorType: string;
  sector: string;
  plotType: string;
}

const SATELLITE_LISTING_CACHE_TTL = 5 * 60 * 1000;
const satelliteListingCache = new Map<
  string,
  { filenames: string[]; timestamp: number }
>();
const satelliteListingRequests = new Map<string, Promise<string[]>>();

export const defaultSatelliteSelection: SatelliteSelection = {
  satellite: 'goes19',
  sectorType: 'continental',
  sector: 'conus',
  plotType: 'abi09',
};

export const satelliteOptions = [
  ['goes19', 'GOES-19'],
  ['goes18', 'GOES-18'],
  ['goes17', 'GOES-17'],
  ['goes16', 'GOES-16'],
] as const;

export const satelliteSectorTypes = [
  ['continental', 'Continental'],
  ['global', 'Global'],
  ['meso', 'Mesoscale'],
  ['regional', 'Regional'],
  ['subregional', 'Subregional'],
] as const;

export const satelliteSectorsByType: Record<string, readonly string[]> = {
  continental: ['conus', 'southconus', 'enso'],
  global: [
    'atlantic',
    'capeverde',
    'equatorial',
    'fulldiskeast',
    'halfdiskeastnorth',
    'northamerica',
    'northernhemi',
  ],
  meso: ['meso1', 'meso2'],
  regional: [
    'central',
    'eastcoast',
    'gulf',
    'midwest',
    'northcentral',
    'northeast',
    'northmexico',
    'northwest',
    'nwatlantic',
    'prregional',
    'southcentral',
    'southeast',
    'southmexico',
    'southwest',
    'watlantic',
  ],
  subregional: [
    'Bahamas_sub',
    'Baja',
    'Bermuda',
    'Big_Bend',
    'Bootheel',
    'Cali_Gulf',
    'Carolinas',
    'Cen_Plains',
    'Cen_Rockies',
    'CO_KS_PanHan',
  ],
};

export const satelliteProducts = [
  ['natcolor', 'Natural Color'],
  ['natcolorfire', 'Natural Color + Fire'],
  ['truecolor', 'True Color'],
  ['airmass', 'Air Mass'],
  ['dcphase', 'Day Cloud Phase'],
  ['ntmicro', 'Night Microphysics'],
  ['sandwich', 'Sandwich'],
  ['simplewv', 'Simple Water Vapor'],
  ['abi01', 'Visible Blue - Band 1'],
  ['abi02', 'Visible Red - Band 2'],
  ['abi03', 'Veggie NIR - Band 3'],
  ['abi04', 'Cirrus NIR - Band 4'],
  ['abi05', 'Snow/Ice NIR - Band 5'],
  ['abi06', 'Particle Size - Band 6'],
  ['abi07', 'Shortwave IR - Band 7'],
  ['abi08', 'Upper-level WV - Band 8'],
  ['abi09', 'Mid-level WV - Band 9'],
  ['abi10', 'Lower-level WV - Band 10'],
  ['abi11', 'Cloud Top Phase - Band 11'],
  ['abi12', 'Ozone - Band 12'],
  ['abi13', 'Clean LWIR - Band 13'],
  ['abi14', 'Long-wave IR - Band 14'],
  ['abi15', 'Dirty LWIR - Band 15'],
  ['abi16', 'CO2 LWIR - Band 16'],
] as const;

const satelliteLabelMap = new Map<string, string>(satelliteOptions);
const sectorTypeLabelMap = new Map<string, string>(satelliteSectorTypes);
const satelliteProductLabelMap = new Map<string, string>(satelliteProducts);

export function parseSatelliteSelection(param?: string): SatelliteSelection {
  const [satellite, sectorType, sector, plotType] = (param || '').split('-');
  const selection = { ...defaultSatelliteSelection };
  if (satellite && satelliteLabelMap.has(satellite))
    selection.satellite = satellite;
  if (sectorType && sectorTypeLabelMap.has(sectorType)) {
    selection.sectorType = sectorType;
    selection.sector = satelliteSectorsByType[sectorType][0];
  }
  if (
    sector &&
    satelliteSectorsByType[selection.sectorType]?.includes(sector)
  )
    selection.sector = sector;
  if (plotType && satelliteProductLabelMap.has(plotType))
    selection.plotType = plotType;
  return selection;
}

export function formatSatelliteSelection(
  selection: SatelliteSelection,
): string {
  const satellite =
    satelliteLabelMap.get(selection.satellite) || selection.satellite;
  const sector = selection.sector.replace(/_/g, ' ').toUpperCase();
  const product =
    satelliteProductLabelMap.get(selection.plotType) || selection.plotType;
  return `Satellite · ${satellite} · ${sector} · ${product}`;
}

export function getSatelliteProductLabel(product: string): string {
  return satelliteProductLabelMap.get(product) || product;
}

const goes18ArchiveStart = Date.UTC(2023, 0, 4);
const goes19ArchiveStart = Date.UTC(2025, 3, 7);
const goesWestSectors = new Set([
  'northwest',
  'southwest',
  'northmexico',
  'southmexico',
  'baja',
  'cali_gulf',
  'cen_rockies',
  'ca_bakerlk',
  'ca_reg_west',
  'ca_regina',
  'ca_n_alberta',
  'ca_n_bc',
  'ca_s_bc',
]);

export function getSatelliteForSector(sector: string, date: Date): string {
  const normalizedSector = sector.toLowerCase();
  if (goesWestSectors.has(normalizedSector)) {
    return date.getTime() >= goes18ArchiveStart ? 'goes18' : 'goes17';
  }
  return date.getTime() >= goes19ArchiveStart ? 'goes19' : 'goes16';
}

export function getSatelliteImageDirectory(
  date: Date,
  selection: SatelliteSelection,
): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `https://mtarchive.geol.iastate.edu/${year}/${month}/${day}/cod/sat/${selection.satellite}/${selection.sectorType}/${selection.sector}/${selection.plotType}/`;
}

export async function getSatelliteImageFilenames(
  directoryUrl: string,
): Promise<string[]> {
  const cached = satelliteListingCache.get(directoryUrl);
  if (
    cached &&
    Date.now() - cached.timestamp < SATELLITE_LISTING_CACHE_TTL
  ) {
    return cached.filenames;
  }

  const existingRequest = satelliteListingRequests.get(directoryUrl);
  if (existingRequest) return existingRequest;

  const request = (async () => {
    const response = await fetch(directoryUrl);
    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status} ${response.statusText} while loading ${directoryUrl}`,
      );
    }

    const document = new DOMParser().parseFromString(
      await response.text(),
      'text/html',
    );
    const filenames = Array.from(document.querySelectorAll('a'))
      .map((link) => link.getAttribute('href'))
      .filter(
        (filename): filename is string =>
          !!filename && /_[0-9]{14}\.jpg$/i.test(filename),
      );
    satelliteListingCache.set(directoryUrl, {
      filenames,
      timestamp: Date.now(),
    });
    return filenames;
  })();
  satelliteListingRequests.set(directoryUrl, request);

  try {
    return await request;
  } finally {
    if (satelliteListingRequests.get(directoryUrl) === request) {
      satelliteListingRequests.delete(directoryUrl);
    }
  }
}

export function selectClosestSatelliteImage(
  filenames: string[],
  date: Date,
): string | undefined {
  let closestFilename: string | undefined;
  let closestDifference = Infinity;

  for (const filename of filenames) {
    const match = filename.match(/_(\d{14})\.jpg$/i);
    if (!match) continue;

    const timestamp = match[1];
    const imageDate = new Date(
      `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}T${timestamp.slice(8, 10)}:${timestamp.slice(10, 12)}:${timestamp.slice(12, 14)}Z`,
    );
    const difference = Math.abs(imageDate.getTime() - date.getTime());
    if (difference < closestDifference) {
      closestDifference = difference;
      closestFilename = filename;
    }
  }

  return closestFilename;
}
