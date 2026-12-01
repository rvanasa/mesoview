import { useEffect, useState } from 'react';
import {
  getSatelliteImageFilenames,
  getSatelliteImageDirectory,
  SatelliteSelection,
  selectClosestSatelliteImage,
} from '../utils/satellite';
import CachedImage from './CachedImage';

export interface SatelliteImageProps {
  date: Date;
  selection: SatelliteSelection;
  darkMode?: boolean;
  onClick?(event: React.MouseEvent<HTMLDivElement>): void;
}

export default function SatelliteImage({
  date,
  selection,
  darkMode,
  onClick,
}: SatelliteImageProps) {
  const [imageUrl, setImageUrl] = useState<string>();
  const dateTimestamp = date.getTime();
  const { satellite, sectorType, sector, plotType } = selection;

  useEffect(() => {
    let cancelled = false;
    const archiveDate = new Date(dateTimestamp);
    const directoryUrl = getSatelliteImageDirectory(archiveDate, {
      satellite,
      sectorType,
      sector,
      plotType,
    });

    async function loadImage() {
      try {
        const filenames = await getSatelliteImageFilenames(directoryUrl);
        const filename = selectClosestSatelliteImage(filenames, archiveDate);
        if (!filename) {
          throw new Error(`No satellite images found at ${directoryUrl}`);
        }
        if (!cancelled) {
          setImageUrl(new URL(filename, directoryUrl).toString());
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to load satellite imagery:', error);
          setImageUrl(undefined);
        }
      }
    }

    loadImage();
    return () => {
      cancelled = true;
    };
  }, [
    dateTimestamp,
    satellite,
    sectorType,
    sector,
    plotType,
  ]);

  return (
    <div
      style={{ position: 'relative', background: darkMode ? 'black' : 'white' }}
      onClick={onClick}
    >
      {imageUrl && (
        <CachedImage
          src={imageUrl}
          alt="Satellite imagery"
          width={1600}
          height={900}
          proxy
          style={{
            display: 'block',
            width: '100%',
            aspectRatio: '16 / 9',
            objectFit: 'contain',
          }}
        />
      )}
    </div>
  );
}
