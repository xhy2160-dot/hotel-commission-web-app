<template>
  <div class="chart" @mouseleave="hoverIndex = null">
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
    <div v-if="!labels.length" class="chart__empty">暂无数据</div>
    <template v-else>
      <svg :viewBox="`0 0 ${width} ${height}`" class="chart__svg" :style="{ height: `${height}px` }" role="img" @mousemove="onMove">
        <g v-for="(band, index) in mutedBands" :key="`m-${index}`">
          <rect :x="band.x" :y="pad.top" :width="band.width" :height="height - pad.top - pad.bottom" class="chart__muted" />
        </g>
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
          />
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
      <div v-if="hover" class="chart__tip" :class="{ 'chart__tip--left': hover.flip }" :style="{ left: hover.left }">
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
  labels: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  muted: { type: Array, default: () => [] },
  unit: { type: String, default: '¥' },
})

const { bodyEl, width } = useChartBox()
const height = 280
const pad = { top: 10, right: 8, bottom: 26, left: 54 }
const hoverIndex = ref(null)
const lines = computed(() => props.series.filter((item) => item && item.values && props.labels.some((_, index) => Number(item.values[index]) > 0)))
const totals = computed(() => props.labels.map((_, index) => (
  lines.value.reduce((sum, line) => sum + (Number(line.values[index]) || 0), 0)
)))
const maxValue = computed(() => {
  const max = Math.max(0, ...totals.value)
  if (max <= 5) return 5
  const step = 10 ** Math.floor(Math.log10(max))
  return Math.ceil(max / step) * step
})
const yTicks = computed(() => Array.from({ length: 5 }, (_, index) => {
  const value = (maxValue.value / 4) * index
  const y = pad.top + (1 - index / 4) * (height - pad.top - pad.bottom)
  return { value, y, label: formatTick(value) }
}))
const xLabels = computed(() => props.labels.map((text, index) => ({ index, text: formatLabel(text) })))
const mutedBands = computed(() => {
  const count = props.labels.length
  if (!count) return []
  const span = width.value - pad.left - pad.right
  const slot = span / count
  return props.labels.map((_, index) => (
    props.muted[index] ? { x: pad.left + slot * index, width: slot } : null
  )).filter(Boolean)
})

function formatTick(value) {
  let text
  if (Math.abs(value) >= 10000) text = `${(value / 10000).toFixed(value % 10000 ? 1 : 0)}万`
  else if (Number.isInteger(value)) text = value.toLocaleString('zh-CN')
  else text = (Math.round(value * 10) / 10).toLocaleString('zh-CN')
  return props.unit === '¥' ? `¥${text}` : text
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
  return pad.top + (1 - (Number(value) || 0) / max) * (height - pad.top - pad.bottom)
}
const stacks = computed(() => {
  const count = props.labels.length
  const span = width.value - pad.left - pad.right
  const slot = count ? span / count : span
  const barWidth = Math.max(10, Math.min(42, slot * 0.56))
  return props.labels.map((_, index) => {
    const x = xAt(index) - barWidth / 2
    let acc = 0
    const blocks = []
    for (const line of lines.value) {
      const value = Number(line.values[index]) || 0
      const next = acc + value
      const y = yAt(next)
      const heightPx = Math.max(0, yAt(acc) - y)
      if (heightPx > 0) blocks.push({ key: line.key, color: line.color, y, height: heightPx })
      acc = next
    }
    return { x, width: barWidth, blocks }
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
    text: `${props.unit === '¥' ? '¥' : ''}${Number(line.values[index] || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`,
  }))
  rows.push({
    key: 'total',
    color: '#6b7280',
    label: '合计',
    text: `${props.unit === '¥' ? '¥' : ''}${Number(totals.value[index] || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`,
  })
  return { left: `${(x / width.value) * 100}%`, flip: x / width.value > 0.62, label: props.labels[index], rows }
})
function onMove(event) {
  const count = props.labels.length
  if (!count) return
  const rect = event.currentTarget.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * width.value
  const span = width.value - pad.left - pad.right
  const ratio = (x - pad.left) / span
  hoverIndex.value = Math.min(count - 1, Math.max(0, Math.floor(ratio * count)))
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
.chart__grid { stroke: #f3f4f6; stroke-width: 1; }
.chart__muted { fill: #f8fafc; }
.chart__tick, .chart__xlabel { fill: #9ca3af; font-size: 10px; text-anchor: end; }
.chart__xlabel { text-anchor: middle; }
.chart__hit { fill: transparent; cursor: crosshair; }
.chart__tip {
  position: absolute; top: 8px; z-index: 2; min-width: 148px; padding: 8px 10px;
  border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; pointer-events: none;
  transform: translateX(8px);
}
.chart__tip--left { transform: translateX(calc(-100% - 8px)); }
.chart__tip strong { display: block; margin-bottom: 6px; font-size: 12px; }
.chart__tip p { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; color: #4b5563; font-size: 12px; }
.chart__tip i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.chart__tip em { margin-left: auto; font-style: normal; color: #111827; font-weight: 600; }
</style>
