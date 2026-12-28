import type { AiImage, AiLabelOutput, FoodInput, PlausibilityProblem, SaveFoodOutput, ScaleFood } from '@scale/shared'
import { aiRequest, networkError, type AiResult } from './aiRequest'
import { api } from './api'
import type { Food } from './openFoodFacts'

const LABEL_PREFIX = 'label:'

/** The nutrition label in the photos, read by the AI on our server, per 100. Needs the network. */
export function readLabel(images: AiImage[], signal?: AbortSignal): Promise<AiResult<AiLabelOutput>> {
  return aiRequest(api.ai.label.$post({ json: { images } }, { init: { signal } }), signal)
}

export type SaveError =
  | { kind: 'offline' | 'consent_required' | 'failed' }
  | { kind: 'implausible'; problems: PlausibilityProblem[] }

/** Saves the confirmed values in the Scale database: private, or public when asked and allowed. */
export async function saveFood(input: FoodInput): Promise<{ ok: true; saved: SaveFoodOutput } | { ok: false; error: SaveError }> {
  try {
    const res = await api.foods.$post({ json: input })
    if (res.ok) return { ok: true, saved: await res.json() }
    if (res.status === 403) return { ok: false, error: { kind: 'consent_required' } }
    if (res.status === 400) {
      const body = (await res.json()) as { error?: string; problems?: PlausibilityProblem[] }
      if (body.error === 'implausible' && body.problems) return { ok: false, error: { kind: 'implausible', problems: body.problems } }
    }
    return { ok: false, error: { kind: 'failed' } }
  } catch (error) {
    return { ok: false, error: { kind: networkError(error) } }
  }
}

/**
 * A Scale food as a Food. `code` is the barcode as scanned, so recents and the food log find
 * it like any product; read without a barcode, it gets `label:<uuid>`.
 */
export function scaleFoodToFood(food: ScaleFood, code: string | null): Food {
  return {
    code: code ?? `${LABEL_PREFIX}${crypto.randomUUID()}`,
    name: food.name,
    brand: food.brand ?? undefined,
    kcal: food.kcal,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
  }
}
