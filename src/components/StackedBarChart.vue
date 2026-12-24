<template>
  <div class="chart" :class="{ 'chart--fill': fill }" @mouseleave="hoverIndex = null">
    <div class="chart__head">
      <h3>{{ title }}</h3>
      <div class="chart__legend">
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
        <g v-for="(tick, index) in yTicks" :key="`y-${index}`">
          <line :x1="pad.left" :x2="width - pad.right" :y1="tick.y" :y2="tick.y" class="chart__grid" />
          <text :x="pad.left - 8" :y="tick.y + 4" class="chart__tick">{{ tick.label }}</text>
        </g>
        <g v-for="(stack, index) in stacks" :key="`bar-${index}`">
          <rect
              v-for="block in stack.blocks"
              :key="`${block.key}-${index}`"
              :x="stack.x"
              :y="block.y"
              :width="stack.width"
              :height="block.height"
              :fill="block.color"
              :class="{ 'chart__bar--active': index === hoverIndex }"
          />
        </g>
        <g v-if="hover">
          <line :x1="hover.x" :x2="hover.x" :y1="pad.top" :y2="height - pad.bottom" class="chart__guide" />
        </g>
        <g v-for="label in xLabels" :key="`${label.index}-${label.text}`">
          <text :x="xAt(label.index)" :y="height - 12" text-anchor="middle" class="chart__xlabel">{{ label.text }}</text>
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
  percent: { type: Boolean, default: false },
  unit: { type: String, default: '' },
  fill: { type: Boolean, default: false },
})

const { bodyEl, width, height: boxHeight } = useChartBox()
const height = computed(() => (props.fill ? Math.max(280, boxHeight.value) : 280))
const pad = { top: 12, right: 24, bottom: 34, left: 52 }
const hoverIndex = ref(null)

const lines = computed(() => props.series.filter((item) => item && item.values))

const totals = computed(() => props.labels.map((_, index) => (
  lines.value.reduce((sum, line) => sum + (Number(line.values[index]) || 0), 0)
)))

const maxValue = computed(() => {
  if (props.percent) return 100
  const max = Math.max(0, ...totals.value)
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
  if (props.percent || props.unit === '%') return `${Math.round(value)}%`
  const text = Number.isInteger(value) ? value.toLocaleString('zh-CN') : (Math.round(value * 10) / 10).toLocaleString('zh-CN')
  return props.unit ? `${text}${props.unit}` : text
}

function stackValue(index, raw) {
  if (!props.percent) return Number(raw) || 0
  const total = totals.value[index] || 0
  if (!total) return 0
  return ((Number(raw) || 0) / total) * 100
}

function formatLabel(label) {
  const text = String(label || '')
  if (/^\d{4}-\d{2}$/.test(text)) return `${Number(text.slice(5))}月`
  return text
}

function xAt(index) {
  const count = props.labels.length
  const span = width.value - pad.left - pad.right
  const slot = span / Math.max(count, 1)
  return pad.left + slot * index + slot / 2
}

function yAt(value) {
  const max = maxValue.value || 1
  return pad.top + (1 - (Number(value) || 0) / max) * (height.value - pad.top - pad.bottom)
}

const stacks = computed(() => {
  const count = props.labels.length
  const span = width.value - pad.left - pad.right
  const slot = count ? span / Math.max(count, 1) : span
  const barWidth = Math.max(18, Math.min(64, slot * 0.42))
  return props.labels.map((_, index) => {
    const barX = xAt(index) - barWidth / 2
    let acc = 0
    const blocks = []
    for (const line of lines.value) {
      const value = stackValue(index, line.values[index])
      const next = acc + value
      const y = yAt(next)
      const heightPx = Math.max(0, yAt(acc) - y)
      if (heightPx > 0) {
        blocks.push({ key: line.key, color: line.color, y, height: heightPx })
      }
      acc = next
    }
    return { x: barX, width: barWidth, blocks }
  })
})

const hover = computed(() => {
  const index = hoverIndex.value
  if (index == null || !props.labels[index]) return null
  const x = xAt(index)
  const rows = lines.value.map((line) => ({
    key: line.key,
    color: line.color,
    label: line.label,
    text: props.percent
      ? `${Number(line.values[index] || 0).toLocaleString('zh-CN')}（${stackValue(index, line.values[index]).toFixed(1)}%）`
      : Number(line.values[index] || 0).toLocaleString('zh-CN'),
  }))
  rows.push({
    key: 'total',
    color: '#6b7280',
    label: '合计',
    text: Number(totals.value[index] || 0).toLocaleString('zh-CN'),
  })
  return {
    x,
    left: `${(x / width.value) * 100}%`,
    flip: x / width.value > 0.62,
    label: props.labels[index],
    rows,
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
  const slot = span / count
  hoverIndex.value = Math.min(count - 1, Math.max(0, Math.floor((x - pad.left) / slot)))
}
</script>

<style scoped>
.chart { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 12px 6px; height: 100%; box-sizing: border-box; }
.chart--fill { display: flex; flex-direction: column; }
.chart--fill .chart__body { flex: 1; min-height: 280px; }
.chart__head { display: flex; justify-content: space-between; gap: 10px; align-items: center; margin-bottom: 4px; min-height: 28px; }
.chart__head h3 { margin: 0; font-size: 14px; font-weight: 600; }
.chart__legend { display: flex; gap: 10px; flex-wrap: wrap; margin-left: auto; }
.chart__key { display: inline-flex; align-items: center; gap: 6px; color: #4b5563; font-size: 12px; }
.chart__key i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.chart__empty { height: 180px; display: grid; place-items: center; color: #9ca3af; font-size: 13px; }
.chart__body { position: relative; }
.chart__svg { width: 100%; display: block; }
.chart__grid { stroke: #f3f4f6; stroke-width: 1; }
.chart__tick, .chart__xlabel { fill: #9ca3af; font-size: 10px; text-anchor: end; }
.chart__xlabel { text-anchor: middle; dominant-baseline: hanging; }
.chart__guide { stroke: #94a3b8; stroke-width: 1; stroke-dasharray: 3 3; pointer-events: none; }
.chart__hit { fill: transparent; cursor: crosshair; }
.chart__bar--active { opacity: 0.92; }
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
