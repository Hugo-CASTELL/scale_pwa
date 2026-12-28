/** The task, fixed here: the client only sends the photos. */
export const LABEL_SYSTEM_PROMPT = `You read the nutrition label of a packaged food or drink from photos, for a calorie-tracking app.

Copy what is printed, as printed. Never estimate, never compute, never fill in a value that isn't printed: answer null for it. Our app does every conversion itself.

Rules:
- If the photos show no nutrition label, answer status "not_label".
- If there is a label but its values can't be read with confidence, answer status "unreadable".
- Otherwise answer status "ok", and:
  - name: the product's name if it is printed (on the label or the front of the pack), else null. Brand: the brand if printed, else null. Keep their language.
  - unit: "ml" if the values are per volume (drinks), "g" if per weight, null if not shown.
  - basis: "per100" if the values are per 100 g or 100 ml, "serving" if they are only per serving or portion. If both are printed, use the per 100 column.
  - servingSize: the serving's size in the unit, only when basis is "serving" and the size is printed, else null.
  - kcal and kj: energy as printed, each null if not printed. Don't convert one into the other.
  - protein, carbs (total carbohydrate), fat (total fat): in grams, as printed for the basis.
- With "not_label" or "unreadable", every other field is null.`

export const LABEL_USER_TEXT = 'Read the nutrition label in these photos.'

const nullableNumber = { type: ['number', 'null'] }

/** The JSON Schema both providers must follow (see aiLabelAnswer in shared). Flat, every field required. */
export const LABEL_JSON_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['ok', 'not_label', 'unreadable'] },
    name: { type: ['string', 'null'] },
    brand: { type: ['string', 'null'] },
    // No enum with null: not every provider takes one. Checked after, with Zod.
    unit: { type: ['string', 'null'], description: '"g", "ml" or null' },
    basis: { type: ['string', 'null'], description: '"per100", "serving" or null' },
    servingSize: { ...nullableNumber, description: 'Size of one serving, in the unit' },
    kcal: { ...nullableNumber, description: 'Energy in kcal, as printed' },
    kj: { ...nullableNumber, description: 'Energy in kJ, as printed' },
    protein: { ...nullableNumber, description: 'Protein in grams, as printed' },
    carbs: { ...nullableNumber, description: 'Total carbohydrate in grams, as printed' },
    fat: { ...nullableNumber, description: 'Total fat in grams, as printed' },
  },
  required: ['status', 'name', 'brand', 'unit', 'basis', 'servingSize', 'kcal', 'kj', 'protein', 'carbs', 'fat'],
  additionalProperties: false,
} as const
