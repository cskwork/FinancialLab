<!--
  SessionChart: one or more dollar series over trading sessions, plotted on the pad grid.
  One unbroken timeline; the scrub marker always shows where "now" is (defaults to the last session).
  Pointer: hover/drag to scrub. Keyboard: focus the plot, then ← → Home End.
-->
<template>
  <figure class="session-chart">
    <div class="readout">
      <span class="ro-date fig">{{ dates[activeIndex] ? formatDay(dates[activeIndex]!) : '' }}</span>
      <span v-for="item in series" :key="item.label" class="ro-item">
        <i class="key" :class="`key-${item.tone}`" aria-hidden="true"></i>{{ item.label }}
        <strong class="fig">{{ money(item.values[activeIndex]) }}</strong>
      </span>
      <slot name="readout" :index="activeIndex" />
    </div>

    <div ref="boxRef" class="plot-box">
      <svg
        v-if="width > 0 && dates.length > 1"
        class="plot"
        :width="width"
        :height="height"
        :viewBox="`0 0 ${width} ${height}`"
        role="slider"
        tabindex="0"
        :aria-label="label"
        aria-valuemin="0"
        :aria-valuemax="dates.length - 1"
        :aria-valuenow="activeIndex"
        :aria-valuetext="activeText"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @keydown="onKey"
      >
        <defs v-if="band">
          <pattern :id="hatchId" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" class="hatch" />
          </pattern>
        </defs>
        <!-- y gridlines + labels -->
        <g class="y-axis">
          <g v-for="tick in yTicks" :key="tick">
            <line :x1="pad.l" :x2="width - pad.r" :y1="y(tick)" :y2="y(tick)" class="gridline" />
            <text :x="pad.l - 8" :y="y(tick)" class="tick-label" text-anchor="end" dominant-baseline="middle">
              {{ compactMoney(tick) }}
            </text>
          </g>
        </g>
        <!-- x month ticks -->
        <g class="x-axis">
          <line :x1="pad.l" :x2="width - pad.r" :y1="height - pad.b" :y2="height - pad.b" class="axis" />
          <path v-for="i in breaks" :key="`break-${i}`" :d="breakMark(i)" class="axis-break" />
          <g v-for="tick in xTicks" :key="tick.i">
            <line :x1="x(tick.i)" :x2="x(tick.i)" :y1="height - pad.b" :y2="height - pad.b + 6" class="axis" />
            <text :x="x(tick.i)" :y="height - pad.b + 20" class="tick-label" :text-anchor="tick.anchor">{{ tick.label }}</text>
          </g>
        </g>

        <path v-if="breaks.length > 0" :d="bridgePath" class="bridge" />
        <path v-if="band" :d="bandPath" :fill="`url(#${hatchId})`" />
        <path
          v-for="item in series"
          :key="item.label"
          :d="pathFor(item)"
          :class="['line', `line-${item.tone}`]"
          :pathLength="item.tone === 'dashed' ? undefined : 1"
        />
        <path
          v-for="mark in markers"
          :key="`${mark.index}-${mark.kind}`"
          :d="markerPath(mark)"
          :class="['trade', `trade-${mark.kind}`]"
        />

        <!-- scrub marker -->
        <g>
          <line :x1="x(activeIndex)" :x2="x(activeIndex)" :y1="pad.t" :y2="height - pad.b" class="marker-line" />
          <circle
            v-for="item in series.filter((entry) => entry.tone !== 'dashed')"
            :key="item.label"
            :cx="x(activeIndex)"
            :cy="y(item.values[activeIndex] ?? 0)"
            r="4.5"
            :class="['dot', `dot-${item.tone}`]"
          />
        </g>
      </svg>
      <p v-else-if="dates.length === 1" class="single">{{ t('chart.singleSession') }}</p>
    </div>
    <figcaption class="caption"><slot name="caption" /><span v-if="breaks.length > 0" class="break-note">{{ t('chart.breakNote') }}</span></figcaption>
  </figure>
</template>

<script lang="ts">
export interface ChartSeries {
  label: string
  /** primary: graphite, secondary: blue pencil, dashed: reference line */
  tone: 'primary' | 'secondary' | 'dashed'
  values: number[]
  step?: boolean
}

