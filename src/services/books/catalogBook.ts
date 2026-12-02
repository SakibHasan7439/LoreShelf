import { apiRequest } from '@/services/api/client';
import type { CatalogBook, UpdateCatalogBookRequest } from '@/types/api';

export function updateCatalogBook(
  bookId: string,
  updates: UpdateCatalogBookRequest,
): Promise<CatalogBook> {
  if (Object.keys(updates).length === 0) {
    throw new Error('At least one catalog field must be changed.');
  }

  return apiRequest<CatalogBook>(`/books/${encodeURIComponent(bookId)}`, {
    method: 'PATCH',
    authenticated: true,
    body: updates,
  });
}
