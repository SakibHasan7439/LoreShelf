import type { Shelf } from '@/types/shelf';

/** Built-in shelves that are filled automatically from a book's genre. */
export const genreShelfIds = [
  'fantasy',
  'fiction',
  'history',
  'philosophy',
  'science',
  'horror',
  'science-fiction',
  'mystery',
  'crime',
] as const;

export type GenreShelfId = (typeof genreShelfIds)[number];

export function isGenreShelfId(id: string): id is GenreShelfId {
  return (genreShelfIds as readonly string[]).includes(id);
}

/** Shelves shown on the home screen and used to filter the collection. */
export const shelves: readonly Shelf[] = [
  {
    id: 'fantasy',
    name: 'Fantasy',
    tagline: 'Maps & magic',
    glyph: 'castle',
    tint: ['#22352A', '#121B15'],
  },
  {
    id: 'fiction',
    name: 'Fiction',
    tagline: 'Lives imagined',
    glyph: 'feather',
    tint: ['#2B2A22', '#151510'],
  },
  {
    id: 'history',
    name: 'History',
    tagline: 'Ages past',
    glyph: 'landmark',
    tint: ['#2C2721', '#16120E'],
  },
  {
    id: 'philosophy',
    name: 'Philosophy',
    tagline: 'Questions that linger',
    glyph: 'scroll',
    tint: ['#232C2A', '#111715'],
  },
  {
    id: 'science',
    name: 'Science',
    tagline: 'Worlds explained',
    glyph: 'flask',
    tint: ['#202A31', '#10161A'],
  },
  {
    id: 'horror',
    name: 'Horror',
    tagline: 'Darkness awakens',
    glyph: 'ghost',
    tint: ['#2D2024', '#171013'],
  },
  {
    id: 'science-fiction',
    name: 'Science-Fiction',
    tagline: 'Tomorrow imagined',
    glyph: 'rocket',
    tint: ['#202538', '#10121D'],
  },
  {
    id: 'mystery',
    name: 'Mystery',
    tagline: 'Secrets untold',
    glyph: 'key',
    tint: ['#2B2920', '#161510'],
  },
  {
    id: 'crime',
    name: 'Crime',
    tagline: 'Clues and consequences',
    glyph: 'shield',
    tint: ['#302A24', '#17130F'],
  },
  {
    id: 'favorites',
    name: 'Favorites',
    tagline: 'Shelf of honour',
    glyph: 'star',
    tint: ['#33291B', '#18130C'],
  },
];

/** The selectable genre categories, in display order. */
export const genreShelves: readonly (Shelf & { id: GenreShelfId })[] = shelves.filter(
  (shelf): shelf is Shelf & { id: GenreShelfId } => isGenreShelfId(shelf.id),
);

export function findGenreShelf(value: string | null | undefined): (Shelf & { id: GenreShelfId }) | undefined {
  const key = value?.trim().toLocaleLowerCase();
  if (!key) return undefined;
  return genreShelves.find((shelf) => shelf.id === key || shelf.name.toLocaleLowerCase() === key);
}
