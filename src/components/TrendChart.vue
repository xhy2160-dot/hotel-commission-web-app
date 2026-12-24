<template>
  <div class="chart" @mouseleave="hoverIndex = null">
    <div class="chart__head">
      <h3>{{ title }}</h3>
      <div v-if="lines.length > 1" class="chart__legend">
        <span v-for="line in lines" :key="line.key" class="chart__key">
          <i :style="{ background: line.color }" />{{ line.label }}
        </span>
      </div>
      <slot name="action" />
    </div>
    <div ref="bodyEl" class="chart__body">
    <div v-if="!labels.length" class="chart__empty">这个范围内没有数据</div>
    <template v-else>
      <svg
          :viewBox="`0 0 ${width} ${height}`"
          class="chart__svg"
          :style="{ height: `${height}px` }"
          role="img"
          @mousemove="onMove"
      >
        <g v-for="(band, index) in mutedBands" :key="`m-${index}`">
          <rect :x="band.x" :y="pad.top" :width="band.width" :height="height - pad.top - pad.bottom" class="chart__muted" />
        </g>
        <g v-for="(tick, index) in yTicks" :key="`y-${index}`">
          <line :x1="pad.left" :x2="width - pad.right" :y1="tick.y" :y2="tick.y" class="chart__grid" />
          <text :x="pad.left - 8" :y="tick.y + 4" class="chart__tick">{{ tick.label }}</text>
        </g>
        <g v-for="line in plotted" :key="line.key">
          <path v-if="line.area" :d="line.area" :fill="line.color" class="chart__area" />
          <path v-if="line.dots.length > 1" :d="line.path" :stroke="line.color" class="chart__line" />
          <circle
              v-for="(point, index) in line.dots"
              :key="`${line.key}-${index}`"
              :cx="point.x"
              :cy="point.y"
              :r="index === hoverIndex ? dotR + 1.6 : dotR"
              :fill="line.color"
          />
        </g>
        <g v-if="hover">
          <line :x1="hover.x" :x2="hover.x" :y1="pad.top" :y2="height - pad.bottom" class="chart__guide" />
        </g>
        <g v-for="label in xLabels" :key="`${label.index}-${label.text}`">
          <text :x="xAt(label.index)" :y="height - 8" class="chart__xlabel">{{ label.text }}</text>
        </g>
        <rect
            :x="pad.left"
            :y="pad.top"
            :width="width - pad.left - pad.right"
            :height="height - pad.top - pad.bottom"
            class="chart__hit"
        />
      </svg>
      <div
          v-if="hover"
          class="chart__tip"
          :class="{ 'chart__tip--left': hover.flip }"
          :style="{ left: hover.left }"
      >
        <strong>{{ hover.label }}</strong>
        <p v-for="row in hover.rows" :key="row.key">
          <i :style="{ background: row.color }" />
          <span>{{ row.label }}</span>
          <em>{{ row.text }}</em>
        </p>
      </div>
    </template>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useChartBox } from '@/composables/useChartBox.js'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  labels: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  fill: { type: Boolean, default: false },
  unit: { type: String, default: '' },
  muted: { type: Array, default: () => [] },
  compact: { type: Boolean, default: false },
})

const { bodyEl, width } = useChartBox()
const height = computed(() => (props.compact ? 200 : 280))
const pad = { top: 10, right: 8, bottom: 26, left: 54 }
const hoverIndex = ref(null)

const lines = computed(() => props.series.filter((item) => item && item.values))
const dotR = computed(() => (props.labels.length > 20 ? 2.4 : 3.5))

const maxValue = computed(() => {
  const values = lines.value.flatMap((item) => item.values.map((value) => (value === null || value === undefined || value === '' ? null : Number(value))).filter((value) => Number.isFinite(value)))
  const max = Math.max(0, ...values)
  if (props.unit === '%') return 100
  if (max <= 5) return 5
  const step = 10 ** Math.floor(Math.log10(max))
  return Math.ceil(max / step) * step
})

const yTicks = computed(() => {
  const ticks = 4
  return Array.from({ length: ticks + 1 }, (_, index) => {
    const value = (maxValue.value / ticks) * index
    const y = pad.top + (1 - index / ticks) * (height.value - pad.top - pad.bottom)
    return { value, y, label: formatTick(value) }
  })
})

const xLabels = computed(() => {
  if (!props.labels.length) return []
  const count = props.labels.length
  const step = count <= 8 ? 1 : Math.ceil(count / 6)
  const marks = []
  for (let index = 0; index < count; index += step) marks.push({ index, text: formatLabel(props.labels[index]) })
  if (marks[marks.length - 1]?.index !== count - 1) {
    marks.push({ index: count - 1, text: formatLabel(props.labels[count - 1]) })
  }
  return marks
})

function formatTick(value) {
  const abs = Math.abs(value)
  let text
  if (abs >= 10000) {
    const wan = value / 10000
    text = `${Number.isInteger(wan) ? wan : wan.toFixed(1)}万`
  } else if (Number.isInteger(value)) text = value.toLocaleString('zh-CN')
  else text = (Math.round(value * 10) / 10).toLocaleString('zh-CN')
  if (props.unit === '%') return `${text}%`
  if (props.unit === '¥') return `¥${text}`
  return text
}

