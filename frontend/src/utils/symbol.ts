/**
 * 브라우저 원장의 심볼 표기: 앞뒤 공백 없이 대문자로 통일한다. 연결 모드의 서버 원장은 대소문자를 구분하므로 이 규칙을 쓰지 않는다.
 * 공백뿐인 옛 값은 원장 오류를 새로 만들지 않도록 그대로 둔다.
 */
export function normalizeSymbol<T extends string | undefined>(symbol: T): T {
  return (symbol?.trim().toUpperCase() || symbol) as T
}
