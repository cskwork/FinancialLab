/**
 * 이 브라우저의 기록 지우기
 * 언어와 백엔드 설정은 남긴다. 호출한 화면이 새로고침하면 시작 과정이 샘플 데이터를 다시 만든다.
 */

import { DEMO_SEED_FLAG } from '@/utils/seedLoader'
import { db } from './schema'

const RECORD_KEYS = ['auth_token', 'user', 'selected_portfolio_id', DEMO_SEED_FLAG]

export async function eraseBrowserData(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    // 다른 탭이 저장소를 놓지 않으면 끝없이 기다리지 않고 알린다
    db.on('blocked', () => reject(new Error('The database is open in another tab')))
    db.delete().then(resolve, reject)
  })
  for (const key of RECORD_KEYS) localStorage.removeItem(key)
}
