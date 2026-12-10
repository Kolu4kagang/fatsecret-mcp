import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { searchUsdaFoods, getUsdaFood } from "./usda";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV, USDA_API_KEY: "secret-key" };
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...ORIGINAL_ENV };
});

const reply = (body: unknown, status = 200) => {
  const mock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
};

describe("USDA FoodData Central", () => {
  it("searches generic datasets with the key in a header, not the URL", async () => {
    const mock = reply({ foods: [{ fdcId: 1, description: "Egg, boiled", dataType: "SR Legacy" }] });
    expect(await searchUsdaFoods("boiled egg", 5)).toEqual({
      foods: [{ fdcId: 1, description: "Egg, boiled", dataType: "SR Legacy" }],
    });
    const [url, init] = mock.mock.calls[0];
    expect(url).toBe("https://api.nal.usda.gov/fdc/v1/foods/search");
    expect((init!.headers as Record<string, string>)["X-Api-Key"]).toBe("secret-key");
    expect(JSON.parse(init!.body as string)).toMatchObject({ query: "boiled egg", pageSize: 5 });
  });

  it("returns nutrients per 100 g and skips entries without an amount", async () => {
    reply({
      fdcId: 1,
      description: "Egg, boiled",
      foodNutrients: [
        { nutrient: { name: "Proximates" } },
        { nutrient: { name: "Cholesterol", unitName: "mg" }, amount: 373 },
      ],
    });
    expect((await getUsdaFood(1)).nutrients).toEqual([{ name: "Cholesterol", amount: 373, unit: "mg" }]);
  });

  it("explains a missing key and reports HTTP errors", async () => {
    reply({}, 429);
    await expect(getUsdaFood(1)).rejects.toThrow("HTTP 429");
    delete process.env.USDA_API_KEY;
    await expect(getUsdaFood(1)).rejects.toThrow("set USDA_API_KEY");
  });
});
