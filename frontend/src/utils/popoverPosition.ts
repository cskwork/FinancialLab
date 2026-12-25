/**
 * 물음표 설명 상자의 자리 (화면 좌표)
 * 물음표 아래 가운데에 놓되, 화면 밖으로 나가지 않게 안쪽으로 당긴다. 아래에 자리가 없으면 위에 놓는다.
 */

const EDGE = 12
const GAP = 6

export function popoverPosition(
  trigger: { left: number; top: number; bottom: number; width: number },
  box: { width: number; height: number },
  screen: { width: number; height: number }
): { left: number; top: number } {
  const centred = trigger.left + trigger.width / 2 - box.width / 2
  const left = Math.max(EDGE, Math.min(centred, screen.width - box.width - EDGE))
  const below = trigger.bottom + GAP
  const above = trigger.top - GAP - box.height
  const top = below + box.height > screen.height - EDGE && above >= EDGE ? above : below
  return { left, top }
}
