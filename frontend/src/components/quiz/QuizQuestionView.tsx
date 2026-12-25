import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Checkbox, CheckboxGroup, Label, Radio, RadioGroup } from 'react-aria-components'
import { inRange, type QuizAnswer, type QuizAnswers, type QuizField, type QuizOption, type QuizQuestion } from '../../lib/quizzes'
import { parseDecimal } from '../../lib/parseDecimal'
import Dot from '../Dot'
import TextInput from '../TextInput'

type QuizQuestionViewProps = {
  question: QuizQuestion
  answers: QuizAnswers
  /** `undefined` takes the answer away, as when a number field is emptied. */
  onChange: (fieldId: string, answer: QuizAnswer | undefined) => void
}

/** The question's title and hint, then its fields. */
export default function QuizQuestionView({ question, answers, onChange }: QuizQuestionViewProps) {
  const titleId = useId()
  const hintId = useId()
  // The first number field takes the focus, so the keyboard comes up right away.
  const firstNumberId = question.fields.find((field) => field.kind === 'number')?.id

  return (
    <div className="flex min-h-0 flex-col gap-5">
      <div className="flex shrink-0 flex-col gap-1">
        <h2 id={titleId} className="font-display text-2xl font-semibold tracking-[-0.03em] text-balance">
          {question.title}
          <Dot />
        </h2>
        {question.hint && (
          <p id={hintId} className="text-sm text-ink-2">
            {question.hint}
          </p>
        )}
      </div>
      {/* Only the fields scroll: the title and hint stay in sight. Padded so focus rings aren't clipped. */}
      <div className="-m-1 flex min-h-0 flex-col gap-4 overflow-y-auto p-1">
        {question.fields.map((field) => (
          <FieldView
            key={field.id}
            field={field}
            answer={answers[field.id]}
            onChange={(answer) => onChange(field.id, answer)}
            describedBy={question.hint ? hintId : undefined}
            autoFocus={field.id === firstNumberId}
          />
        ))}
      </div>
    </div>
  )
}

type FieldViewProps = {
  field: QuizField
  answer: QuizAnswer | undefined
  onChange: (answer: QuizAnswer | undefined) => void
  describedBy: string | undefined
  autoFocus: boolean
}

function FieldView({ field, answer, onChange, describedBy, autoFocus }: FieldViewProps) {
  const labelClass = field.hideLabel ? 'sr-only' : 'text-sm text-ink-2'

  switch (field.kind) {
    case 'choice':
      return field.look === 'segmented' ? (
        <Segmented field={field} answer={answer} onChange={onChange} labelClass={labelClass} />
      ) : (
        <RadioGroup
          aria-describedby={describedBy}
          value={typeof answer === 'string' ? answer : null}
          onChange={onChange}
          className="flex flex-col gap-2"
        >
          <Label className={labelClass}>{field.label}</Label>
          {field.options.map((option) => (
            <Radio key={option.value} value={option.value} className={optionClass}>
              {({ isSelected }) => <OptionContent option={option} selected={isSelected} round />}
            </Radio>
          ))}
        </RadioGroup>
      )
    case 'multi':
      return (
        <CheckboxGroup
          aria-describedby={describedBy}
          value={Array.isArray(answer) ? answer : []}
          onChange={onChange}
          className="flex flex-col gap-2"
        >
          <Label className={labelClass}>{field.label}</Label>
          {field.options.map((option) => (
            <Checkbox key={option.value} value={option.value} className={optionClass}>
              {({ isSelected }) => <OptionContent option={option} selected={isSelected} round={false} />}
            </Checkbox>
          ))}
        </CheckboxGroup>
      )
    case 'number':
      return (
        <NumberField
          field={field}
          answer={typeof answer === 'number' ? answer : undefined}
          onChange={onChange}
          labelClass={labelClass}
          describedBy={describedBy}
          autoFocus={autoFocus}
        />
      )
  }
}

