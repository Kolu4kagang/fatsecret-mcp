// USDA FoodData Central (https://fdc.nal.usda.gov/api-guide): reference
// nutrient values per 100 g. Needs a free data.gov key in USDA_API_KEY.
// Response shapes follow the published API spec and are not yet verified
// against a live response.

const BASE_URL = "https://api.nal.usda.gov/fdc/v1";

// Generic (non-branded) datasets only: branded foods come from the diary.
const DATA_TYPES = ["Foundation", "SR Legacy", "Survey (FNDDS)"];

interface RawSearchResponse {
  foods?: { fdcId: number; description: string; dataType?: string }[];
}

interface RawFoodResponse {
  fdcId: number;
  description: string;
  dataType?: string;
  foodNutrients?: {
    nutrient?: { name?: string; unitName?: string };
    amount?: number;
  }[];
}

async function usdaRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiKey = process.env.USDA_API_KEY?.trim();
  if (!apiKey) throw new Error("USDA is not configured: set USDA_API_KEY.");

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      // Header rather than ?api_key= so the key never lands in a URL.
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("USDA request failed (network error or timeout).");
  }
  if (!response.ok) throw new Error(`USDA request failed: HTTP ${response.status}`);
  return (await response.json()) as T;
}

export async function searchUsdaFoods(query: string, maxResults = 10) {
  const data = await usdaRequest<RawSearchResponse>("/foods/search", {
    method: "POST",
    body: JSON.stringify({ query, dataType: DATA_TYPES, pageSize: maxResults }),
  });
  return {
    foods: (data.foods ?? []).map((f) => ({
      fdcId: f.fdcId,
      description: f.description,
      dataType: f.dataType ?? null,
    })),
  };
}

export async function getUsdaFood(fdcId: number) {
  const food = await usdaRequest<RawFoodResponse>(`/food/${fdcId}`);
  return {
    fdcId: food.fdcId,
    description: food.description,
    dataType: food.dataType ?? null,
    basis: "per 100 g",
    // Category headers come without an amount; skip them rather than report 0.
    nutrients: (food.foodNutrients ?? []).flatMap((n) =>
      n.nutrient?.name && typeof n.amount === "number"
        ? [{ name: n.nutrient.name, amount: n.amount, unit: n.nutrient.unitName ?? null }]
        : []
    ),
  };
}
