import { useApiResource } from './useApiResource'

interface UseCategoriesResult {
  categories: string[]
}

/** Chips shown at most. */
const CATEGORY_LIMIT = 20

/** Loads the most common video categories from the API. */
export function useCategories(): UseCategoriesResult {
  const { data } = useApiResource<string[]>(`/videos/categories?limit=${CATEGORY_LIMIT}`)

  return { categories: data ?? [] }
}