const optionClass = [
  'flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-field px-3.5 py-2.5',
  'outline-none transition duration-150',
  'data-[hovered]:bg-line/40 data-[pressed]:scale-98',
  'data-[selected]:border-accent data-[selected]:bg-accent-soft',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
].join(' ')

/** Label and description, the aside figure, then the tick, filled once chosen. */
function OptionContent({ option, selected, round }: { option: QuizOption; selected: boolean; round: boolean }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{option.label}</span>
        {option.description && <span className="text-xs text-ink-2">{option.description}</span>}
      </span>
      {option.aside && <span className="shrink-0 text-sm text-ink-2 tabular-nums">{option.aside}</span>}
      <span
        aria-hidden
        className={`flex size-5 shrink-0 items-center justify-center border-2 transition duration-150 ${
          round ? 'rounded-full' : 'rounded-md'
        } ${selected ? 'border-accent bg-accent text-paper' : 'border-line'}`}
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </>
  )
}

type SegmentedProps = {
  field: Extract<QuizField, { kind: 'choice' }>
  answer: QuizAnswer | undefined
  onChange: (answer: string) => void
  labelClass: string
}

/** A short either/or as a pill switch, like the range picker of the weight chart. */
function Segmented({ field, answer, onChange, labelClass }: SegmentedProps) {
  return (
    <RadioGroup
      value={typeof answer === 'string' ? answer : null}
      onChange={onChange}
      orientation="horizontal"
      className="flex flex-col gap-1"
    >
      <Label className={labelClass}>{field.label}</Label>
      <div className="flex self-start rounded-full border border-line p-0.5">
        {field.options.map((option) => (
          <Radio
            key={option.value}
            value={option.value}
            className={[
              'cursor-pointer rounded-full px-3 py-0.5 text-sm text-ink-2 outline-none transition duration-150',
              'data-[hovered]:text-ink data-[selected]:bg-ink data-[selected]:font-semibold data-[selected]:text-paper',
              'data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent',
            ].join(' ')}
          >
            {option.label}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  )
}

/** Digits only, or digits then up to 2 decimals (a comma too: some keyboards only have that). */
const INTEGER_PATTERN = /^\d{0,6}$/
const DECIMAL_PATTERN = /^\d{0,5}([.,]\d{0,2})?$/

type NumberFieldProps = {
  field: Extract<QuizField, { kind: 'number' }>
  answer: number | undefined
  onChange: (answer: number | undefined) => void
  labelClass: string
  describedBy: string | undefined
  autoFocus: boolean
}

/**
 * A big number field, then its unit. Keeps the text as typed (a trailing "72," must stay) and
 * reports the number it reads as, or `undefined` when it reads as none.
 */
function NumberField({ field, answer, onChange, labelClass, describedBy, autoFocus }: NumberFieldProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const errorId = useId()
  const [text, setText] = useState(answer === undefined ? '' : String(answer))
  const value = parseDecimal(text)
  const outOfRange = value !== null && !inRange(field, value)

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className={labelClass}>
        {field.label}
      </label>
      <div className="flex items-center gap-3">
        <TextInput
          id={inputId}
          inputMode={field.integer ? 'numeric' : 'decimal'}
          autoFocus={autoFocus}
          aria-describedby={[describedBy, outOfRange ? errorId : undefined].filter(Boolean).join(' ') || undefined}
          aria-invalid={outOfRange || undefined}
          placeholder={field.placeholder}
          value={text}
          onChange={(e) => {
            const next = e.target.value
            if (!(field.integer ? INTEGER_PATTERN : DECIMAL_PATTERN).test(next)) return
            setText(next)
            onChange(parseDecimal(next) ?? undefined)
          }}
          className="tabular-nums"
        />
        {field.unit && <span className="shrink-0 text-sm text-ink-2">{field.unit}</span>}
      </div>
      {outOfRange ? (
        <p id={errorId} className="text-sm text-alert">
          {t('quiz.range', { min: field.min, max: field.max })}
        </p>
      ) : (
        field.hint && (
          <p aria-live="polite" className="text-sm text-ink-2">
            {field.hint}
          </p>
        )
      )}
    </div>
  )
}
