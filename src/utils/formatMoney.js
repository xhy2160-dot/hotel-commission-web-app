export function formatAmount(value, empty = '-') {
  if (value === null || value === undefined || value === '') return empty
  const n = Number(value)
  if (!Number.isFinite(n)) return empty
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