export interface ChartMarker {
  index: number
  kind: 'buy' | 'sell'
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { nearestSlot, timelineBreaks, timelineSlots } from '@/utils/timeline'
import { formatCompactUsd, formatSessionDay, formatSessionMonth, formatUsd } from '@/utils/localeFormat'

const props = withDefaults(
  defineProps<{
    /** YYYY-MM-DD, ascending; every series has one value per date */
    dates: string[]
    series: ChartSeries[]
    label: string
    /** trades drawn on the first series */
    markers?: ChartMarker[]
    /** hatch the gap between the first two series */
    band?: boolean
  }>(),
  { markers: () => [], band: false }
)

const { t, locale } = useI18n()

const hatchId = useId()
const boxRef = ref<HTMLDivElement | null>(null)
const width = ref(0)
const activeIndex = ref(0)
let observer: ResizeObserver | null = null

const height = computed(() => (width.value < 560 ? 240 : 320))
const pad = computed(() => ({ t: 16, r: 20, b: 32, l: width.value < 560 ? 56 : 68 }))

const yDomain = computed<[number, number]>(() => {
  let min = Infinity
  let max = -Infinity
  for (const { values } of props.series) {
    for (const value of values) {
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }
  if (min > max) return [0, 1]
  const span = max - min || Math.abs(max) || 1
  return [Math.max(0, min - span * 0.08), max + span * 0.08]
})

const yTicks = computed(() => niceTicks(yDomain.value[0], yDomain.value[1], width.value < 560 ? 4 : 5))

const breaks = computed(() => timelineBreaks(props.dates))
const slots = computed(() => timelineSlots(props.dates.length, breaks.value))

function x(i: number) {
  return pad.value.l + (slots.value[i] ?? 0) * (width.value - pad.value.l - pad.value.r)
}

function y(v: number) {
  const [lo, hi] = yDomain.value
  const inner = height.value - pad.value.t - pad.value.b
  return pad.value.t + inner - ((v - lo) / (hi - lo || 1)) * inner
}

function pathFor(item: ChartSeries) {
  return item.values
    .map((value, i) => {
      const px = x(i).toFixed(1)
      const py = y(value).toFixed(1)
      if (i === 0 || breaks.value.includes(i)) return `M${px},${py}`
      return item.step ? `H${px}V${py}` : `L${px},${py}`
    })
    .join('')
}

const bandPath = computed(() => {
  const [upper, lower] = props.series
  if (!upper || !lower) return ''
  const starts = [0, ...breaks.value]
  return starts
    .map((start, part) => {
      const end = starts[part + 1] ?? props.dates.length
      const edge = ({ values }: ChartSeries) => values.slice(start, end).map((value, i) => `${x(start + i).toFixed(1)},${y(value).toFixed(1)}`)
      return `M${edge(upper).join('L')}L${edge(lower).reverse().join('L')}Z`
    })
    .join('')
})

/** 날짜가 이어지지 않는 구간: 첫 번째 선의 앞뒤 값을 점선으로만 잇는다 */
const bridgePath = computed(() => {
  const values = props.series[0]?.values ?? []
  return breaks.value.map((i) => `M${x(i - 1)},${y(values[i - 1] ?? 0)}L${x(i)},${y(values[i] ?? 0)}`).join('')
})

/** 가로축의 빗금 두 개 */
function breakMark(i: number) {
  const middle = (x(i - 1) + x(i)) / 2
  const base = height.value - pad.value.b
  return [-4, 3].map((shift) => `M${middle + shift - 3},${base + 7}l6,-14`).join('')
}

// 매수는 선 아래의 위쪽 삼각형, 매도는 선 위의 아래쪽 삼각형: 색 없이도 구분된다
function markerPath({ index, kind }: ChartMarker) {
  const px = x(index)
  const py = y(props.series[0]?.values[index] ?? 0)
  return kind === 'buy'
    ? `M${px - 5},${py + 17}h10l-5,-9Z`
    : `M${px - 5},${py - 17}h10l-5,9Z`
}

const xTicks = computed(() => {
  const spansYears = props.dates[0]?.slice(0, 4) !== props.dates.at(-1)?.slice(0, 4)
  const minGap = spansYears ? 76 : 44
  const ticks: { i: number; label: string; anchor: 'middle' | 'end' }[] = []
  props.dates.forEach((date, i) => {
    if (i > 0 && date.slice(0, 7) === props.dates[i - 1]!.slice(0, 7)) return
    // 자리가 모자라면 앞의 눈금을 빼고 더 최근 달을 남긴다: 마지막 구간이 이전 달처럼 읽히지 않게 한다
    const previous = ticks.at(-1)
    const nearEdge = width.value - x(i) < (spansYears ? 40 : 18)
    // 끝에 맞춘 연도 붙은 이름은 왼쪽으로 절반만큼 더 길다
    if (previous && x(i) - x(previous.i) < minGap + (nearEdge && spansYears ? 46 : 0)) ticks.pop()
    ticks.push({ i, label: formatSessionMonth(date, locale.value, spansYears), anchor: nearEdge ? 'end' : 'middle' })
  })
  return ticks
})

const activeText = computed(() => {
  const date = props.dates[activeIndex.value]
  if (!date) return ''
  return [formatDay(date), ...props.series.map((item) => `${item.label} ${money(item.values[activeIndex.value])}`)].join(', ')
})

function onPointer(event: PointerEvent) {
  const svg = event.currentTarget as SVGSVGElement
  const px = event.clientX - svg.getBoundingClientRect().left
  const ratio = (px - pad.value.l) / (width.value - pad.value.l - pad.value.r)
  activeIndex.value = nearestSlot(slots.value, ratio)
}

function onKey(event: KeyboardEvent) {
  const n = props.dates.length - 1
  const moves: Record<string, number> = {
    ArrowLeft: activeIndex.value - 1,
    ArrowDown: activeIndex.value - 1,
    ArrowRight: activeIndex.value + 1,
    ArrowUp: activeIndex.value + 1,
    Home: 0,
    End: n
  }
  const next = moves[event.key]
  if (next === undefined) return
  event.preventDefault()
  activeIndex.value = Math.min(n, Math.max(0, next))
}

function niceTicks(lo: number, hi: number, count: number) {
  const span = hi - lo
  if (span <= 0) return [lo]
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const start = Math.ceil(lo / step) * step
  const ticks: number[] = []
  for (let v = start; v <= hi; v += step) ticks.push(Math.round(v * 100) / 100)
  return ticks
}

function money(value: number | undefined) {
  return value === undefined ? '--' : formatUsd(value, locale.value)
}

function compactMoney(value: number) {
  return formatCompactUsd(value, locale.value)
}

function formatDay(date: string) {
  return formatSessionDay(date, locale.value)
}

watch(
  () => props.dates,
  (dates) => {
    activeIndex.value = Math.max(dates.length - 1, 0)
  },
  { immediate: true }
)

onMounted(() => {
  if (!boxRef.value) return
  width.value = boxRef.value.clientWidth
  observer = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (entry) width.value = Math.floor(entry.contentRect.width)
  })
  observer.observe(boxRef.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.session-chart {
  margin: 0;
}

.readout {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2) var(--space-6);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--rule);
  font-size: var(--text-sm);
  color: var(--ink-2);
}

.ro-date {
  color: var(--ink);
  font-weight: 600;
  min-width: 9rem;
}

.ro-item {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
}

.ro-item strong {
  color: var(--ink);
  font-weight: 600;
}

.key {
  display: inline-block;
  width: 18px;
  height: 0;
  border-top: 2.5px solid var(--series-1);
  transform: translateY(-3px);
}

.key-secondary {
  border-top-color: var(--series-2);
}

.key-dashed {
  border-top: 2px dashed var(--series-invested);
}

.plot-box {
  width: 100%;
  min-height: 240px;
}

.plot {
  display: block;
  touch-action: pan-y;
  cursor: crosshair;
}

.plot:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 4px;
}

