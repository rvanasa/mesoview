import React, { createContext, useContext, useEffect } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { normalizeSatelliteView } from '../utils/source';

type FavoritesContextValue = {
  favorites: string[];
  setFavorites: React.Dispatch<React.SetStateAction<string[]>>;
  toggleFavorite: (view: string) => void;
  isFavorite: (view: string) => boolean;
};

const FavoritesContext = createContext<FavoritesContextValue | undefined>(
  undefined,
);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [favorites, setFavorites] = useLocalStorage<string[]>(
    'mesoview.favorites',
    [],
  );

  useEffect(() => {
    const normalized = Array.from(new Set(favorites.map(normalizeSatelliteView)));
    if (
      normalized.length !== favorites.length ||
      normalized.some((favorite, index) => favorite !== favorites[index])
    ) {
      setFavorites(normalized);
    }
  }, [favorites, setFavorites]);

  const toggleFavorite = (view: string) =>
    setFavorites((prev) =>
      prev.includes(view) ? prev.filter((v) => v !== view) : [...prev, view],
    );

  const isFavorite = (view: string) => favorites.includes(view);

  return (
    <FavoritesContext.Provider
      value={{ favorites, setFavorites, toggleFavorite, isFavorite }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites() must be called within FavoritesProvider');
  return ctx;
}
