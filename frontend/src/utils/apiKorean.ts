/**
 * API 명세 설명의 한국어 문장
 * 명세(openapi.json)는 다른 도구도 읽는 원본이므로 영어로 두고, 플레이그라운드가 한국어 화면에서만 이 표로 바꿔 보여 준다.
 * 표에 없는 문장은 원문을 보여 준다. 번들 명세의 모든 문장이 있는지는 openApiSpec.spec.ts가 확인한다.
 */

const KOREAN: Record<string, string> = {
  // 작업
  'Returns the session token that every other operation needs.': '다른 모든 작업에 필요한 세션 토큰을 돌려줍니다.',
  'Oldest first.': '먼저 만든 순서로 돌려줍니다.',
  'Starts an empty portfolio.': '비어 있는 포트폴리오를 만듭니다.',
  'Name, currency and timestamps of a portfolio you own.': '내 포트폴리오의 이름, 통화, 만든 시각과 고친 시각입니다.',
  'Changes only the fields you send.': '보낸 필드만 바꿉니다.',
  'Also deletes its transactions, goals and plans. This cannot be undone.': '포트폴리오의 거래, 목표, 계획도 함께 지웁니다. 되돌릴 수 없습니다.',
  'Optional filters narrow the list. The backend returns the newest 1000 matches and counts all of them in X-Total-Count.':
    '선택 필터로 목록을 좁힐 수 있습니다. 백엔드는 조건에 맞는 거래를 최신순으로 1,000건까지 돌려주고, 전체 건수를 X-Total-Count에 적습니다.',
  'Checks the whole FIFO ledger first, so a SELL larger than the shares held is refused. Send an Idempotency-Key header to make a retry safe.':
    '먼저 FIFO 원장 전체를 확인하므로 보유 수량보다 많은 SELL은 거부합니다. Idempotency-Key 헤더를 보내면 같은 요청을 다시 보내도 한 번만 기록합니다.',
  'Refused when a later SELL depends on the shares this row bought.': '이 거래로 산 주식을 나중에 판 기록이 있으면 거부합니다.',
  'Shares, FIFO average cost and unrealized profit, worked out from the ledger on every call.':
    '호출할 때마다 원장으로 계산한 주식 수, FIFO 평균 단가, 미실현 손익입니다.',
  'Volatility, Sharpe ratio and maximum drawdown of the current holdings over the sample prices, with the cash left in the ledger.':
    '현재 보유 종목을 샘플 시세에 적용해 구한 변동성, 샤프 비율, 최대 낙폭과 원장에 남은 현금입니다.',
  'Open, high, low, close and volume for AAPL, MSFT, NVDA, QQQ or SPY, 2024-01-02 to 2024-04-01.':
    'AAPL, MSFT, NVDA, QQQ, SPY의 2024-01-02부터 2024-04-01까지의 시가, 고가, 저가, 종가, 거래량입니다.',
  'In the order they were created.': '만든 순서로 돌려줍니다.',
  'A target amount, a date and how much is saved already.': '목표 금액, 날짜, 지금까지 모은 금액을 보냅니다.',
  'Replaces the whole record. Use it to record new savings.': '기록 전체를 바꿉니다. 새로 모은 금액을 적을 때도 씁니다.',
  'This cannot be undone.': '되돌릴 수 없습니다.',
  'A note of what you intend to buy. Nothing is ordered.': '앞으로 살 내용을 적어 둡니다. 주문하지 않습니다.',
  'Replaces the whole record. Set isActive to false to pause.': '기록 전체를 바꿉니다. isActive를 false로 보내면 멈춥니다.',

  // 요청 필드
  'Required by the Spring Boot backend. The in-browser mock lets demo@finlab.app sign in without it.':
    'Spring Boot 백엔드에는 꼭 필요합니다. 브라우저 안의 Mock에서는 demo@finlab.app 계정만 비밀번호 없이 로그인할 수 있습니다.',
  'Must be the signed-in user.': '로그인한 사용자의 번호여야 합니다.',
  'ISO 4217 code. Defaults to USD.': 'ISO 4217 통화 코드입니다. 기본값은 USD입니다.',
  'Must match the id in the path.': '주소의 id와 같아야 합니다.',
  'Required for BUY and SELL.': 'BUY와 SELL에 필요합니다.',
  'Shares for BUY and SELL. The amount for DEPOSIT and WITHDRAW.': 'BUY와 SELL에는 주식 수를, DEPOSIT과 WITHDRAW에는 금액을 적습니다.',
  'Price per share. 1 for DEPOSIT and WITHDRAW.': '주당 가격입니다. DEPOSIT과 WITHDRAW에는 1을 적습니다.',
  'Defaults to 0.': '기본값은 0입니다.',
  'On or after startDate. Leave it out for an open-ended plan.': 'startDate와 같거나 그 뒤여야 합니다. 끝나는 날이 없으면 보내지 않습니다.',
  'Defaults to true.': '기본값은 true입니다.',
  'At or before this time.': '이 시각까지의 거래입니다.',
  'At or after this time.': '이 시각부터의 거래입니다.',
  'Last day, inclusive.': '마지막 날이며 그날을 포함합니다.',
  'First day, inclusive.': '첫날이며 그날을 포함합니다.',
  'AAPL, MSFT, NVDA, QQQ or SPY.': 'AAPL, MSFT, NVDA, QQQ, SPY 중 하나입니다.',
  'Only this symbol.': '이 종목의 거래만 고릅니다.',
  'Only this kind of entry.': '이 유형의 거래만 고릅니다.',
  'The signed-in user. The backend answers 404 for anyone else.': '로그인한 사용자입니다. 다른 사용자의 번호에는 백엔드가 404로 응답합니다.',

  // 위험 지표 응답
  'Shares only, at the last sample close. Cash is not included.': '마지막 샘플 종가로 평가한 주식만의 금액입니다. 현금은 들어 있지 않습니다.',
  'Deposits and sales minus buys, withdrawals and fees. null when the ledger has no usable deposit or withdrawal amounts, so the balance is unknown.':
    '입금과 매도 금액에서 매수, 출금, 수수료를 뺀 잔액입니다. 입출금 금액이 기록되지 않아 잔액을 알 수 없으면 null입니다.',
  'The last daily return of the current mix, times totalValue.': '현재 비중으로 구한 마지막 거래일의 수익률에 totalValue를 곱한 값입니다.',
  "Not this calendar year, despite the name. The daily returns of the current mix, compounded over the whole sample (2024-01-02 to 2024-04-01), times totalValue. It assumes today's shares were held all along, so it differs from the total PnL on the dashboard.":
    '이름과 달리 올해의 손익이 아닙니다. 현재 비중의 일별 수익률을 샘플 전체 기간(2024-01-02부터 2024-04-01까지) 복리로 쌓은 뒤 totalValue를 곱한 값입니다. 지금 가진 주식을 처음부터 갖고 있었다고 가정하므로 대시보드의 총 손익과 다릅니다.',
  'Annualized, in percent.': '연율로 환산한 백분율입니다.',
  'Annualized, with a 2% risk-free rate.': '무위험 수익률을 연 2%로 두고 연율로 환산한 값입니다.',
  'Largest fall from an earlier high, in percent.': '이전 고점에서 가장 크게 떨어진 비율(%)입니다.',

  // 응답 코드
  'Successful login': '로그인 성공',
  'Portfolio collection': '포트폴리오 목록',
  'Created portfolio': '만든 포트폴리오',
  Portfolio: '포트폴리오',
  'Updated portfolio': '수정한 포트폴리오',
  'Portfolio deleted': '포트폴리오 삭제 완료',
  'Transaction collection': '거래 목록',
  'Created transaction': '만든 거래',
  'Transaction deleted': '거래 삭제 완료',
  'Holding collection': '보유 종목 목록',
  'Metric snapshot': '계산한 위험 지표',
  'Daily candles': '일별 시세',
  'Goal collection': '목표 목록',
  'Created goal': '만든 목표',
  'Updated goal': '수정한 목표',
  'Goal deleted': '목표 삭제 완료',
  'Plan collection': '계획 목록',
  'Created plan': '만든 계획',
  'Updated plan': '수정한 계획',
  'Plan deleted': '계획 삭제 완료',
  'Validation error. details.fieldErrors names each field.': '입력값 오류입니다. details.fieldErrors에 잘못된 필드가 적혀 있습니다.',
  'Missing or invalid bearer token': '토큰이 없거나 올바르지 않습니다',
  'The record does not exist or belongs to someone else': '기록이 없거나 다른 사용자의 기록입니다'
}

export function specText(text: string, locale: string): string {
  return locale === 'ko' ? (KOREAN[text] ?? text) : text
}
