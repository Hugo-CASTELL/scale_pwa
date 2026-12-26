import type { TFunction } from 'i18next'
import { FAT_KG_PRESETS, FAT_PCT_PRESETS, LIMITS, PACE_RATES, PROTEIN_PRESETS, type PlanData, type PlanMacros } from '@scale/shared'
import type { Quiz, QuizAnswers, QuizContext, QuizField } from '.'

type ProteinPreset = keyof typeof PROTEIN_PRESETS
type FatKgPreset = keyof typeof FAT_KG_PRESETS
type FatPctPreset = keyof typeof FAT_PCT_PRESETS

/** The preset with this value, or 'custom'. */
function presetOf<P extends string>(presets: Record<P, number>, value: number): P | 'custom' {
  return (Object.keys(presets) as P[]).find((id) => presets[id] === value) ?? 'custom'
}

/** Protein to start from without macros: more for lifters, most for lifters on a cut. */
function suggestedProtein(plan: PlanData): ProteinPreset {
  if (!plan.refine?.lifts) return 'active'
  return PACE_RATES[plan.pace] < 0 ? 'cutLifting' : 'strength'
}

/** The first answers: the plan's macros rules, else a suggestion and balanced fat. */
function initialAnswers(plan: PlanData): QuizAnswers {
  const protein = suggestedProtein(plan)
  const answers: QuizAnswers = {
    protein,
    proteinPerKg: PROTEIN_PRESETS[protein],
    fatBy: 'perKg',
    fatKg: 'balanced',
    fatPerKg: FAT_KG_PRESETS.balanced,
    fatPctPreset: 'balanced',
    fatPct: FAT_PCT_PRESETS.balanced,
  }
  const { macros } = plan
  if (!macros) return answers
  Object.assign(answers, { protein: presetOf(PROTEIN_PRESETS, macros.proteinPerKg), proteinPerKg: macros.proteinPerKg, fatBy: macros.fat.by })
  if (macros.fat.by === 'perKg') Object.assign(answers, { fatKg: presetOf(FAT_KG_PRESETS, macros.fat.value), fatPerKg: macros.fat.value })
  else Object.assign(answers, { fatPctPreset: presetOf(FAT_PCT_PRESETS, macros.fat.value), fatPct: macros.fat.value })
  return answers
}

/** Two questions to the rules of a protein, fat and carbs split: training, then fat. The calories come from the plan. */
export function macrosQuiz(t: TFunction, { plan }: QuizContext & { plan: PlanData }): Quiz {
  return {
    title: t('quizzes.macros.title'),
    intro: { title: t('quizzes.macros.intro.title'), body: t('quizzes.macros.intro.body') },
    initialAnswers: initialAnswers(plan),
    questions: (answers) => {
      const fat: QuizField[] =
        answers.fatBy === 'percent'
          ? [
              {
                id: 'fatPctPreset',
                kind: 'choice',
                label: t('quizzes.macros.fat.label'),
                hideLabel: true,
                options: [...(Object.keys(FAT_PCT_PRESETS) as FatPctPreset[]), 'custom' as const].map((id) => ({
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
                options: [...(Object.keys(FAT_KG_PRESETS) as FatKgPreset[]), 'custom' as const].map((id) => ({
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
          id: 'training',
          title: t('quizzes.macros.training.title'),
          hint: t('quizzes.macros.training.hint'),
          fields: [
            {
              id: 'protein',
              kind: 'choice',
              label: t('quizzes.macros.training.label'),
              hideLabel: true,
              options: [...(Object.keys(PROTEIN_PRESETS) as ProteinPreset[]), 'custom' as const].map((id) => ({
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
    // Only the macros rules change, as numbers: a preset's name could change, its value is the rule.
    toPlan: (answers) => {
      const proteinPerKg = answers.protein === 'custom' ? (answers.proteinPerKg as number) : PROTEIN_PRESETS[answers.protein as ProteinPreset]
      const fat: PlanMacros['fat'] =
        answers.fatBy === 'percent'
          ? { by: 'percent', value: answers.fatPctPreset === 'custom' ? (answers.fatPct as number) : FAT_PCT_PRESETS[answers.fatPctPreset as FatPctPreset] }
          : { by: 'perKg', value: answers.fatKg === 'custom' ? (answers.fatPerKg as number) : FAT_KG_PRESETS[answers.fatKg as FatKgPreset] }
      // Calories set by hand stay, split by the new rules; macros set by hand give way to them.
      const manual = plan.manual?.by === 'kcal' ? plan.manual : null
      return { ...plan, macros: { proteinPerKg, fat }, manual }
    },
  }
}
