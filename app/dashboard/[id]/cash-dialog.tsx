'use client'

import { useId, useState, useTransition } from 'react'
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine } from 'lucide-react'
import { useMoney } from '@/app/components/money'
import { dialogPanel, errorText, field, fieldLabel, outlineButton, primaryButton } from '@/app/components/styles'
import { useToast } from '@/app/components/toast'
import { convertCash, moveMoney } from '@/app/dashboard/actions'
import { currencyName, inOwn, useRate, type CashLine } from '@/app/dashboard/[id]/cash-choice'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { CURRENCIES } from '@/lib/currency'
import { formatDate } from '@/lib/format'
import { PURPOSE_MAX, cleanPurpose } from '@/lib/history'
import { cashCovers } from '@/lib/portfolio'

/** The two buttons on the Cash card. */
export const cashButton =
  'inline-flex items-center gap-1.5 rounded-full border border-black/[.12] px-3.5 py-1.5 text-sm font-medium text-black transition-colors hover:border-black/40 hover:bg-black/[.03] dark:border-white/[.18] dark:text-zinc-50 dark:hover:border-white/50 dark:hover:bg-white/[.05]'

/** What a cash form starts with when the assistant set it up from the owner's message. */
export interface CashInitial {
  currency?: string
  amount?: number
  date?: string
  /** Where money added came from, or what money taken out is for. */
  purpose?: string
}

/** Quick picks for the note on cash. Anything else can be typed. */
const PURPOSE_IDEAS = {
  in: ['Salary', 'Savings', 'Bonus', 'Dividend', 'Interest', 'Sale proceeds', 'Gift', 'Refund'],
  out: ['Bills', 'Rent', 'School fees', 'Holiday', 'Emergency', 'Big purchase', 'Gift', 'Moved to another account'],
}

const PURPOSE_WORDS = {
  in: {
    label: 'Where is it from?',
    placeholder: 'e.g. March salary, or savings from DBS',
    help: 'Shown in the cash history, so you can see later where this money came from.',
  },
  out: {
    label: 'What is it for?',
    placeholder: 'e.g. School fees for next term',
    help: 'Shown in the cash history, so you can see later why it was taken out.',
  },
}

/**
 * The optional note on cash, with quick picks: "Where is it from?" for money
 * added, "What is it for?" for money taken out. Used in the cash forms and
 * when editing the note later.
 */
