import type { TFunction } from 'i18next'
import type { Quiz, QuizField } from '.'

const LB_PER_KG = 2.20462

/** Ranges the macros maths accepts. */
const LIMITS = {
  kcal: { min: 1000, max: 6000 },
  weightKg: { min: 30, max: 300 },
  weightLb: { min: Math.ceil(30 * LB_PER_KG), max: Math.floor(300 * LB_PER_KG) },
  proteinPerKg: { min: 0.8, max: 3.3 },
  fatPerKg: { min: 0.3, max: 2.5 },
  fatPct: { min: 15, max: 80 },
}

/** Protein in g per kg of body weight a day. */
const PROTEIN_PRESETS = { baseline: 1.2, active: 1.6, strength: 1.8, cutLifting: 2.2 } as const
/** Fat in g per kg of body weight a day. */
const FAT_KG_PRESETS = { lower: 0.7, balanced: 1, higher: 1.3 } as const
/** Diet styles: the share of calories from fat, in %. */
const FAT_PCT_PRESETS = { lowerFat: 20, balanced: 30, lowerCarb: 40, keto: 70 } as const

/** Three questions to a protein, fat and carbs split: the calorie goal, training, fat. */
export function macrosQuiz(t: TFunction): Quiz {
  return {
    title: t('quizzes.macros.title'),
    doneTo: '/track',
    initialAnswers: {
      unit: 'metric',
      protein: 'active',
      proteinPerKg: PROTEIN_PRESETS.active,
      fatBy: 'perKg',
      fatKg: 'balanced',
      fatPerKg: FAT_KG_PRESETS.balanced,
      fatPctPreset: 'balanced',
      fatPct: FAT_PCT_PRESETS.balanced,
    },
    questions: (answers) => {
      const metric = answers.unit !== 'imperial'

      const fat: QuizField[] =
        answers.fatBy === 'percent'
          ? [
              {
                id: 'fatPctPreset',
                kind: 'choice',
                label: t('quizzes.macros.fat.label'),
                hideLabel: true,
                options: [...(Object.keys(FAT_PCT_PRESETS) as (keyof typeof FAT_PCT_PRESETS)[]), 'custom' as const].map((id) => ({
                  value: id,
                  label: t(`quizzes.macros.fat.pctPresets.${id}.label`),
                  description: t(`quizzes.macros.fat.pctPresets.${id}.description`),
                  aside: id === 'custom' ? undefined : t('quizzes.macros.fat.pct', { value: FAT_PCT_PRESETS[id] }),
                })),
              },
              ...(answers.fatPctPreset === 'custom'
                ? [{ id: 'fatPct', kind: 'number', label: t('quizzes.macros.fat.customPct'), unit: '%', integer: true, ...LIMITS.fatPct } as const]
                : []),
            ]
          : [
              {
                id: 'fatKg',
                kind: 'choice',
                label: t('quizzes.macros.fat.label'),
                hideLabel: true,
                options: [...(Object.keys(FAT_KG_PRESETS) as (keyof typeof FAT_KG_PRESETS)[]), 'custom' as const].map((id) => ({
                  value: id,
                  label: t(`quizzes.macros.fat.kgPresets.${id}.label`),
                  description: t(`quizzes.macros.fat.kgPresets.${id}.description`),
                  aside: id === 'custom' ? undefined : t('quizzes.macros.perKg', { value: FAT_KG_PRESETS[id] }),
                })),
              },
              ...(answers.fatKg === 'custom'
                ? [{ id: 'fatPerKg', kind: 'number', label: t('quizzes.macros.fat.customKg'), unit: 'g/kg', ...LIMITS.fatPerKg } as const]
                : []),
            ]

      return [
        {
          id: 'calories',
          title: t('quizzes.macros.calories.title'),
          hint: t('quizzes.macros.calories.hint'),
          fields: [
            { id: 'kcal', kind: 'number', label: t('quizzes.macros.calories.kcal'), unit: t('quizzes.units.kcalPerDay'), integer: true, ...LIMITS.kcal },
            metric
              ? { id: 'weightKg', kind: 'number', label: t('quizzes.macros.calories.weight'), unit: t('quizzes.units.kg'), ...LIMITS.weightKg }
              : { id: 'weightLb', kind: 'number', label: t('quizzes.macros.calories.weight'), unit: t('quizzes.units.lb'), ...LIMITS.weightLb },
            {
              id: 'unit',
              kind: 'choice',
              look: 'segmented',
              label: t('quizzes.macros.calories.unit'),
              hideLabel: true,
              options: [
                { value: 'metric', label: t('quizzes.units.kg') },
                { value: 'imperial', label: t('quizzes.units.lb') },
              ],
            },
          ],
        },
        {
          id: 'training',
          title: t('quizzes.macros.training.title'),
          hint: t('quizzes.macros.training.hint'),
          fields: [
            {
              id: 'protein',
              kind: 'choice',
              label: t('quizzes.macros.training.label'),
              hideLabel: true,
              options: [...(Object.keys(PROTEIN_PRESETS) as (keyof typeof PROTEIN_PRESETS)[]), 'custom' as const].map((id) => ({
                value: id,
                label: t(`quizzes.macros.training.presets.${id}.label`),
                description: t(`quizzes.macros.training.presets.${id}.description`),
                aside: id === 'custom' ? undefined : t('quizzes.macros.perKg', { value: PROTEIN_PRESETS[id] }),
              })),
            },
            ...(answers.protein === 'custom'
              ? [{ id: 'proteinPerKg', kind: 'number', label: t('quizzes.macros.training.custom'), unit: 'g/kg', ...LIMITS.proteinPerKg } as const]
              : []),
          ],
        },
        {
          id: 'fat',
          title: t('quizzes.macros.fat.title'),
          hint: t('quizzes.macros.fat.hint'),
          fields: [
            {
              id: 'fatBy',
              kind: 'choice',
              look: 'segmented',
              label: t('quizzes.macros.fat.by.label'),
              hideLabel: true,
              options: [
                { value: 'perKg', label: t('quizzes.macros.fat.by.perKg') },
                { value: 'percent', label: t('quizzes.macros.fat.by.percent') },
              ],
            },
            ...fat,
          ],
        },
      ]
    },
    // TODO: compute the split and save it.
    save: async (answers) => {
      console.log('[quiz] macros answers', answers)
    },
  }
}
