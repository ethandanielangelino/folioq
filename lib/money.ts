// Server-only: which currency this request should show amounts in, and at
// what rate.

import { cache } from 'react'
import { cookies } from 'next/headers'
import { getSessionUser } from '@/lib/auth'
import { isCurrency, type Money } from '@/lib/currency'
import { getRate, type Provider } from '@/lib/fx'

export const CURRENCY_COOKIE = 'fq_currency'

export interface MoneyState extends Money {
  /**
   * - usd: showing US dollars because that is the choice
   * - live / reference: converted, and which kind of rate was used
   * - unavailable: another currency was chosen but no rate could be fetched,
   *   so amounts are in US dollars until one can
   */
  source: 'usd' | 'live' | 'reference' | 'unavailable'
  /** When the rate is from. Empty for US dollars. */
  asOf: string
  /** The currency the person asked for, which differs from `code` only when unavailable. */
  wanted: string
  /** The site the rate came from. Null for US dollars and when unavailable. */
  provider: Provider | null
  /**
   * Whose choice it is: the person's account setting, or the portfolio's own
   * currency (set by its owner, the same for everyone who opens it).
   */
  setBy: 'account' | 'portfolio'
}

/**
 * The currency a signed-in person chose for their account. It is kept on
 * their account so it follows them between devices; a cookie covers visitors
 * who aren't signed in (someone opening a public link).
 */
export const accountCurrency = cache(async (): Promise<string> => {
  const user = await getSessionUser()
  const saved = user?.user_metadata?.currency
  const fromCookie = (await cookies()).get(CURRENCY_COOKIE)?.value
  return isCurrency(saved) ? saved : isCurrency(fromCookie) ? fromCookie : 'USD'
})

/** Amounts in `wanted`, at its rate. Cached per currency for the request. */
const moneyIn = cache(async (wanted: string, setBy: MoneyState['setBy']): Promise<MoneyState> => {
  if (wanted === 'USD') {
    return { code: 'USD', rate: 1, source: 'usd', asOf: '', wanted, provider: null, setBy }
  }
  const found = await getRate(wanted)
  if (!found) {
    return { code: 'USD', rate: 1, source: 'unavailable', asOf: '', wanted, provider: null, setBy }
  }
  return {
    code: wanted,
    rate: found.rate,
    source: found.source,
    asOf: found.asOf,
    wanted,
    provider: found.provider,
    setBy,
  }
})

/** The display currency for this request: the account's choice. */
export const getMoney = cache(async (): Promise<MoneyState> => moneyIn(await accountCurrency(), 'account'))

/**
 * The currency a portfolio is shown in: its own, when its owner chose one
 * (portfolios.currency, supabase/currency.sql), else the account's.
 */
export async function getPortfolioMoney(currency: unknown): Promise<MoneyState> {
  return isCurrency(currency) ? moneyIn(currency, 'portfolio') : getMoney()
}
