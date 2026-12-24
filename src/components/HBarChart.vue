<template>
  <div class="hbars">
    <div class="hbars__head">
      <h3>{{ title }}</h3>
      <div class="hbars__legend">
        <span v-for="line in visibleLines" :key="line.key"><i :style="{ background: line.color }" />{{ line.label }}</span>
      </div>
    </div>
    <div v-if="!rows.length" class="hbars__empty">暂无数据</div>
    <div v-else class="hbars__list">
      <div
          v-for="row in rows"
          :key="row.label"
          class="hbars__row"
          :class="{ 'hbars__row--settling': row.muted }"
          @mouseenter="hover = row"
          @mouseleave="hover = null"
      >
        <span class="hbars__label">{{ row.label }}<em v-if="row.muted">结算中</em></span>
        <div class="hbars__track">
          <i
              v-for="part in row.parts"
              :key="part.key"
              :style="{ width: part.pct + '%', background: part.color }"
          >
            <b v-if="part.pct >= 12">{{ part.pct.toFixed(0) }}%</b>
          </i>
        </div>
        <span class="hbars__total">{{ row.total }}单</span>
      </div>
    </div>
    <div v-if="hover" class="hbars__tip">
      <strong>{{ hover.label }}</strong>
      <p v-for="part in hover.detail" :key="part.key">
        <i :style="{ background: part.color }" />
        <span>{{ part.label }}</span>
        <em>{{ part.value }}（{{ part.pct.toFixed(1) }}%）</em>
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  labels: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] },
  muted: { type: Array, default: () => [] },
})

const hover = ref(null)
const lines = computed(() => props.series.filter((item) => item && item.values))
const visibleLines = computed(() => lines.value.filter((line) => (
  props.labels.some((_, index) => Number(line.values[index]) > 0)
)))
const rows = computed(() => props.labels.map((label, index) => {
  const total = visibleLines.value.reduce((sum, line) => sum + (Number(line.values[index]) || 0), 0)
  const detail = visibleLines.value.map((line) => {
    const value = Number(line.values[index]) || 0
    return {
      key: line.key,
      color: line.color,
      pct: total ? (value / total) * 100 : 0,
      value,
      label: line.label,
    }
  })
  const parts = detail.filter((part) => part.pct > 0)
  const text = String(label || '')
  return {
    label: /^\d{4}-\d{2}$/.test(text) ? `${Number(text.slice(5))}月` : text,
    total,
    parts,
    detail,
    muted: Boolean(props.muted[index]),
  }
}))
</script>

<style scoped>
.hbars { position: relative; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px; height: 100%; box-sizing: border-box; }
.hbars__head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; margin-bottom: 10px; }
.hbars__head h3 { margin: 0; font-size: 14px; font-weight: 600; }
.hbars__legend { display: flex; gap: 8px 12px; flex-wrap: wrap; color: #4b5563; font-size: 12px; }
.hbars__legend i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; margin-right: 4px; }
.hbars__empty { height: 180px; display: grid; place-items: center; color: #9ca3af; font-size: 13px; }
.hbars__list { display: grid; gap: 8px; }
.hbars__row { display: grid; grid-template-columns: 72px 1fr 48px; gap: 8px; align-items: center; }
.hbars__row--settling { background: #f8fafc; border-radius: 6px; padding: 4px 6px; margin: 0 -6px; }
.hbars__label, .hbars__total { font-size: 12px; color: #4b5563; }
.hbars__label em { display: block; font-style: normal; color: #9ca3af; font-size: 11px; }
.hbars__total { text-align: right; }
.hbars__track { display: flex; height: 20px; background: #f3f4f6; border-radius: 4px; overflow: hidden; }
.hbars__track i { display: flex; align-items: center; justify-content: center; height: 100%; }
.hbars__track b { color: #fff; font-size: 10px; font-weight: 600; }
.hbars__tip {
  position: absolute; right: 12px; bottom: 12px; min-width: 168px; padding: 8px 10px;
  border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; pointer-events: none;
}
.hbars__tip strong { display: block; margin-bottom: 6px; font-size: 12px; }
.hbars__tip p { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; color: #4b5563; font-size: 12px; }
.hbars__tip i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
.hbars__tip em { margin-left: auto; font-style: normal; color: #111827; font-weight: 600; }
</style>
