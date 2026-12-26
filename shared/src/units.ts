export const LB_PER_KG = 2.2046226218
export const CM_PER_IN = 2.54

export const lbToKg = (lb: number) => lb / LB_PER_KG
export const kgToLb = (kg: number) => kg * LB_PER_KG
export const ftInToCm = (ft: number, inch: number) => (ft * 12 + inch) * CM_PER_IN

/** Whole inches. 5 ft 11.6 in rounds to 6 ft 0 in, never to 5 ft 12 in. */
export function cmToFtIn(cm: number): { ft: number; inch: number } {
  const totalIn = Math.round(cm / CM_PER_IN)
  return { ft: Math.floor(totalIn / 12), inch: totalIn % 12 }
}
