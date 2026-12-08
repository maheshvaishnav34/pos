import { apiGet, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { IngredientUnit, RecipeCostResponse } from '../types/inventory.types.js';

export interface SimpleMenuItem {
  id: string;
  name: string;
  shortCode: string | null;
  basePrice: string;
}

export const recipesApi = {
  listMenuItems: (businessId: string, search?: string) =>
    apiGet<PaginatedResult<SimpleMenuItem>>('/menu/items', {
      params: cleanQueryParams({ businessId, search, limit: 100 }),
    }),

  getRecipe: (businessId: string, menuItemId: string) =>
    apiGet<{ menuItemId: string; ingredients: unknown[] }>(
      `/businesses/${businessId}/ingredients/${menuItemId}/recipe`,
    ),

  setRecipe: (
    businessId: string,
    menuItemId: string,
    ingredients: Array<{
      ingredientId: string;
      quantity: number;
      unit: IngredientUnit;
      yieldPercent?: number;
      wastagePercent?: number;
      notes?: string;
    }>,
  ) => apiPost(`/businesses/${businessId}/ingredients/${menuItemId}/recipe`, { ingredients }),

  getRecipeCost: (businessId: string, menuItemId: string) =>
    apiGet<RecipeCostResponse>(`/businesses/${businessId}/ingredients/${menuItemId}/recipe/cost`),
};
