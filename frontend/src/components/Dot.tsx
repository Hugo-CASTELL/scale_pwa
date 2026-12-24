/**
 * The accent full stop that ends titles: "Today." Hidden from screen readers, which would
 * otherwise read it as part of the title.
 */
export default function Dot() {
  return (
    <span aria-hidden className="text-accent">
      .
    </span>
  )
}
