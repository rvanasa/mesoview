import { useEffect, useState } from 'react';
import {
  getSatelliteImageDirectory,
  getSatelliteImageFilenames,
  getSatelliteImageTimestamp,
  SatelliteSelection,
  selectClosestSatelliteImage,
} from '../utils/satellite';
import { HOUR } from '../utils/date';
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
  const [image, setImage] = useState<
    { url: string; timestamp: number } | undefined
  >();
  const dateTimestamp = date.getTime();
  const archiveTimestamp = Math.min(dateTimestamp, Date.now());
  const { satellite, sectorType, sector, plotType } = selection;

  useEffect(() => {
    let cancelled = false;
    const archiveDate = new Date(archiveTimestamp);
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
        const timestamp = getSatelliteImageTimestamp(filename);
        if (timestamp === undefined) {
          throw new Error(`Invalid satellite image filename: ${filename}`);
        }
        if (!cancelled) {
          setImage({
            url: new URL(filename, directoryUrl).toString(),
            timestamp,
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to load satellite imagery:', error);
          setImage(undefined);
        }
      }
    }

    loadImage();
    return () => {
      cancelled = true;
    };
  }, [
    archiveTimestamp,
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
      {image && (
        <CachedImage
          src={image.url}
          alt="Satellite imagery"
          width={1600}
          height={900}
          proxy
          style={{
            display: 'block',
            width: '100%',
            aspectRatio: '16 / 9',
            objectFit: 'contain',
            opacity: dateTimestamp - image.timestamp >= HOUR ? 0.75 : 1,
            transition: 'opacity 200ms ease-out',
          }}
        />
      )}
    </div>
  );
}
