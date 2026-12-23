/** A number typed by the user, with a dot or a comma (some keyboards only have that). Null if empty or invalid. */
export function parseDecimal(text: string): number | null {
  if (text.trim() === '') return null
  const number = Number(text.replace(',', '.'))
  return Number.isNaN(number) ? null : number
}
