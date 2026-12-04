export interface SatelliteSelection {
  satellite: string;
  sectorType: string;
  sector: string;
  plotType: string;
}

export type SatelliteSector = Pick<
  SatelliteSelection,
  'sectorType' | 'sector'
>;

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
    'ca_c_quebec',
    'ca_edmonton',
    'ca_ern_nl',
    'ca_gulf_stl',
    'ca_n_alberta',
    'ca_n_bc',
    'ca_n_mb_sk',
    'ca_n_ontario',
    'ca_n_quebec',
    'ca_nl',
    'ca_s_bc',
    'ca_s_mb_sk',
    'ca_s_ontario',
    'ca_ungava',
    'Cali_Gulf',
    'Carolinas',
    'Cen_Plains',
    'Cen_Rockies',
    'CO_KS_PanHan',
    'Cuba',
    'Desert_SW',
    'Dixie',
    'Durango',
    'E_Antilles',
    'E_Caribbean',
    'E_Gulf_Coast',
    'Florida',
    'Greater_Antilles',
    'IL',
    'Mexico_City',
    'MI',
    'Mid_Atlantic',
    'N_Iowa',
    'N_Plains',
    'N_Rockies',
    'N_Tier',
    'NE_WY',
    'New_England',
    'Nrn_Mo',
    'OH_RV',
    'Quebec',
    'S_PanHandle',
    'S_Plains',
    'S_SK',
    'St_Lawrence',
    'Texas',
    'Virginias',
    'W_Caribbean',
    'W_Gulf_Coast',
    'Yucatan',
  ],
};

export function parseSatelliteSector(
  value: string | undefined,
): SatelliteSector | undefined {
  if (!value) return undefined;
  const [sectorType, sector, ...extra] = value.split('-');
  if (
    extra.length ||
    !satelliteSectorTypes.some(([type]) => type === sectorType) ||
    !satelliteSectorsByType[sectorType].includes(sector)
  ) {
    return undefined;
  }
  return { sectorType, sector };
}

export function formatSatelliteSector(sector: SatelliteSector): string {
  return `${sector.sectorType}-${sector.sector}`;
}

const satelliteSectorLabelMap = new Map<string, string>([
  ['conus', 'CONUS'],
  ['southconus', 'South CONUS'],
  ['enso', 'ENSO'],
  ['atlantic', 'Atlantic'],
  ['capeverde', 'Cape Verde'],
  ['equatorial', 'Equatorial'],
  ['fulldiskeast', 'Full Disk East'],
  ['halfdiskeastnorth', 'Half Disk East North'],
  ['northamerica', 'North America'],
  ['northernhemi', 'Northern Hemisphere'],
  ['meso1', 'Mesoscale 1'],
  ['meso2', 'Mesoscale 2'],
  ['central', 'Central'],
  ['eastcoast', 'East Coast'],
  ['gulf', 'Gulf'],
  ['midwest', 'Midwest'],
  ['northcentral', 'North Central'],
  ['northeast', 'Northeast'],
  ['northmexico', 'North Mexico'],
  ['northwest', 'Northwest'],
  ['nwatlantic', 'Northwest Atlantic'],
  ['prregional', 'Puerto Rico Regional'],
  ['southcentral', 'South Central'],
  ['southeast', 'Southeast'],
  ['southmexico', 'South Mexico'],
  ['southwest', 'Southwest'],
  ['watlantic', 'West Atlantic'],
  ['Bahamas_sub', 'Bahamas Subregion'],
  ['Baja', 'Baja'],
  ['Bermuda', 'Bermuda'],
  ['Big_Bend', 'Big Bend'],
  ['Bootheel', 'Bootheel'],
  ['ca_c_quebec', 'Central Quebec'],
  ['ca_edmonton', 'Edmonton'],
  ['ca_ern_nl', 'Eastern Newfoundland'],
  ['ca_gulf_stl', 'Gulf of St. Lawrence'],
  ['ca_n_alberta', 'Northern Alberta'],
  ['ca_n_bc', 'Northern British Columbia'],
  ['ca_n_mb_sk', 'Northern Manitoba/Saskatchewan'],
  ['ca_n_ontario', 'Northern Ontario'],
  ['ca_n_quebec', 'Northern Quebec'],
  ['ca_nl', 'Newfoundland and Labrador'],
  ['ca_s_bc', 'Southern British Columbia'],
  ['ca_s_mb_sk', 'Southern Manitoba/Saskatchewan'],
  ['ca_s_ontario', 'Southern Ontario'],
  ['ca_ungava', 'Ungava'],
  ['Cali_Gulf', 'California Gulf'],
  ['Carolinas', 'Carolinas'],
  ['Cen_Plains', 'Central Plains'],
  ['Cen_Rockies', 'Central Rockies'],
  ['CO_KS_PanHan', 'CO-KS Panhandle'],
  ['Cuba', 'Cuba'],
  ['Desert_SW', 'Desert Southwest'],
  ['Dixie', 'Dixie'],
  ['Durango', 'Durango'],
  ['E_Antilles', 'Eastern Antilles'],
  ['E_Caribbean', 'Eastern Caribbean'],
  ['E_Gulf_Coast', 'East Gulf Coast'],
  ['Florida', 'Florida'],
  ['Greater_Antilles', 'Greater Antilles'],
  ['IL', 'Illinois'],
  ['Mexico_City', 'Mexico City'],
  ['MI', 'Michigan'],
  ['Mid_Atlantic', 'Mid-Atlantic'],
  ['N_Iowa', 'Northern Iowa'],
  ['N_Plains', 'Northern Plains'],
  ['N_Rockies', 'Northern Rockies'],
  ['N_Tier', 'Northern Tier'],
  ['NE_WY', 'Northeast Wyoming'],
  ['New_England', 'New England'],
  ['Nrn_Mo', 'Northern Missouri'],
  ['OH_RV', 'Ohio River Valley'],
  ['Quebec', 'Quebec'],
  ['S_PanHandle', 'Southern Panhandle'],
  ['S_Plains', 'Southern Plains'],
  ['S_SK', 'Southern Saskatchewan'],
  ['St_Lawrence', 'St. Lawrence'],
  ['Texas', 'Texas'],
  ['Virginias', 'Virginias'],
  ['W_Caribbean', 'Western Caribbean'],
  ['W_Gulf_Coast', 'West Gulf Coast'],
  ['Yucatan', 'Yucatan'],
]);