.gridline {
  /* the page grid is now faint; the plot keeps its own readable ruling */
  stroke: color-mix(in srgb, var(--rule) 55%, transparent);
  stroke-width: 1;
}

.axis {
  stroke: var(--ink);
  stroke-width: 1.5;
}

.axis-break {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.5;
}

.bridge {
  fill: none;
  stroke: var(--ink-3);
  stroke-width: 1.5;
  stroke-dasharray: 2 5;
}

.tick-label {
  fill: var(--ink-2);
  font-family: var(--font-figure);
  font-size: var(--text-xs);
}

.line {
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  animation: draw var(--dur-draw) var(--ease-out) both;
}

.line-primary {
  stroke: var(--series-1);
  stroke-width: 2.5;
}

.line-secondary {
  stroke: var(--series-2);
  stroke-width: 2.5;
  animation-delay: 120ms;
}

.line-dashed {
  stroke: var(--series-invested);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  animation: none;
}

.hatch {
  stroke: color-mix(in srgb, var(--ink) 26%, transparent);
  stroke-width: 1;
}

.trade {
  stroke: var(--paper-raised);
  stroke-width: 1.5;
  paint-order: stroke;
}

.trade-buy {
  fill: var(--ink);
}

.trade-sell {
  fill: var(--red-pencil);
}

.single {
  margin: 0;
  padding: var(--space-8) 0;
  color: var(--ink-2);
}

.marker-line {
  stroke: var(--ink);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.dot {
  stroke: var(--paper);
  stroke-width: 2;
}

.dot-primary {
  fill: var(--series-1);
}

.dot-secondary {
  fill: var(--series-2);
}

@keyframes draw {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}

.caption {
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  color: var(--ink-2);
}

.break-note {
  margin-left: 0.4em;
}
</style>
