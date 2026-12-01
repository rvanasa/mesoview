import Slider from 'rc-slider';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FaAngleLeft,
  FaAngleRight,
  FaGlobe,
  FaRegCalendarAlt,
  FaShareAlt,
  FaUndoAlt,
} from 'react-icons/fa';
import { FaGear } from 'react-icons/fa6';
import { useSearchParams } from 'react-router-dom';
import 'twin.macro';
import { useLocalStorage } from 'usehooks-ts';
import useListener from '../hooks/useListener';
import { useQueryParam, useQueryParams } from '../hooks/useQueryParam';
import {
  formatDate,
  getHourOffset,
  HOUR,
  MINUTE,
  parseDate,
  plusHours,
  roundToNearestHour,
} from '../utils/date';
import {
  continentalMesoSector,
  mesoSectorMap,
  mesoSectors,
} from '../utils/mesoanalysis';
import { normalizeSatelliteView, parseView } from '../utils/source';
import {
  defaultSatelliteSelection,
  formatSatelliteSector,
  getSatelliteForSector,
  getSatelliteSectorLabel,
  parseSatelliteSector,
  parseSatelliteSelection,
  SatelliteSector,
} from '../utils/satellite';
import { parseLocation } from '../utils/location';
import { getMesoSectorForLocation } from '../utils/carto';
import { Button } from './Button';
import { ButtonGroup } from './ButtonGroup';
import Calendar from './Calendar';
import Card from './Card';
import Dropdown from './Dropdown';
import NumberInput from './NumberInput';
import TimePlaceInput from './TimePlaceInput';
import ViewDropdown from './ViewDropdown';
import View from './View';
import SatelliteControls from './SatelliteControls';

const defaultMesoSector = 13; // Central U.S.
const defaultHour = 23;

function parseLegacySatelliteSector(value: string | undefined, date: Date) {
  if (!value) return undefined;
  const sector = parseSatelliteSector(`goes19-${value}`);
  return sector && {
    ...sector,
    satellite: getSatelliteForSector(sector.sector, date),
  };
}

type CheckboxKey = 'counties' | 'highways' | 'radar' | 'warnings' | 'spcday1';
const checkboxLabels: Record<CheckboxKey, string> = {
  counties: 'Counties',
  highways: 'Highways',
  radar: 'Radar',
  warnings: 'Watches, warnings',
  spcday1: 'SPC day 1 outlook',
  // location: 'Device location',
};
const checkboxKeys = Object.keys(checkboxLabels) as CheckboxKey[];
const defaultCheckboxes: CheckboxKey[] = ['counties', 'radar', 'warnings'];

const checkboxLayers: Partial<Record<CheckboxKey, string>> = {
  counties: 'cnty',
  highways: 'hiway',
  warnings: 'warns',
  spcday1: 'otlk',
};

