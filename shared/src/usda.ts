import { z } from 'zod'

/** Null when the USDA has no value, which is not the same as 0. */
const amount = z.number().nullable()

/**
 * A raw ingredient from USDA FoodData Central: a row of the USDAFoods table, as sent
 * in JSON (dates are ISO strings). Nutrients are per 100 g of edible portion.
 */
export const usdaFood = z.object({
  fdcId: z.number().int(),
  ndbNumber: z.number().int().nullable(),
  description: z.string(),
  scientificName: z.string().nullable(),
  dataType: z.string(), // "Foundation" or "SR Legacy"
  category: z.string(),
  publicationDate: z.iso.datetime().nullable(),
  importedAt: z.iso.datetime(),

  // Energy (kcal) and macros (g, cholesterol in mg)
  kcal: amount,
  protein: amount,
  carbs: amount, // Includes fiber
  fat: amount,
  fiber: amount,
  sugars: amount,
  starch: amount,
  water: amount,
  ash: amount,
  saturatedFat: amount,
  monounsaturatedFat: amount,
  polyunsaturatedFat: amount,
  transFat: amount,
  cholesterol: amount,

  // Minerals (mg, selenium in µg)
  calcium: amount,
  iron: amount,
  magnesium: amount,
  phosphorus: amount,
  potassium: amount,
  sodium: amount,
  zinc: amount,
  copper: amount,
  manganese: amount,
  selenium: amount,

  // Vitamins (mg, or µg where noted)
  vitaminA: amount, // µg RAE
  vitaminC: amount,
  vitaminD: amount, // µg
  vitaminE: amount,
  vitaminK: amount, // µg
  vitaminB1: amount,
  vitaminB2: amount,
  vitaminB3: amount,
  vitaminB5: amount,
  vitaminB6: amount,
  vitaminB9: amount, // µg
  vitaminB12: amount, // µg
  choline: amount,
})
export type UsdaFood = z.infer<typeof usdaFood>

/**
 * A packaged product from the USDA Branded Foods dataset, found by barcode: a row of the
 * USDABrandedFoods table, as sent in JSON. Nutrients are per 100 g (or 100 ml).
 */
export const usdaBrandedFood = z.object({
  fdcId: z.number().int(),
  gtin: z.string(), // GTIN-14: the barcode left-padded with zeros to 14 digits
  description: z.string(),
  brandOwner: z.string().nullable(),
  brandName: z.string().nullable(),
  category: z.string().nullable(),
  servingSize: z.number().nullable(),
  servingSizeUnit: z.string().nullable(),
  publicationDate: z.iso.datetime().nullable(),
  importedAt: z.iso.datetime(),

  kcal: amount,
  protein: amount, // g
  carbs: amount, // g, includes fiber
  fat: amount, // g
  fiber: amount, // g
  sugars: amount, // g
  saturatedFat: amount, // g
  transFat: amount, // g
  cholesterol: amount, // mg
  sodium: amount, // mg
})
export type UsdaBrandedFood = z.infer<typeof usdaBrandedFood>

/** A barcode as scanned: EAN-8, UPC-A, EAN-13 or GTIN-14. */
export const barcode = z.string().regex(/^\d{8,14}$/)

/**
 * The same barcode is written with more or fewer leading zeros (UPC-A has 12 digits, its
 * EAN-13 one more 0), so USDABrandedFoods keeps them all as GTIN-14.
 */
export function toGtin14(code: string): string {
  return code.replace(/^0+/, '').padStart(14, '0')
}
