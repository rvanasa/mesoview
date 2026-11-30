import { roundToNearestHour } from '../utils/date';
import { projectLocationToImage } from '../utils/carto';
import { LatLon } from '../utils/location';
import CachedImage from './CachedImage';
import LocationCrosshair from './LocationCrosshair';

const mesoBaseUrl = 'https://www.spc.noaa.gov/exper/mesoanalysis';

function getLayerUrl(sector: string, param: string) {
  return `${mesoBaseUrl}/${sector}/${param}/${param}.gif`;
}

function getMesoanalysisUrl(
  date: Date,
  sector: string,
  param: string,
): { url: string; isFallback: boolean } {
  date = roundToNearestHour(date);
  const now = new Date();
  const deltaHours = Math.round((date.getTime() - now.getTime()) / 3600000);

  if (deltaHours === 0) {
    return {
      url: `${mesoBaseUrl}/${sector}/${param}/${param}.gif`,
      isFallback: false,
    };
  } else if (deltaHours > 0) {
    const isFallback = deltaHours > 6;
    const forecastDate = isFallback
      ? roundToNearestHour(new Date(now.getTime() + 6 * 3600000))
      : date;
    return {
      url: `${mesoBaseUrl}/fcst/${sector}/${param}_${String(
        forecastDate.getUTCHours(),
      ).padStart(2, '0')}_trans.gif`,
      isFallback,
    };
  } else {
    return {
      url: `${mesoBaseUrl}/${sector}/${param}/${param}_${date
        .toISOString()
        .slice(2, 10)
        .replace(/-/g, '')}${String(date.getUTCHours()).padStart(2, '0')}.gif`,
      isFallback: false,
    };
  }
}

function getRadarUrl(date: Date, sector: string): string | undefined {
  date = roundToNearestHour(date);
  const now = new Date();
  const deltaHours = Math.round((date.getTime() - now.getTime()) / 3600000);

  if (deltaHours === 0) {
    return `${mesoBaseUrl}/${sector}/rgnlrad/rgnlrad.gif`;
  } else if (deltaHours > 0) {
    if (deltaHours > 16) {
      return;
    }
    return `${mesoBaseUrl}/fcst/${sector}/hrrr_${String(
      date.getUTCHours(),
    ).padStart(2, '0')}.gif`;
  } else {
    return `${mesoBaseUrl}/${sector}/rgnlrad/rad_${date
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')}_${String(date.getUTCHours()).padStart(2, '0')}00.gif`;
  }
}

export interface MesoanalysisImageProps {
  date: Date;
  sector: string;
  sectorNumber: number;
  layers: string[];
  params: string[];
  radar: boolean;
  darkMode?: boolean;
  location?: LatLon;
  onClick?(event: React.MouseEvent<HTMLDivElement>): void;
}

export default function MesoanalysisImage({
  date,
  sector,
  sectorNumber,
  layers,
  params,
  radar,
  darkMode,
  location,
  onClick,
}: MesoanalysisImageProps) {
  const urls: [string | undefined, 'layer' | 'radar' | 'param', boolean][] =
    layers.map(
      (param) => [getLayerUrl(sector, param), 'layer', false],
  );
  if (radar) {
    urls.push([getRadarUrl(date, sector), 'radar', false]);
  }
  urls.push(
    ...params.map<[string, 'param', boolean]>((param) => {
      const { url, isFallback } = getMesoanalysisUrl(date, sector, param);
      return [url, 'param', isFallback];
    }),
  );

  const width = 1000;
  const height = 750;
  const locationPoint = location
    ? projectLocationToImage(sectorNumber, location.lat, location.lon)
    : undefined;
  return (
    <div
      style={{ position: 'relative', background: darkMode ? 'black' : 'white' }}
      onClick={onClick}
    >
      {urls.map(
        ([url, type, isFallback], i) =>
          !!url && (
            <CachedImage
              key={type === 'layer' ? url : i}
              src={url}
              width={width}
              height={height}
              alt=""
              proxy
              style={{
                ...(i ? { position: 'absolute', top: 0, left: 0 } : {}),
                ...(darkMode ? { filter: 'invert(1) hue-rotate(180deg)' } : {}),
                opacity: isFallback ? 0.25 : 1,
                transition: 'opacity 200ms ease-out',
              }}
              onError={(e) => ((e.target as any).style.opacity = 0)}
              onLoad={(e) =>
                ((e.target as any).style.opacity = isFallback ? 0.5 : 1)
              }
            />
          ),
      )}
      {locationPoint &&
        locationPoint.x >= 0 &&
        locationPoint.x <= width &&
        locationPoint.y >= 0 &&
        locationPoint.y <= height && (
          <div
            style={{
              position: 'absolute',
              left: `${(locationPoint.x / width) * 100}%`,
              top: `${(locationPoint.y / height) * 100}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          >
            <LocationCrosshair darkMode={darkMode} />
          </div>
        )}
    </div>
  );
}
