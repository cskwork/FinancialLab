/** 포트폴리오 이름 규칙: 공백만 있는 이름과 이미 쓰는 이름을 거부한다. 길이는 API 스키마와 같다. */
export const PORTFOLIO_NAME_MAX = 100

export type PortfolioNameCheck = { ok: true; name: string } | { ok: false; reason: 'empty' | 'taken' }

export function checkPortfolioName(raw: string, existing: string[]): PortfolioNameCheck {
  const name = raw.normalize('NFC').trim().slice(0, PORTFOLIO_NAME_MAX)
  if (!name) return { ok: false, reason: 'empty' }
  const key = name.toLocaleLowerCase()
  if (existing.some((other) => other.normalize('NFC').trim().toLocaleLowerCase() === key)) return { ok: false, reason: 'taken' }
  return { ok: true, name }
}
