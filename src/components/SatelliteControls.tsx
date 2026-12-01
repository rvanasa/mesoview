import Dropdown from './Dropdown';
import MultiStepDropdown, { MultiStepItem } from './MultiStepDropdown';
import SatelliteSectorSearch, {
  SatelliteSectorSearchOption,
} from './SatelliteSectorSearch';
import {
  getSatelliteForSector,
  getSatelliteProductLabel,
  getSatelliteSectorLabel,
  satelliteProducts,
  satelliteSectorTypes,
  satelliteSectorsByType,
  SatelliteSelection,
} from '../utils/satellite';

export interface SatelliteControlsProps {
  date: Date;
  selection: SatelliteSelection;
  onChange: (selection: SatelliteSelection) => void;
}

export default function SatelliteControls({
  date,
  selection,
  onChange,
}: SatelliteControlsProps) {
  const createSectorItem = (
    sectorType: string,
    sector: string,
  ): MultiStepItem => ({
    label: getSatelliteSectorLabel(sector),
    onClick: () =>
      onChange({
        ...selection,
        satellite: getSatelliteForSector(sector, date),
        sectorType,
        sector,
      }),
  });

  const canadaOnlySectors = new Set(['Quebec', 'S_SK', 'St_Lawrence']);
  const isCanadaSector = (sector: string) =>
    sector.startsWith('ca_') || canadaOnlySectors.has(sector);
  const subregionalSectors = satelliteSectorsByType.subregional || [];
  const subregionalItems: MultiStepItem[] = [
    {
      label: 'Canada',
      submenu: subregionalSectors
        .filter(isCanadaSector)
        .map((sector) => createSectorItem('subregional', sector)),
    },
    ...subregionalSectors
      .filter((sector) => !isCanadaSector(sector))
      .map((sector) => createSectorItem('subregional', sector)),
  ];

  const items: MultiStepItem[] = [
    ...satelliteSectorTypes.map(([sectorType, sectorTypeLabel]) => ({
      label: sectorTypeLabel,
      submenu:
        sectorType === 'subregional'
          ? subregionalItems
          : (satelliteSectorsByType[sectorType] || []).map((sector) =>
              createSectorItem(sectorType, sector),
            ),
    })),
  ];

  const searchOptions: SatelliteSectorSearchOption[] =
    satelliteSectorTypes.flatMap(([sectorType, sectorTypeLabel]) =>
      (satelliteSectorsByType[sectorType] || []).map((sector) => ({
        sectorType,
        sectorTypeLabel,
        sector,
        groupLabel:
          sectorType === 'subregional' && isCanadaSector(sector)
            ? 'Canada'
            : undefined,
      })),
    );

  return (
    <>
      <MultiStepDropdown
        label={getSatelliteSectorLabel(selection.sector)}
        anchor="bottom"
        items={items}
        searchComponent={(close) => (
          <SatelliteSectorSearch
            options={searchOptions}
            onSelect={(sectorType, sector) => {
              onChange({
                ...selection,
                satellite: getSatelliteForSector(sector, date),
                sectorType,
                sector,
              });
            }}
            onClose={close}
          />
        )}
        searchAtPath={[]}
      />
      <Dropdown
        label={getSatelliteProductLabel(selection.plotType)}
        anchor="bottom"
      >
        {satelliteProducts.map(([key]) => (
          <div
            key={key}
            onClick={() => onChange({ ...selection, plotType: key })}
          >
            {getSatelliteProductLabel(key)}
          </div>
        ))}
      </Dropdown>
    </>
  );
}
