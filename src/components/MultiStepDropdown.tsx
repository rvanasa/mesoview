import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { ReactNode, RefObject, useEffect, useRef, useState } from 'react';
import { FaCaretDown, FaCaretUp, FaChevronLeft } from 'react-icons/fa';
import 'twin.macro';

function FocusSearchInput({
  open,
  shouldShowSearch,
  inputRef,
}: {
  open: boolean;
  shouldShowSearch: boolean;
  inputRef: RefObject<HTMLInputElement>;
}) {
  useEffect(() => {
    if (open && shouldShowSearch && window.innerWidth >= 640) {
      inputRef.current?.focus();
    }
  }, [inputRef, open, shouldShowSearch]);

  return null;
}

export interface MultiStepItem {
  id?: string;
  label: string;
  // Optional icon to show next to the label
  icon?: ReactNode;
  // If submenu is provided, clicking navigates to that submenu
  submenu?: MultiStepItem[];
  // If onClick is provided, clicking triggers the action and closes menu
  onClick?: () => void;
  // Render as a non-interactive header inside the menu
  isHeader?: boolean;
}

export interface MultiStepDropdownProps {
  label: ReactNode;
  anchor: 'top' | 'bottom';
  items: MultiStepItem[];
  // Optional initial path (array of indices) to start at a specific submenu
  initialPath?: number[];
  // Optional search component to render at the top of the menu
  searchComponent?: (
    close: () => void,
    inputRef: RefObject<HTMLInputElement>,
  ) => ReactNode;
  // Optional path where search component should be shown (e.g., [0] for first submenu)
  searchAtPath?: number[];
}

export default function MultiStepDropdown({
  label,
  anchor,
  items,
  initialPath = [],
  searchComponent,
  searchAtPath,
}: MultiStepDropdownProps) {
  const [path, setPath] = useState<number[]>(initialPath);
  const initialPathRef = useRef(initialPath);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Update path when initialPath changes (when switching between different views)
  useEffect(() => {
    initialPathRef.current = initialPath;
  }, [initialPath]);

  // Navigate to the current menu level based on path
  const getCurrentItems = (): MultiStepItem[] => {
    let current = items;
    for (const index of path) {
      if (current[index]?.submenu) {
        current = current[index].submenu!;
      } else {
        // Invalid path, reset to root
        setPath([]);
        return items;
      }
    }
    return current;
  };

  const currentItems = getCurrentItems();
  const isAtRoot = path.length === 0;

  // Check if we should show search at current path
  const shouldShowSearch =
    searchComponent &&
    searchAtPath &&
    searchAtPath.length === path.length &&
    searchAtPath.every((val, idx) => val === path[idx]);

  const handleItemClick = (item: MultiStepItem, index: number) => {
    if (item.submenu) {
      // Navigate into submenu
      setPath([...path, index]);
    } else if (item.onClick) {
      // Execute action
      item.onClick();
      // Reset to initial path for next open
      setPath(initialPath);
    }
  };

  const handleBack = () => {
    setPath(path.slice(0, -1));
  };

  const handleMenuOpen = () => {
    // Reset to initial path when menu opens
    setPath(initialPathRef.current);
  };

  return (
    <Menu>
      {({ close, open }) => (
        <>
          <MenuButton tw="flex items-center gap-2" onClick={handleMenuOpen}>
            {label}
            {anchor === 'top' ? <FaCaretUp /> : <FaCaretDown />}
          </MenuButton>
          <MenuItems
            tw="border-2 rounded-xl bg-[#fffe] dark:bg-gray-800 dark:border-gray-600"
            anchor={anchor}
            onFocus={(event) => {
              if (
                event.target === event.currentTarget &&
                shouldShowSearch &&
                window.innerWidth >= 640
              ) {
                searchInputRef.current?.focus();
              }
            }}
          >
            {!isAtRoot && (
              <MenuItem
                as="div"
                tw="cursor-pointer px-4 py-2 select-none hover:bg-[#0001] dark:hover:bg-gray-700 dark:text-white [transition-duration: .1s] flex items-center gap-2 border-b dark:border-gray-600"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleBack();
                }}
              >
                <FaChevronLeft />
                Back
              </MenuItem>
            )}
            {shouldShowSearch && (
              <div>{searchComponent(close, searchInputRef)}</div>
            )}
            {currentItems.map((item, i) =>
              item.isHeader ? (
                <div
                  key={`header-${i}`}
                  tw="px-4 py-2 select-none text-sm font-semibold text-gray-400 dark:text-gray-500"
                >
                  {item.label}
                </div>
              ) : (
                <MenuItem
                  key={i}
                  as="div"
                  tw="cursor-pointer px-4 py-2 select-none hover:bg-[#0001] dark:hover:bg-gray-700 dark:text-white [transition-duration: .1s]"
                  onClick={(e) => {
                    if (item.submenu) {
                      // Prevent menu from closing when navigating to submenu
                      e.preventDefault();
                      e.stopPropagation();
                    }
                    handleItemClick(item, i);
                    // Only close if it's an action item (not a submenu)
                    if (!item.submenu) {
                      close();
                    }
                  }}
                >
                  <div tw="flex items-center gap-3">
                    {item.icon ? (
                      <span tw="w-4 h-4 flex items-center justify-center text-gray-400 dark:text-gray-500">
                        {item.icon}
                      </span>
                    ) : null}
                    <span>{item.label}</span>
                  </div>
                </MenuItem>
              ),
            )}
          </MenuItems>
          <FocusSearchInput
            open={open}
            shouldShowSearch={!!shouldShowSearch}
            inputRef={searchInputRef}
          />
        </>
      )}
    </Menu>
  );
}
