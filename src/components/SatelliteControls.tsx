import Dropdown from './Dropdown';
import MultiStepDropdown, { MultiStepItem } from './MultiStepDropdown';
import {
  getSatelliteForSector,
  getSatelliteProductLabel,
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
  const items: MultiStepItem[] = [
    ...satelliteSectorTypes.map(([sectorType, sectorTypeLabel]) => ({
      label: sectorTypeLabel,
      submenu: (satelliteSectorsByType[sectorType] || []).map((sector) => ({
        label: sector.replace(/_/g, ' ').toUpperCase(),
        onClick: () =>
          onChange({
            ...selection,
            satellite: getSatelliteForSector(sector, date),
            sectorType,
            sector,
          }),
      })),
    })),
  ];

  return (
    <>
      <MultiStepDropdown
        label={selection.sector.replace(/_/g, ' ').toUpperCase()}
        anchor="bottom"
        items={items}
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