function formatLabel(label) {
  const text = String(label || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text.slice(5)
  if (/^\d{4}-\d{2}$/.test(text)) return `${Number(text.slice(5))}月`
  return text
}

function formatTipValue(line, value) {
  const isRate = String(line.label || '').includes('%')
  if (value === null || value === undefined) return isRate ? '观察中' : '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  const text = Number.isInteger(number)
    ? number.toLocaleString('zh-CN')
    : (Math.round(number * 100) / 100).toLocaleString('zh-CN')
  return isRate ? `${text}%` : text
}

function xAt(index) {
  const count = props.labels.length
  if (count <= 1) return pad.left + (width.value - pad.left - pad.right) / 2
  return pad.left + (index / (count - 1)) * (width.value - pad.left - pad.right)
}

function yAt(value) {
  const max = maxValue.value || 1
  return pad.top + (1 - (Number(value) || 0) / max) * (height.value - pad.top - pad.bottom)
}

const mutedBands = computed(() => {
  const count = props.labels.length
  if (!count) return []
  const span = width.value - pad.left - pad.right
  const slot = count <= 1 ? span : span / (count - 1)
  return props.labels.map((_, index) => {
    if (!props.muted[index]) return null
    const x = xAt(index) - slot / 2
    return { x: Math.max(pad.left, x), width: slot }
  }).filter(Boolean)
})

function isMissing(value) {
  return value === null || value === undefined || value === ''
}

const plotted = computed(() => lines.value.map((line) => {
  const dots = (line.values || []).map((value, index) => (
    isMissing(value) ? null : { x: xAt(index), y: yAt(value), value }
  ))
  const segments = []
  let current = []
  for (const dot of dots) {
    if (!dot) {
      if (current.length) segments.push(current)
      current = []
      continue
    }
    current.push(dot)
  }
  if (current.length) segments.push(current)
  const path = segments.map((segment) => `M${segment.map((point) => `${point.x},${point.y}`).join(' L')}`).join(' ')
  const visible = dots.filter(Boolean)
  const last = visible[visible.length - 1]
  const first = visible[0]
  const area = props.fill && first && last && segments.length === 1
    ? `${path} L${last.x},${height.value - pad.bottom} L${first.x},${height.value - pad.bottom} Z`
    : ''
  return { ...line, path, area, dots: visible }
}))

const hover = computed(() => {
  const index = hoverIndex.value
  if (index == null || !props.labels[index]) return null
  const x = xAt(index)
  return {
    x,
    left: `${(x / width.value) * 100}%`,
    flip: x / width.value > 0.62,
    label: props.labels[index],
    rows: plotted.value.map((line) => ({
      key: line.key,
      color: line.color,
      label: line.label,
      text: formatTipValue(line, line.values[index]),
    })),
  }
})

function onMove(event) {
  const count = props.labels.length
  if (!count) return
  const rect = event.currentTarget.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * width.value
  if (count === 1) {
    hoverIndex.value = 0
    return
  }
  const span = width.value - pad.left - pad.right
  const ratio = (x - pad.left) / span
  hoverIndex.value = Math.round(Math.min(1, Math.max(0, ratio)) * (count - 1))
}
</script>

<style scoped>
.chart { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 12px 6px; height: 100%; box-sizing: border-box; }
.chart__head { display: flex; justify-content: space-between; gap: 10px; align-items: center; margin-bottom: 4px; min-height: 28px; }
.chart__head h3 { margin: 0; font-size: 14px; font-weight: 600; }
.chart__legend { display: flex; gap: 10px; flex-wrap: wrap; margin-left: auto; }
.chart__key { display: inline-flex; align-items: center; gap: 6px; color: #4b5563; font-size: 12px; }
.chart__key i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.chart__empty { height: 180px; display: grid; place-items: center; color: #9ca3af; font-size: 13px; }
.chart__body { position: relative; }
.chart__svg { width: 100%; display: block; }
.chart__muted { fill: #f8fafc; }
.chart__grid { stroke: #f3f4f6; stroke-width: 1; }
.chart__tick, .chart__xlabel { fill: #9ca3af; font-size: 11px; text-anchor: end; }
.chart__xlabel { text-anchor: middle; }
.chart__line { fill: none; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; }
.chart__area { opacity: 0.12; }
.chart__guide { stroke: #94a3b8; stroke-width: 1; stroke-dasharray: 3 3; pointer-events: none; }
.chart__hit { fill: transparent; cursor: crosshair; }
.chart__tip {
  position: absolute;
  top: 12px;
  z-index: 2;
  min-width: 148px;
  padding: 8px 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  pointer-events: none;
  transform: translateX(8px);
}
.chart__tip--left { transform: translateX(calc(-100% - 8px)); }
.chart__tip strong { display: block; margin-bottom: 6px; font-size: 12px; }
.chart__tip p {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  color: #4b5563;
  font-size: 12px;
}
.chart__tip i { width: 8px; height: 8px; border-radius: 999px; display: inline-block; }
.chart__tip em { margin-left: auto; font-style: normal; color: #111827; font-weight: 600; }
</style>
