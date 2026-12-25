/** 한국어 화면의 금액 칸이 함께 쓰는 입력 단위. 저장하는 값은 언제나 달러다. */

import { ref } from 'vue'

export type MoneyUnit = 'KRW' | 'USD'

export const moneyUnit = ref<MoneyUnit>('KRW')