export function getSatelliteSectorLabel(sector: string): string {
  return (
    satelliteSectorLabelMap.get(sector) ||
    sector
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export const satelliteProducts = [
  ['natcolor', 'Natural Color'],
  ['natcolorfire', 'Natural Color + Fire'],
  ['truecolor', 'True Color'],
  ['airmass', 'Air Mass'],
  ['dcphase', 'Day Cloud Phase'],
  ['ntmicro', 'Night Microphysics'],
  ['sandwich', 'Sandwich'],
  ['simplewv', 'Simple Water Vapor'],
  ['abi01', '1: Visible Blue'],
  ['abi02', '2: Visible Red'],
  ['abi03', '3: Veggie NIR'],
  ['abi04', '4: Cirrus NIR'],
  ['abi05', '5: Snow/Ice NIR'],
  ['abi06', '6: Particle Size'],
  ['abi07', '7: Shortwave IR'],
  ['abi08', '8: Upper-level WV'],
  ['abi09', '9: Mid-level WV'],
  ['abi10', '10: Lower-level WV'],
  ['abi11', '11: Cloud Top Phase'],
  ['abi12', '12: Ozone'],
  ['abi13', '13: Clean LWIR'],
  ['abi14', '14: Long-wave IR'],
  ['abi15', '15: Dirty LWIR'],
  ['abi16', '16: CO2 LWIR'],
] as const;

const satelliteLabelMap = new Map<string, string>(satelliteOptions);
const sectorTypeLabelMap = new Map<string, string>(satelliteSectorTypes);
const satelliteProductLabelMap = new Map<string, string>(satelliteProducts);

export function parseSatelliteSelection(param?: string): SatelliteSelection {
  if (param && satelliteProductLabelMap.has(param)) {
    return { ...defaultSatelliteSelection, plotType: param };
  }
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

export function getSatelliteProductLabel(product: string): string {
  return satelliteProductLabelMap.get(product) || product;
}

// Archive imagery switches between satellites at these UTC hours.
const goes18ArchiveStart = Date.UTC(2023, 0, 4, 18);
const goes19ArchiveStart = Date.UTC(2025, 3, 7, 15);
const goesWestSectors = new Set([
  'alaska',
  'w_conus',
  'w_southconus',
  'equatorialwest',
  'fulldiskwest',
  'fulldiskwestlarge',
  'halfdiskwestnorth',
  'halfdiskwestsouth',
  'northernhemiwest',
  'npacwest',
  'npacwestlarge',
  'southernhemiwest',
  'spacwest',
  'meso3',
  'meso4',
  'beringsea',
  'eastpac',
  'gulfofak',
  'hawaii',
  'w_northwest',
  'w_southwest',
  'alaskawest',
  'anchoragesub',
  'bristolbay',
  'fairbanks',
  'hizoom',
  'juneausub',
  'n_nevada',
  'nwalaska',
  'oregon',
  'pac_nw',
  's_british_columbia',
  'sanfran',
  'sierra',
  'unalaska',
  'vandenburg',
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

export function getSatelliteImageTimestamp(filename: string): number | undefined {
  const match = filename.match(/_(\d{14})\.jpg$/i);
  if (!match) return undefined;

  const timestamp = match[1];
  const imageDate = new Date(
    `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}T${timestamp.slice(8, 10)}:${timestamp.slice(10, 12)}:${timestamp.slice(12, 14)}Z`,
  );
  return Number.isNaN(imageDate.getTime()) ? undefined : imageDate.getTime();
}

export function selectClosestSatelliteImage(
  filenames: string[],
  date: Date,
): string | undefined {
  let closestFilename: string | undefined;
  let closestDifference = Infinity;

  for (const filename of filenames) {
    const imageTimestamp = getSatelliteImageTimestamp(filename);
    if (imageTimestamp === undefined) continue;

    const difference = Math.abs(imageTimestamp - date.getTime());
    if (difference < closestDifference) {
      closestDifference = difference;
      closestFilename = filename;
    }
  }

  return closestFilename;
}