export function PurposeField({
  id,
  direction,
  value,
  onChange,
}: {
  id: string
  direction: 'in' | 'out'
  value: string
  onChange: (value: string) => void
}) {
  const words = PURPOSE_WORDS[direction]
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={fieldLabel}>
        {words.label} <span className="font-normal text-zinc-500 dark:text-zinc-400">(optional)</span>
      </label>
      <input
        id={id}
        type="text"
        maxLength={PURPOSE_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={words.placeholder}
        autoComplete="off"
        className={field}
      />
      <div className="flex flex-wrap gap-1.5" aria-label="Quick picks">
        {PURPOSE_IDEAS[direction].map((idea) => {
          const chosen = cleanPurpose(value).toLowerCase() === idea.toLowerCase()
          return (
            <button
              key={idea}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(chosen ? '' : idea)}
              className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                chosen
                  ? 'border-mint-600 bg-mint-600/10 text-mint-700 dark:border-mint-400 dark:bg-mint-400/15 dark:text-mint-300'
                  : 'border-black/[.12] text-zinc-600 hover:border-black/40 hover:bg-black/[.03] dark:border-white/[.18] dark:text-zinc-300 dark:hover:border-white/50 dark:hover:bg-white/[.05]'
              }`}
            >
              {idea}
            </button>
          )
        })}
      </div>
      <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">{words.help}</p>
    </div>
  )
}

/**
 * Puts money into the portfolio's cash, or takes it out, in any currency and
 * on a date. Kept in the cash line's history as a deposit or a withdrawal.
 * Used in its dialog and in the assistant's chat, where it starts from what
 * the owner said and spells out what will be recorded above Confirm.
 */
export function CashForm({
  portfolioId,
  direction,
  cashLines,
  today,
  initial,
  onDone,
  onCancel,
  mode = 'dialog',
}: {
  portfolioId: string
  direction: 'in' | 'out'
  cashLines: CashLine[]
  today: string
  initial?: CashInitial
  onDone: (done: { toast: string; record: string; note?: string }) => void
  /** Chat only: the dialog has its own Cancel. */
  onCancel?: () => void
  mode?: 'dialog' | 'chat'
}) {
  const adding = direction === 'in'
  const chat = mode === 'chat'
  const money = useMoney()
  const display = money.wanted || money.code
  const uid = useId()
  const funded = cashLines.filter((l) => l.amount > 0)
  const fallback = adding ? display : (funded.find((l) => l.currency === display) ?? funded[0])?.currency ?? display
  // Taking money out is only offered from a line that has some.
  const startCurrency =
    initial?.currency && (adding || funded.some((l) => l.currency === initial.currency)) ? initial.currency : fallback
  const [currency, setCurrency] = useState(startCurrency)
  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : '')
  const [date, setDate] = useState(initial?.date ?? today)
  const [purpose, setPurpose] = useState(initial?.purpose ?? '')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const line = cashLines.find((l) => l.currency === currency)
  const value = Number(amount)
  const valid = value > 0 && Number.isFinite(value)
  const tooMuch = !adding && valid && !cashCovers(line?.amount ?? 0, value)
  const after = valid ? (line?.amount ?? 0) + (adding ? value : -value) : null

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    startTransition(async () => {
      const why = cleanPurpose(purpose)
      const result = await moveMoney(portfolioId, direction, currency, amount, date, why)
      if (!result.ok) return setError(result.error)
      const said = `${inOwn(value, currency)} ${adding ? 'added to' : 'taken out of'} ${currencyName(currency)} cash`
      const kept = why && !result.note ? ` ${adding ? 'From' : 'For'}: ${why}.` : ''
      startTransition(() => onDone({ toast: said, record: `${said}, on ${formatDate(date)}.${kept}`, note: result.note }))
    })
  }

  if (!adding && funded.length === 0) {
    return chat ? (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">This portfolio has no cash to take out.</p>
        <button type="button" onClick={onCancel} className={`${outlineButton} self-start`}>
          Close
        </button>
      </div>
    ) : null
  }

  return (
        <form onSubmit={onSubmit} className={`rise-in flex flex-col gap-5 ${chat ? '' : 'mt-6'}`}>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${uid}-currency`} className={fieldLabel}>
              {adding ? 'Currency' : 'From'}
            </label>
            <select id={`${uid}-currency`} value={currency} onChange={(e) => setCurrency(e.target.value)} className={field}>
              {adding
                ? CURRENCIES.map((c) => {
                    const held = cashLines.find((l) => l.currency === c.code)
                    return (
                      <option key={c.code} value={c.code}>
                        {c.name}
                        {held ? ` (${inOwn(held.amount, c.code)} held)` : ''}
                      </option>
                    )
                  })
                : funded.map((l) => (
                    <option key={l.currency} value={l.currency}>
                      {currencyName(l.currency)} cash ({inOwn(l.amount, l.currency)})
                    </option>
                  ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${uid}-amount`} className={fieldLabel}>
              Amount in {currency}
            </label>
            <input
              id={`${uid}-amount`}
              type="number"
              inputMode="decimal"
              min="0.01"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1000"
              className={field}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${uid}-date`} className={fieldLabel}>
              Date
            </label>
            <input
              id={`${uid}-date`}
              type="date"
              required
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </div>

          <PurposeField id={`${uid}-purpose`} direction={direction} value={purpose} onChange={setPurpose} />

          {valid && (
            <div aria-live="polite" className="rise-in rounded-2xl bg-zinc-100 px-4 py-3 text-sm dark:bg-white/[.05]">
              {tooMuch ? (
                <p className={errorText}>
                  This portfolio has {inOwn(line?.amount ?? 0, currency)} in {currencyName(currency)} cash. Take out less.
                </p>
              ) : (
                <p className="text-zinc-700 dark:text-zinc-300">
                  {currencyName(currency)} cash afterwards:{' '}
                  <span className="font-semibold tabular-nums text-black dark:text-zinc-50">{inOwn(Math.max(0, after ?? 0), currency)}</span>
                </p>
              )}
            </div>
          )}

          {chat && valid && !tooMuch && (
            <p data-testid="action-summary" className="rise-in rounded-2xl border border-mint-600/30 bg-mint-600/[.06] px-4 py-3 text-sm leading-6 text-black dark:border-mint-400/30 dark:bg-mint-400/[.08] dark:text-zinc-50">
              {adding ? 'Add' : 'Take'} {inOwn(value, currency)} {adding ? 'to' : 'out of'} {currencyName(currency)} cash
              {date === today ? ', today' : `, on ${formatDate(date)}`}.
              {cleanPurpose(purpose) ? ` ${adding ? 'From' : 'For'}: ${cleanPurpose(purpose)}.` : ''}
            </p>
          )}

          {error && (
            <p role="alert" className={errorText}>
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {chat ? (
              <button type="button" onClick={onCancel} disabled={pending} className={outlineButton}>
                Cancel
              </button>
            ) : (
              <DialogClose className={outlineButton}>Cancel</DialogClose>
            )}
            <button type="submit" disabled={pending || !valid || tooMuch} className={primaryButton}>
              {pending ? 'Saving…' : chat ? 'Confirm' : adding ? 'Add money' : 'Take it out'}
            </button>
          </div>
        </form>
  )
}

/** The Add money or Take money out button on the Cash card, and its dialog. */
export default function CashDialog({
  portfolioId,
  direction,
  cashLines,
  today,
}: {
  portfolioId: string
  direction: 'in' | 'out'
  cashLines: CashLine[]
  today: string
}) {
  const adding = direction === 'in'
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const Icon = adding ? ArrowDownToLine : ArrowUpFromLine
  if (!adding && !cashLines.some((l) => l.amount > 0)) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={cashButton}>
        <Icon className="h-4 w-4" aria-hidden="true" />
        {adding ? 'Add money' : 'Take money out'}
      </DialogTrigger>
      <DialogContent className={dialogPanel}>
        <DialogTitle className="text-2xl text-black dark:text-zinc-50">{adding ? 'Add money' : 'Take money out'}</DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          {adding
            ? 'Record money put into this portfolio: savings, a top-up, a dividend paid in cash.'
            : 'Record money taken out of this portfolio and not invested elsewhere in it.'}
        </DialogDescription>
        <CashForm
          portfolioId={portfolioId}
          direction={direction}
          cashLines={cashLines}
          today={today}
          onDone={(done) => {
            setOpen(false)
            toast(done.note ?? done.toast)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

/**
 * Converts cash from one currency to another inside the portfolio, as a bank
 * or exchange would: SGD out, US dollars in. The amount received starts at
 * the market rate for the date and can be changed to what was actually
 * received, since banks and exchanges usually give a little less.
 */
export function ConvertDialog({ portfolioId, cashLines, today }: { portfolioId: string; cashLines: CashLine[]; today: string }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  if (!cashLines.some((l) => l.amount > 0)) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={cashButton}>
        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        Convert
      </DialogTrigger>
      <DialogContent className={dialogPanel}>
        <DialogTitle className="text-2xl text-black dark:text-zinc-50">Convert currency</DialogTitle>
        <DialogDescription className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
          Move cash from one currency to another inside this portfolio, for example SGD to US dollars before buying on an
          exchange. The total value stays the same apart from the rate you got.
        </DialogDescription>
        {open && (
          <ConvertForm
            portfolioId={portfolioId}
            cashLines={cashLines}
            today={today}
            onDone={(said) => {
              setOpen(false)
              toast(said)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ConvertForm({
  portfolioId,
  cashLines,
  today,
  onDone,
}: {
  portfolioId: string
  cashLines: CashLine[]
  today: string
  onDone: (said: string) => void
}) {
  const uid = useId()
  const money = useMoney()
  const funded = cashLines.filter((l) => l.amount > 0)
  const [from, setFrom] = useState(funded[0]?.currency ?? 'USD')
  const firstTo = (code: string) => (money.wanted !== code ? money.wanted : code === 'USD' ? 'SGD' : 'USD')
  const [to, setTo] = useState(firstTo(funded[0]?.currency ?? 'USD'))
  const [amount, setAmount] = useState('')
  const [received, setReceived] = useState('')
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const line = funded.find((l) => l.currency === from)
  const value = Number(amount)
  const valid = value > 0 && Number.isFinite(value)
  const tooMuch = valid && !cashCovers(line?.amount ?? 0, value)
  // Units per US dollar for each side; their ratio is the market rate between them.
  const fromRate = useRate(from, date)
  const toRate = useRate(to, date)
  const rate = fromRate && toRate ? toRate / fromRate : null
  const atMarket = valid && rate ? Math.round(value * rate * 100) / 100 : null
  const got = received.trim() !== '' ? Number(received) : atMarket
  const gotValid = got !== null && Number.isFinite(got) && got > 0
  const digits = rate === null ? 4 : rate >= 100 ? 2 : rate >= 1 ? 4 : 6

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    startTransition(async () => {
      const result = await convertCash(portfolioId, from, to, amount, received, date)
      if (!result.ok) return setError(result.error)
      startTransition(() => onDone(`Converted ${inOwn(value, from)} to ${inOwn(result.received, to)}`))
    })
  }

  return (
    <form onSubmit={onSubmit} className="rise-in mt-6 flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${uid}-from`} className={fieldLabel}>
            From
          </label>
          <select
            id={`${uid}-from`}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              if (e.target.value === to) setTo(firstTo(e.target.value))
              setReceived('')
            }}
            className={field}
          >
            {funded.map((l) => (
              <option key={l.currency} value={l.currency}>
                {currencyName(l.currency)} ({inOwn(l.amount, l.currency)})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${uid}-to`} className={fieldLabel}>
            To
          </label>
          <select
            id={`${uid}-to`}
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setReceived('')
            }}
            className={field}
          >
            {CURRENCIES.filter((c) => c.code !== from).map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-amount`} className={fieldLabel}>
          Amount in {from}
        </label>
        <input
          id={`${uid}-amount`}
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={line ? String(line.amount) : '1000'}
          className={field}
        />
        {line && (
          <button
            type="button"
            onClick={() => setAmount(String(line.amount))}
            className="self-start text-xs font-medium text-mint-700 underline-offset-4 hover:underline dark:text-mint-300"
          >
            Convert all {inOwn(line.amount, from)}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-received`} className={fieldLabel}>
          You received, in {to}
        </label>
        <input
          id={`${uid}-received`}
          type="number"
          inputMode="decimal"
          min="0.01"
          step="any"
          value={received}
          onChange={(e) => setReceived(e.target.value)}
          placeholder={atMarket !== null ? String(atMarket) : ''}
          className={field}
        />
        <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
          {rate !== null
            ? `Market rate ${date === today ? 'now' : `on ${formatDate(date)}`}: 1 ${from} = ${rate.toFixed(digits)} ${to}. `
            : fromRate === null || toRate === null
              ? 'No market rate could be found for that date. '
              : 'Finding the market rate… '}
          Leave it blank to use the market rate, or enter what your bank or exchange actually gave you, which is usually a
          little less.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-date`} className={fieldLabel}>
          Date
        </label>
        <input
          id={`${uid}-date`}
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={field}
        />
      </div>

      {valid && (
        <div aria-live="polite" className="rise-in rounded-2xl bg-zinc-100 px-4 py-3 text-sm dark:bg-white/[.05]">
          {tooMuch ? (
            <p className={errorText}>
              This portfolio has {inOwn(line?.amount ?? 0, from)} in {currencyName(from)} cash. Convert less.
            </p>
          ) : (
            <p className="text-zinc-700 dark:text-zinc-300">
              {inOwn(value, from)} becomes{' '}
              <span className="font-semibold tabular-nums text-black dark:text-zinc-50">{gotValid ? inOwn(got, to) : '…'}</span>.{' '}
              {currencyName(from)} cash afterwards: {inOwn(Math.max(0, (line?.amount ?? 0) - value), from)}.
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <DialogClose className={outlineButton}>Cancel</DialogClose>
        <button type="submit" disabled={pending || !valid || tooMuch || !gotValid} className={primaryButton}>
          {pending ? 'Converting…' : 'Convert'}
        </button>
      </div>
    </form>
  )
}
