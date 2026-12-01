import { useEffect, useRef, useState } from 'react';
import { FaArrowRight, FaSpinner } from 'react-icons/fa';
import { createNominatimGeocoder, parse } from 'timeplace';
import 'twin.macro';
import { formatDate, roundToNearestHour } from '../utils/date';
import { LatLon } from '../utils/location';

const geocode = createNominatimGeocoder();

export default function TimePlaceInput({
  date,
  onApply,
}: {
  date: Date;
  onApply: (date: Date | undefined, location: LatLon | undefined) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError('');
    try {
      let unresolvedPlace = false;
      const result = await parse(value, {
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        geocoder: async (query) => {
          const place = await geocode(query);
          unresolvedPlace = !place;
          return place;
        },
      });
      if (!active.current) return;
      if (unresolvedPlace) {
        throw new Error('Location not found or lookup failed. Try coordinates or a more specific name.');
      }
      if (!result.time && !result.place) {
        throw new Error('Enter a date, a location, or both.');
      }
      const date = result.time
        ? result.time.kind === 'datetime'
          ? roundToNearestHour(result.time.instant)
          : new Date(Date.UTC(result.time.year, result.time.month - 1, result.time.day, 23))
        : undefined;
      onApply(date, result.place ?? undefined);
    } catch (error) {
      if (active.current) {
        setError(error instanceof Error ? error.message : 'Unable to parse the input.');
      }
    } finally {
      if (active.current) setPending(false);
    }
  }

  return (
    <form onSubmit={submit} tw="flex flex-col gap-2">
      <div tw="flex items-stretch">
        <input
          aria-label="Custom time"
          autoFocus={window.innerWidth >= 640}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={formatDate(date)}
          disabled={pending}
          tw="min-w-0 flex-1 rounded-l-lg border border-gray-200 dark:border-gray-600 bg-transparent px-3 py-2 text-base outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          aria-label={pending ? 'Looking up location' : 'Apply custom time'}
          aria-busy={pending}
          disabled={pending || !value.trim()}
          tw="rounded-r-lg border border-l-0 border-gray-200 dark:border-gray-600 px-4 text-lg shadow-sm hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent"
        >
          {pending ? <FaSpinner tw="animate-spin" /> : <FaArrowRight />}
        </button>
      </div>
      {error && <p role="alert" tw="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </form>
  );
}
