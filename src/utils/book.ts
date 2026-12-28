import { findGenreShelf, isGenreShelfId } from '@/data/shelves';
import type { Book, ShelfId } from '@/types/book';

/** Reading completion between 0 and 1. Completed books are always full. */
export function getReadingProgress(book: Book): number {
  if (book.readingStatus === 'completed') {
    return 1;
  }
  if (!book.currentPage || !book.pageCount) {
    return 0;
  }
  return Math.min(1, Math.max(0, book.currentPage / book.pageCount));
}

/** Favourites are a virtual shelf derived from the `isFavorite` flag. */
export function isBookOnShelf(book: Book, shelfId: ShelfId): boolean {
  return shelfId === 'favorites' ? book.isFavorite : book.shelves.includes(shelfId);
}

/** Built-in shelves that are filled automatically instead of by hand. */
export function isBuiltInShelf(shelfId: ShelfId): boolean {
  return shelfId === 'favorites' || isGenreShelfId(shelfId);
}

/** Genre categories derived from a stored genre value. */
export function shelvesForGenre(genre: string | null | undefined): ShelfId[] {
  const shelf = findGenreShelf(genre);
  return shelf ? [shelf.id] : [];
}

/** Assigns a single genre shelf without duplicating categories or touching custom shelves. */
export function withGenreShelf(shelfIds: readonly ShelfId[], genre: ShelfId | undefined): ShelfId[] {
  const customShelves = shelfIds.filter((id) => !isGenreShelfId(id));
  if (!genre || !isGenreShelfId(genre)) {
    return [...new Set([...shelfIds.filter(isGenreShelfId), ...customShelves])];
  }
  return [...new Set([genre, ...customShelves])];
}

export function countBooksOnShelf(books: readonly Book[], shelfId: ShelfId): number {
  return books.filter((book) => isBookOnShelf(book, shelfId)).length;
}

export function sortByAddedAtDesc(books: readonly Book[]): Book[] {
  return [...books].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}