export default function App() {
  const [queryParams, setQueryParams] = useSearchParams();
  useEffect(() => {
    if (queryParams.has('param')) {
      const params = new URLSearchParams(queryParams);
      const views = queryParams
        .getAll('param')
        .map((param) =>
          param === 'surface' ||
          param === 'satellite' ||
          param.startsWith('sounding-') ||
          param.startsWith('satellite-')
            ? param
            : `spc-${param}`,
        );
      params.delete('param');
      views.forEach((view) => params.append('view', view));
      setQueryParams(params, { replace: true });
    }
  }, [queryParams, setQueryParams]);

  // react-router always percent-encodes commas; unescape them cosmetically in the URL bar.
  useEffect(() => {
    if (window.location.search.includes('%2C')) {
      const decodedUrl =
        window.location.pathname +
        window.location.search.replace(/%2C/g, ',') +
        window.location.hash;
      window.history.replaceState(window.history.state, '', decodedUrl);
    }
  }, [queryParams]);

  const [views, setViews] = useQueryParams('view', ['spc-500mb', 'spc-3cvr']);
  const firstSatelliteView = views.find(
    (view) => parseView(view).source.key === 'satellite',
  );
  const hasSatelliteView = !!firstSatelliteView;
  const [collapsedViews, setCollapsedViews] = useState<boolean[]>([]);
  const [sectorQueryParam, setSectorQueryParam] = useQueryParam('sector');
  const [satelliteSectorParam, setSatelliteSectorParam] =
    useQueryParam('satsector');
  const [inputDateString, setInputDateString] = useQueryParam('time');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
  }, [hasSatelliteView]);
  useEffect(() => {
    const timestamp = Date.now();
    const delay = hasSatelliteView
      ? MINUTE - (timestamp % MINUTE)
      : HOUR - ((timestamp + HOUR / 2) % HOUR) + 1;
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [hasSatelliteView, now]);
  const [locationQueryParam] = useQueryParam('location');
  const location = useMemo(
    () => parseLocation(locationQueryParam),
    [locationQueryParam],
  );
  const [modal, setModal] = useState<'calendar' | 'settings'>();
  const [sliderRange, setSliderRange] = useState(
    +queryParams.get('range')! || 1,
  );
  const [sliderInterval, setSliderInterval] = useState(
    +queryParams.get('interval')! || 1,
  );
  const [sliderMinuteInterval, setSliderMinuteInterval] = useState(
    +queryParams.get('minterval')! || 1,
  );
  const [toggleSector, setToggleSector] = useLocalStorage<number>(
    'mesoview.toggleMesoSector',
    continentalMesoSector,
  );
  const [toggleSatelliteSector, setToggleSatelliteSector] =
    useLocalStorage<string>(
      'mesoview.toggleSatelliteSector',
      'regional-central',
    );
  const [detailedSoundings, setDetailedSoundings] = useState(false);
  const [darkMode, setDarkMode] = useLocalStorage<boolean>(
    'mesoview.darkMode',
    true,
  );

  // const [showKeys, setShowKeys] = useQueryParams('show');
  // const [hideKeys, setHideKeys] = useQueryParams('hide');
  const [checkboxes, setCheckboxes] = useState(() => {
    const checkboxes: Partial<Record<CheckboxKey, boolean>> = {};
    defaultCheckboxes.forEach((key) => (checkboxes[key] = true));
    // showKeys.forEach((key) => (checkboxes[key] = true));
    // hideKeys.forEach((key) => (checkboxes[key] = false));
    return checkboxes;
  });

  const setCheckbox = useCallback(
    (key: CheckboxKey, checked: boolean) => {
      checked = !!checked;
      if (checkboxes[key] !== checked) {
        setCheckboxes({ ...checkboxes, [key]: checked });
      }
    },
    [checkboxes],
  );

  const sectorNumber =
    sectorQueryParam === undefined || isNaN(+sectorQueryParam)
      ? continentalMesoSector
      : +sectorQueryParam;

  const inputDate = inputDateString
    ? parseDate(inputDateString, defaultHour)
    : hasSatelliteView
      ? new Date(Math.floor(now / MINUTE) * MINUTE)
      : roundToNearestHour(new Date(now));
  const setInputDate = useCallback(
    (date: Date | undefined) => {
      setInputDateString(date && formatDate(date));
      setHourOffset(0);
    },
    [setInputDateString],
  );
  const [hourOffset, setHourOffset] = useState(
    // inputDateString ? 0 : 1 /* +1 hour by default */,
    0,
  );

  useListener(document, 'keydown', (event: KeyboardEvent) => {
    const hours = event.ctrlKey ? 6 : 1;
    // if (event.key === 'ArrowLeft') {
    //   setInputDate(plusHours(inputDate, -hours));
    // } else if (event.key === 'ArrowRight') {
    //   setInputDate(plusHours(inputDate, hours));
    // }
    if (event.key === 'ArrowLeft') {
      setHourOffset(hourOffset - hours);
    } else if (event.key === 'ArrowRight') {
      setHourOffset(hourOffset + hours);
    }
  });

  const date = new Date(inputDate.getTime() + Math.round(HOUR * hourOffset));

  const nowOffset = getHourOffset(date, new Date(now));
  const minuteOffset = Math.round(
    (date.getTime() - Math.floor(now / MINUTE) * MINUTE) / MINUTE,
  );
  const absoluteMinutes = Math.abs(minuteOffset);
  const relativeTime = hasSatelliteView
    ? minuteOffset === 0
      ? 'Now'
      : `${minuteOffset > 0 ? '+' : '-'}${absoluteMinutes >= 60 ? `${Math.round(absoluteMinutes / 60)}h` : `${absoluteMinutes}m`}`
    : nowOffset === 0
      ? 'Now'
      : `${nowOffset > 0 ? '+' : ''}${nowOffset}${Math.abs(nowOffset) < 10 ? 'h' : ''}`;

  const layers: string[] = useMemo(
    () =>
      Object.entries(checkboxes)
        .map(([key_, value]) => {
          const key = key_ as CheckboxKey;
          if (
            value &&
            (key !== 'warnings' || nowOffset === 0) &&
            (key !== 'spcday1' || nowOffset >= -24)
          ) {
            return checkboxLayers[key];
          }
          return undefined;
        })
        .filter((layer) => layer) as string[],
    [checkboxes, nowOffset],
  );

  const sector = `s${sectorNumber}`;
  const sectorName = mesoSectorMap.get(sectorNumber) || '(Unknown region)';

  const legacySatelliteSelection = firstSatelliteView
    ? parseSatelliteSelection(parseView(firstSatelliteView).param)
    : defaultSatelliteSelection;
  const legacySector =
    parseLegacySatelliteSector(
      queryParams.get('satSector') ?? undefined,
      date,
    ) ?? {
      satellite: getSatelliteForSector(legacySatelliteSelection.sector, date),
      sectorType: legacySatelliteSelection.sectorType,
      sector: legacySatelliteSelection.sector,
    };
  const satelliteSector =
    parseSatelliteSector(satelliteSectorParam) ?? legacySector;
  const initialSatelliteSector = formatSatelliteSector(legacySector);
  const hasMesoView = views.some(
    (view) => parseView(view).source.key === 'spc',
  );
  const hasBothSectorViews = hasMesoView && hasSatelliteView;
  const satelliteSelection = {
    ...legacySatelliteSelection,
    ...satelliteSector,
  };

  useEffect(() => {
    if (queryParams.has('param')) return;
    const params = new URLSearchParams(queryParams);
    let changed = false;
    const normalizedViews = params.getAll('view').map((view) => {
      const normalized = normalizeSatelliteView(view);
      if (normalized !== view) changed = true;
      return normalized;
    });
    if (changed) {
      params.delete('view');
      normalizedViews.forEach((view) => params.append('view', view));
    }
    if (
      !params.has('satsector') &&
      (firstSatelliteView || params.has('satSector'))
    ) {
      params.set('satsector', initialSatelliteSector);
      changed = true;
    }
    if (params.has('satSector')) {
      params.delete('satSector');
      changed = true;
    }
    if (changed) setQueryParams(params, { replace: true });
  }, [
    firstSatelliteView,
    initialSatelliteSector,
    queryParams,
    setQueryParams,
  ]);

  const setSharedSatelliteSector = (nextSector: SatelliteSector) => {
    const value = formatSatelliteSector(nextSector);
    if (
      nextSector.sectorType !== 'continental' ||
      nextSector.sector !== 'conus'
    ) {
      setToggleSatelliteSector(value);
    }
    setSatelliteSectorParam(value);
  };

  const onClickSatelliteImage = () => {
    if (
      satelliteSector.sectorType === 'continental' &&
      satelliteSector.sector === 'conus'
    ) {
      const previous =
        parseSatelliteSector(toggleSatelliteSector) ??
        parseLegacySatelliteSector(toggleSatelliteSector, date);
      setSharedSatelliteSector(
        previous &&
          (previous.sectorType !== 'continental' || previous.sector !== 'conus')
          ? previous
          : {
              satellite: getSatelliteForSector('central', date),
              sectorType: 'regional',
              sector: 'central',
            },
      );
    } else {
      setToggleSatelliteSector(formatSatelliteSector(satelliteSector));
      setSatelliteSectorParam(
        formatSatelliteSector({
          satellite: getSatelliteForSector('conus', date),
          sectorType: 'continental',
          sector: 'conus',
        }),
      );
    }
  };

  const onClickMesoanalysisImage = useCallback(() => {
    if (sectorNumber === continentalMesoSector) {
      setSectorQueryParam(
        String(
          toggleSector === continentalMesoSector
            ? defaultMesoSector
            : toggleSector,
        ),
      );
    } else {
      setSectorQueryParam(undefined);
    }
  }, [sectorNumber, setSectorQueryParam, toggleSector]);

  useEffect(() => {
    document.title = `${inputDateString ? (inputDateString.toLowerCase().endsWith('z') ? inputDateString : `${inputDateString}z`) : 'Current time'} | ${sectorName} | Mesoview`;
  }, [inputDateString, sectorName]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  return (
    <div
      style={{ maxWidth: 1000 }}
      tw="mx-auto dark:bg-gray-900 dark:text-white min-h-screen"
      onKeyDown={(e) => e.stopPropagation()}
    >
      {!!modal && (
        <div
          tw="flex justify-center items-center bg-[#0005] dark:bg-[#000a] fixed top-0 bottom-0 left-0 right-0 z-10"
          onClick={() => setModal(undefined)}
        >
          <div tw="max-h-screen overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {modal === 'calendar' ? (
              <Card tw="text-lg flex flex-col gap-4 w-full">
                <div tw="min-h-[340px]">
                  <Calendar
                    value={inputDate}
                    onChange={(date) => {
                      setInputDate(
                        date
                          ? Math.abs(date.getTime() - Date.now()) < 1000
                            ? undefined
                            : roundToNearestHour(
                                new Date(
                                  date.getTime() +
                                    3600000 * defaultHour -
                                    60000 * date.getTimezoneOffset(),
                                ),
                              )
                          : undefined,
                      );
                      setModal(undefined);
                    }}
                  />
                </div>
                <TimePlaceInput
                  date={date}
                  onApply={(selectedDate, selectedLocation) => {
                    const selectedSector = selectedLocation
                      ? getMesoSectorForLocation(selectedLocation.lat, selectedLocation.lon)
                      : undefined;
                    setQueryParams((current) => {
                      const params = new URLSearchParams(current);
                      if (selectedDate) params.set('time', formatDate(selectedDate));
                      if (selectedLocation) {
                        params.set('location', `${selectedLocation.lat},${selectedLocation.lon}`);
                        params.set('sector', String(selectedSector));
                      }
                      return params;
                    });
                    if (selectedDate) setHourOffset(0);
                    if (selectedSector !== undefined && selectedSector !== continentalMesoSector) {
                      setToggleSector(selectedSector);
                    }
                    setModal(undefined);
                  }}
                />
                <Button
                  onClick={() => {
                    setInputDate(undefined);
                    setModal(undefined);
                  }}
                >
                  Reset
                </Button>
                {/* <Button type="primary" onClick={() => setModal(undefined)}>
                  Done
                </Button> */}
              </Card>
            ) : modal === 'settings' ? (
              <Card tw="text-lg flex flex-col gap-4 w-full min-w-[350px]">
                {checkboxKeys.map((key) => (
                  <label key={key} tw="flex items-center justify-between">
                    <span>{checkboxLabels[key]}</span>
                    <input
                      type="checkbox"
                      checked={!!checkboxes[key]}
                      onChange={() => setCheckbox(key, !checkboxes[key])}
                    />
                  </label>
                ))}
                <label tw="flex items-center justify-between">
                  <span>Detailed soundings</span>
                  <input
                    type="checkbox"
                    checked={detailedSoundings}
                    onChange={(e) => setDetailedSoundings(e.target.checked)}
                  />
                </label>
                <label tw="flex items-center justify-between">
                  <span>Dark mode</span>
                  <input
                    type="checkbox"
                    checked={darkMode}
                    onChange={(e) => setDarkMode(e.target.checked)}
                  />
                </label>
                <label tw="flex items-center justify-between">
                  <span>Slider range (days):</span>
                  <NumberInput
                    min={1}
                    step={1}
                    defaultValue={sliderRange}
                    onChangeValue={setSliderRange}
                  />
                </label>
                <label tw="flex items-center justify-between">
                  <span>
                    Slider interval ({hasSatelliteView ? 'minutes' : 'hours'}):
                  </span>
                  <NumberInput
                    min={1}
                    step={1}
                    defaultValue={
                      hasSatelliteView ? sliderMinuteInterval : sliderInterval
                    }
                    onChangeValue={
                      hasSatelliteView
                        ? setSliderMinuteInterval
                        : setSliderInterval
                    }
                  />
                </label>
                <Button type="primary" onClick={() => setModal(undefined)}>
                  Done
                </Button>
              </Card>
            ) : null}
          </div>
        </div>
      )}
      {views.map((view, i) => (
        <View
          key={i}
          view={view}
          index={i}
          views={views}
          setViews={setViews}
          collapsed={!!collapsedViews[i]}
          setCollapsedViews={setCollapsedViews}
          darkMode={darkMode}
          date={date}
          sectorNumber={sectorNumber}
          sector={sector}
          layers={layers}
          radar={!!checkboxes['radar']}
          detailedSoundings={detailedSoundings}
          onClickImage={onClickMesoanalysisImage}
          satelliteSector={satelliteSector}
          onChangeSatelliteSector={setSharedSatelliteSector}
          onClickSatelliteImage={onClickSatelliteImage}
          location={location}
        />
      ))}
      <div tw="p-3 flex justify-between">
        <ViewDropdown
          label="Add parameter"
          anchor="top"
          onSelect={(view) => setViews([...views, view])}
        />
      </div>

      <div style={{ paddingBottom: 130 }}></div>
      <div
        tw="fixed bottom-0 rounded-t-lg w-full bg-[#fffe] dark:bg-gray-800"
        style={{ maxWidth: 1000 }}
      >
        <div tw="p-3">
          <div tw="flex items-center justify-between gap-x-3">
            <div
              onClick={() => setModal('calendar')}
              tw="inline-flex items-center gap-x-3 p-1 cursor-pointer"
            >
              <Button
                aria-label="Select date and time"
                onClick={() => setModal('calendar')}
              >
                <FaRegCalendarAlt />
              </Button>
              <button
                type="button"
                onClick={() => setModal('calendar')}
                tw="font-bold text-left text-lg select-none"
              >
                <code>
                  {formatDate(date, hasSatelliteView)}
                  {(hasSatelliteView ? minuteOffset >= -12 * 60 : nowOffset >= -12) && (
                    <span tw="ml-3 opacity-70 text-green-700 dark:text-green-400">
                      {relativeTime}
                    </span>
                  )}
                </code>
              </button>
            </div>
            {hourOffset ? (
              <Button onClick={() => setHourOffset(0)}>
                <FaUndoAlt />
              </Button>
            ) : (
              !!inputDateString && (
                <ButtonGroup>
                  <Button
                    onClick={(event) =>
                      setInputDate(
                        plusHours(inputDate, event.ctrlKey ? -6 : -1),
                      )
                    }
                  >
                    <FaAngleLeft />
                  </Button>
                  <Button
                    onClick={(event) =>
                      setInputDate(plusHours(inputDate, event.ctrlKey ? 6 : 1))
                    }
                  >
                    <FaAngleRight />
                  </Button>
                </ButtonGroup>
              )
            )}
          </div>
        </div>
        <Slider
          tw="flex-1"
          styles={{
            handle: {
              borderColor: darkMode ? '#e5e7eb' : '#222',
              boxShadow: 'none',
              // transform: 'scale(1.5)',
              width: 20,
              height: 20,
              borderWidth: 3,
              top: 3,
            },
            rail: {
              height: 6,
              backgroundColor: darkMode ? '#374151' : undefined,
            },
            track: {
              backgroundColor: darkMode ? '#e5e7eb' : '#222',
              height: 6,
            },
          }}
          value={hasSatelliteView ? Math.round(hourOffset * 60) : hourOffset}
          min={-12 * sliderRange * (hasSatelliteView ? 60 : 1)}
          max={12 * sliderRange * (hasSatelliteView ? 60 : 1)}
          step={hasSatelliteView ? sliderMinuteInterval : sliderInterval}
          startPoint={0}
          onChange={(value) =>
            setHourOffset((value as number) / (hasSatelliteView ? 60 : 1))
          }
        />
        <div tw="flex justify-between p-3">
          <div tw="flex items-center gap-x-4">
            {hasMesoView && (
              <Dropdown
                label={
                  <>
                    <FaGlobe tw="text-[#222] dark:text-gray-300" />{' '}
                    {hasBothSectorViews ? 'Meso' : sectorName}
                  </>
                }
                anchor="top"
              >
                {mesoSectors.map(([number, name], i) => (
                  <div
                    key={i}
                    onClick={() => {
                      setSectorQueryParam(String(number));
                      if (number !== continentalMesoSector) {
                        setToggleSector(number);
                      }
                    }}
                  >
                    {name}
                  </div>
                ))}
              </Dropdown>
            )}
            {hasSatelliteView && (
              <SatelliteControls
                date={date}
                selection={satelliteSelection}
                onChange={setSharedSatelliteSector}
                showProduct={false}
                sectorLabel={
                  hasBothSectorViews
                    ? 'Satellite'
                    : getSatelliteSectorLabel(satelliteSector.sector)
                }
                sectorAnchor="top"
              />
            )}
          </div>
          <ButtonGroup>
            {!!navigator.share && (
              <Button
                onClick={() =>
                  navigator.share({
                    title:
                      views.map((view) => parseView(view).name).join(', ') ||
                      'Mesoanalysis',
                    url: window.location.href,
                  })
                }
              >
                <FaShareAlt />
              </Button>
            )}
            <Button
              onClick={() =>
                setModal(modal !== 'settings' ? 'settings' : undefined)
              }
            >
              <FaGear />
            </Button>
          </ButtonGroup>
        </div>
      </div>
    </div>
  );
}
