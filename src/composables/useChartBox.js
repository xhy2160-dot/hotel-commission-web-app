import { onUnmounted, ref, watch } from 'vue'

export function useChartBox(minWidth = 280) {
  const bodyEl = ref(null)
  const width = ref(720)
  const height = ref(280)
  let observer

  const update = () => {
    if (!bodyEl.value) return
    width.value = Math.max(minWidth, Math.round(bodyEl.value.clientWidth))
    height.value = Math.max(160, Math.round(bodyEl.value.clientHeight))
  }

  watch(bodyEl, (el) => {
    observer?.disconnect()
    observer = null
    if (!el) return
    update()
    observer = new ResizeObserver(update)
    observer.observe(el)
  })

  onUnmounted(() => observer?.disconnect())

  return { bodyEl, width, height }
}
