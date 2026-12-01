import {
  ChangeEvent,
  KeyboardEvent,
  RefObject,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { FaSearch } from 'react-icons/fa';
import 'twin.macro';
import { getSatelliteSectorLabel } from '../utils/satellite';

export interface SatelliteSectorSearchOption {
  sectorType: string;
  sectorTypeLabel: string;
  sector: string;
  groupLabel?: string;
}

export interface SatelliteSectorSearchProps {
  options: SatelliteSectorSearchOption[];
  inputRef: RefObject<HTMLInputElement>;
  onSelect: (sectorType: string, sector: string) => void;
  onClose: () => void;
}

export default function SatelliteSectorSearch({
  options,
  inputRef,
  onSelect,
  onClose,
}: SatelliteSectorSearchProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredOptions = useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return [];

    return options.filter(({ sectorTypeLabel, sector, groupLabel }) => {
      const searchText =
        `${getSatelliteSectorLabel(sector)} ${sector.replace(/_/g, ' ')} ${sectorTypeLabel} ${groupLabel || ''}`.toLowerCase();
      return tokens.every((token) => searchText.includes(token));
    });
  }, [options, searchQuery]);

  const selectOption = useCallback(
    (option: SatelliteSectorSearchOption) => {
      onSelect(option.sectorType, option.sector);
      onClose();
    },
    [onClose, onSelect],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') {
        event.stopPropagation();
      }
      if (event.key === 'Enter' && filteredOptions.length > 0) {
        event.preventDefault();
        selectOption(filteredOptions[0]);
      }
    },
    [filteredOptions, selectOption],
  );

  const handleSearchChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setSearchQuery(event.target.value);
    },
    [],
  );

  return (
    <div tw="w-full">
      <div tw="px-2 py-2 border-b dark:border-gray-600">
        <div tw="flex items-center gap-2 px-2 py-1 border rounded dark:bg-gray-700 dark:border-gray-500">
          <FaSearch tw="text-gray-400" />
          <input
            tw="flex-1 bg-transparent outline-none text-sm dark:text-white"
            type="text"
            role="textbox"
            aria-label="Search satellite sectors"
            placeholder="Search sectors..."
            value={searchQuery}
            onChange={handleSearchChange}
            onKeyDown={handleKeyDown}
            ref={inputRef}
          />
        </div>
      </div>

      {searchQuery.trim() && (
        <div tw="max-h-[300px] overflow-y-auto">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={`${option.sectorType}-${option.sector}`}
                type="button"
                tw="w-full text-left cursor-pointer px-4 py-2 select-none hover:bg-[#0001] dark:hover:bg-gray-700 dark:text-white [transition-duration: .1s]"
                onClick={() => selectOption(option)}
              >
                <div tw="font-medium">
                  {getSatelliteSectorLabel(option.sector)}
                </div>
                <div tw="text-xs text-gray-500 dark:text-gray-400">
                  {option.sectorTypeLabel}
                  {option.groupLabel ? ` · ${option.groupLabel}` : ''}
                </div>
              </button>
            ))
          ) : (
            <div tw="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">
              No sectors found
            </div>
          )}
        </div>
      )}
    </div>
  );
}
