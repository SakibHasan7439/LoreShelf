import type { UpdateCatalogBookRequest } from '@/types/api';
import type { Book } from '@/types/book';

export interface CatalogBookEditDraft {
  title: string;
  authors: string;
  publisher: string;
  isbn: string;
  publicationDate: string;
  pageCount: string;
  description: string;
}

function authorNames(value: string): string[] {
  return value.split(/\r?\n/u).map((author) => author.trim()).filter(Boolean);
}

function normalizedIsbn(value: string): string {
  return value.replace(/[\s-]/gu, '').toUpperCase();
}

function isValidPublicationDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && !value.startsWith('0000-');
}

export function validateCatalogBookEdit(draft: CatalogBookEditDraft): string | undefined {
  if (!draft.title.trim()) return 'Title is required.';

  const authors = authorNames(draft.authors);
  if (authors.length === 0) return 'Add at least one author.';
  const authorKeys = authors.map((author) => author.toLocaleLowerCase());
  if (new Set(authorKeys).size !== authorKeys.length) return 'Each author should appear only once.';

  const isbn = normalizedIsbn(draft.isbn);
  if (isbn && !(/^\d{9}[\dX]$/u.test(isbn) || /^\d{13}$/u.test(isbn))) {
    return 'Enter a valid ISBN-10 or ISBN-13.';
  }

  const publication = draft.publicationDate.trim();
  if (
    publication &&
    !(/^\d{4}$/u.test(publication) && Number(publication) > 0) &&
    !isValidPublicationDate(publication)
  ) {
    return 'Enter a year (YYYY) or a valid date (YYYY-MM-DD).';
  }

  const pageCount = draft.pageCount.trim();
  if (pageCount && (!/^\d+$/u.test(pageCount) || !Number.isSafeInteger(Number(pageCount)) || Number(pageCount) < 1)) {
    return 'Page count must be a positive whole number.';
  }
}

export function buildCatalogBookUpdate(
  book: Book,
  draft: CatalogBookEditDraft,
): UpdateCatalogBookRequest {
  const updates: UpdateCatalogBookRequest = {};
  const title = draft.title.trim();
  const authors = authorNames(draft.authors);
  const originalAuthors = book.authors ?? (book.author ? [book.author] : []);

  if (title !== book.title) updates.title = title;
  if (authors.length !== originalAuthors.length || authors.some((author, index) => author !== originalAuthors[index])) {
    updates.authors = authors;
  }

  const publisher = draft.publisher.trim() || null;
  if (publisher !== (book.publisher ?? null)) updates.publisher = publisher;

  const isbn = normalizedIsbn(draft.isbn);
  const originalIsbn = normalizedIsbn(book.isbn13 ?? book.isbn10 ?? book.isbn ?? '');
  if (isbn !== originalIsbn) {
    updates.isbn10 = /^\d{9}[\dX]$/u.test(isbn) ? isbn : null;
    updates.isbn13 = /^\d{13}$/u.test(isbn) ? isbn : null;
  }

  const publication = draft.publicationDate.trim();
  const originalPublication = book.publicationDate ?? (book.publishedYear ? String(book.publishedYear) : '');
  if (publication !== originalPublication) {
    if (!publication) {
      updates.publishedDate = null;
      updates.publishedYear = null;
    } else if (/^\d{4}$/u.test(publication)) {
      updates.publishedDate = null;
      updates.publishedYear = Number(publication);
    } else {
      updates.publishedDate = publication;
      updates.publishedYear = Number(publication.slice(0, 4));
    }
  }

  const pageCount = draft.pageCount.trim();
  if (pageCount !== (book.pageCount === undefined ? '' : String(book.pageCount))) {
    updates.pageCount = pageCount ? Number(pageCount) : null;
  }

  const description = draft.description.trim() || null;
  if (description !== (book.description ?? null)) updates.description = description;

  return updates;
}
