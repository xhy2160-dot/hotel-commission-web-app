import { classifyHotel, hotelNameOf } from '@/utils/hotelGroups.js'
import { eachMonth, monthEnd } from '@/utils/range.js'

const CANCEL_RE = /取消|cancel+ed|canceled|cancellation/i
const INELIGIBLE_CLOSE_RE = /申诉超时|自动关闭|申诉未通过|不符合返现|无佣金|不可返现/i

export const STATUS_BUCKETS = [
  { key: 'eligible', label: '可返现' },
  { key: 'ineligible', label: '不可返现' },
  { key: 'cancelled', label: '已取消' },
  { key: 'pending', label: '待确认' },
  { key: 'closed', label: '关闭' },
  { key: 'deleted', label: '已删除' },
]

export function num(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function money(value) {
  return num(value).toFixed(2)
}

export function ratio(numer, denom) {
  const d = num(denom)
  if (!d) return null
  return num(numer) / d
}

export function formatPct(value) {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `${(n * 100).toFixed(1)}%`
}

export function dayKey(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date(ms))
  }
  const text = String(value).trim()
  const match = text.match(/(\d{4}-\d{2}-\d{2})/)
  if (match && !(value instanceof Date)) return match[1]
  const date = value instanceof Date ? value : new Date(text.includes('T') ? text : text.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return match ? match[1] : null
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}

export function monthKey(value) {
  const day = dayKey(value)
  return day ? day.slice(0, 7) : null
}

export function inDayRange(day, from, to) {
  if (!day) return false
  if (from && day < from) return false
  if (to && day > to) return false
  return true
}

export function confirmKeys(order) {
  const keys = new Set()
  const add = (value) => {
    const text = String(value || '').trim().toUpperCase()
    if (text) keys.add(text)
  }
  add(order?.confirmation_num)
  String(order?.manual_bind || '').split(',').forEach(add)
  return keys
}

export function scraperKeys(row) {
  const keys = new Set()
  const add = (value) => {
    const text = String(value || '').trim().toUpperCase()
    if (text) keys.add(text)
  }
  add(row?.confirmation_number)
  add(row?.confirmation)
  add(row?.gnr_num)
  add(row?.confirm_no)
  return keys
}

export function classifyOrderBucket(order) {
  const status = Number(order?.status)
  const remark = String(order?.remark || '')
  if (status === 1 || status === 2) return 'eligible'
  if (status === 3) return 'ineligible'
  if (status === 4 || status === 0) return 'pending'
  if (CANCEL_RE.test(remark)) return 'cancelled'
  if (status === 5 && (INELIGIBLE_CLOSE_RE.test(remark) || Number(order?.appeal_status) === 2)) return 'ineligible'
  if (status === 6) return 'deleted'
  if (status === 5) return 'closed'
  return 'pending'
}

export function ineligibleReason(order) {
  const status = Number(order?.status)
  const remark = String(order?.remark || '')
  if (status === 3) return 'appealable'
  if (status === 5 && Number(order?.appeal_status) === 2) return 'appeal_rejected'
  if (status === 5 && INELIGIBLE_CLOSE_RE.test(remark)) return 'appeal_timeout'
  return null
}

export function isNotCheckedOut(order, today) {
  const checkout = orderCheckoutDay(order)
  return Boolean(checkout && today && checkout > today)
}

export function rebateDetermined(order) {
  const bucket = classifyOrderBucket(order)
  if (bucket === 'pending') return false
  const status = Number(order?.status)
  if (status === 1 || status === 2) {
    return num(order?.amount) > 0 || Boolean(order?.rebate_calculated_at)
  }
  return true
}

export function orderCommissionCny(order, matchedAmount = 0) {
  const snapshot = num(order?.commission_cny)
  if (snapshot > 0) return snapshot
  const lines = Array.isArray(order?.calc_lines) ? order.calc_lines : []
  const fromLines = lines.reduce((sum, line) => sum + num(line.cny), 0)
  if (fromLines > 0) return fromLines
  return num(matchedAmount)
}

export function issuedRebateAt(order) {
  if (![1, 2].includes(Number(order?.status))) return null
  return order.rebate_calculated_at || order.calculated_at || order.cashback_date || order.updated_at || order.updatedAt || order.created_at || order.createdAt || order.submitted_at
}

export function orderCheckoutDay(order) {
  return dayKey(order?.check_out_date)
}

export function groupIdOf(name) {
  return classifyHotel(name).groupId
}

function emptyCash(month) {
  return { month, commission: 0, rebate: 0, payout: 0 }
}

function emptyOps(month) {
  return {
    month,
    matched_commission: 0,
    payable_rebate: 0,
    unmatched_commission: 0,
    pending_commission: 0,
    matched_orders: 0,
    pending_orders: 0,
  }
}

function emptyStatus(month) {
  return {
    month,
    total: 0,
    eligible: 0,
    ineligible: 0,
    cancelled: 0,
    pending: 0,
    closed: 0,
    deleted: 0,
    not_checked_out: 0,
    pending_settlement: 0,
    ineligible_appealable: 0,
    ineligible_timeout: 0,
    ineligible_rejected: 0,
  }
}

function ensure(map, month, factory) {
  if (!map.has(month)) map.set(month, factory(month))
  return map.get(month)
}

function hotelGroupOfOrder(order) {
  return groupIdOf(hotelNameOf(order))
}

function hotelGroupOfScraper(row) {
  return groupIdOf(row.property_name || row.hotel_name || row.payor_name || row.hotel_name_cn || '')
}

function matchesGroup(groupId, selected) {
  if (!selected) return true
  return groupId === selected
}

function packCash(row) {
  return {
    month: row.month,
    commission: money(row.commission),
    rebate: money(row.rebate),
    payout: money(row.payout),
    wallet_delta: money(row.rebate - row.payout),
  }
}

function packOps(row, settling) {
  const retention = row.matched_commission - row.payable_rebate
  const pendingCommission = num(row.pending_commission)
  const overall = row.matched_commission + pendingCommission + row.unmatched_commission
  return {
    month: row.month,
    matched_commission: money(row.matched_commission),
    payable_rebate: money(row.payable_rebate),
    retention_amount: money(retention),
    retention_rate: ratio(retention, row.matched_commission),
    rebate_share: ratio(row.payable_rebate, row.matched_commission),
    unmatched_commission: money(row.unmatched_commission),
    pending_commission: money(pendingCommission),
    total_commission: money(overall),
    overall_commission: money(overall),
    operating_profit: money(retention + row.unmatched_commission),
    matched_orders: row.matched_orders,
    settling,
  }
}

function packStatus(row, settling) {
  const decided = row.eligible + row.ineligible + row.cancelled + row.closed + row.deleted
  const checkedOut = Math.max(0, row.total - row.not_checked_out)
  return {
    month: row.month,
    total: row.total,
    checked_out: checkedOut,
    eligible: row.eligible,
    ineligible: row.ineligible,
    cancelled: row.cancelled,
    pending: row.pending,
    closed: row.closed,
    deleted: row.deleted,
    not_checked_out: row.not_checked_out,
    pending_settlement: row.pending_settlement,
    ineligible_appealable: row.ineligible_appealable,
    ineligible_timeout: row.ineligible_timeout,
    ineligible_rejected: row.ineligible_rejected,
    eligible_share: ratio(row.eligible, row.total),
    ineligible_share: ratio(row.ineligible, row.total),
    cancelled_share: ratio(row.cancelled, row.total),
    pending_share: ratio(row.pending, row.total),
    closed_share: ratio(row.closed, row.total),
    deleted_share: ratio(row.deleted, row.total),
    success_rate: ratio(row.eligible, row.eligible + row.ineligible),
    completion_rate: ratio(decided, checkedOut),
    settling,
  }
}

function monthSettling(month, pending, today) {
  if (pending > 0) return true
  if (!today) return false
  return monthEnd(month) >= today
}

export function buildBusinessStats({
  orders = [],
  scrapers = [],
  withdrawals = [],
  users = [],
  from,
  to,
  group = '',
  today,
} = {}) {
  const selectedGroup = String(group || '').trim()
  const asOf = today || dayKey(new Date())
  const cash = new Map()
  const ops = new Map()
  const statuses = new Map()
  const growth = new Map()

  const orderByKey = new Map()
  for (const order of orders) {
    for (const key of confirmKeys(order)) {
      if (!orderByKey.has(key)) orderByKey.set(key, order)
    }
  }

  const matchedScraperIds = new Set()
  const commissionByOrder = new Map()

  for (const row of scrapers) {
    const receivedDay = dayKey(row.received_at || row.created_at || row.createdAt)
    const receivedMonth = receivedDay ? receivedDay.slice(0, 7) : null
    const amount = num(row.amount_cny ?? row.commission_cny)
    if (receivedMonth && inDayRange(receivedDay, from, to)) {
      ensure(cash, receivedMonth, emptyCash).commission += amount
    }

    let matched = null
    for (const key of scraperKeys(row)) {
      if (orderByKey.has(key)) {
        matched = orderByKey.get(key)
        break
      }
    }
    if (matched) {
      matchedScraperIds.add(row.id ?? row)
      commissionByOrder.set(matched.id, num(commissionByOrder.get(matched.id)) + amount)
      continue
    }

    const checkout = dayKey(row.departure_date || row.departure || row.check_out_date)
    if (!checkout) {
      continue
    }
    if (!inDayRange(checkout, from, to)) continue
    if (!matchesGroup(hotelGroupOfScraper(row), selectedGroup)) continue
    ensure(ops, checkout.slice(0, 7), emptyOps).unmatched_commission += amount
  }

  let unassigned = 0
  let unassignedInRange = 0
  for (const row of scrapers) {
    let matched = false
    for (const key of scraperKeys(row)) {
      if (orderByKey.has(key)) {
        matched = true
        break
      }
    }
    if (matched) continue
    const checkout = dayKey(row.departure_date || row.departure || row.check_out_date)
    if (checkout) continue
    const amount = num(row.amount_cny ?? row.commission_cny)
    unassigned += amount
    const receivedDay = dayKey(row.received_at || row.created_at || row.createdAt)
    if (inDayRange(receivedDay, from, to) && matchesGroup(hotelGroupOfScraper(row), selectedGroup)) {
      unassignedInRange += amount
    }
  }

  for (const order of orders) {
    const issuedAt = issuedRebateAt(order)
    const issuedDay = dayKey(issuedAt)
    if (issuedDay && inDayRange(issuedDay, from, to)) {
      ensure(cash, issuedDay.slice(0, 7), emptyCash).rebate += num(order.amount)
    }

    const checkout = orderCheckoutDay(order)
    const submitMonth = monthKey(order.submitted_at || order.created_at || order.createdAt)
    const submitDay = dayKey(order.submitted_at || order.created_at || order.createdAt)
    if (submitMonth && inDayRange(submitDay, from, to)) {
      if (!growth.has(submitMonth)) growth.set(submitMonth, { month: submitMonth, orders: 0, users: 0 })
      growth.get(submitMonth).orders += 1
    }

    if (!checkout || !inDayRange(checkout, from, to)) continue
    if (!matchesGroup(hotelGroupOfOrder(order), selectedGroup)) continue
    const month = checkout.slice(0, 7)
    const bucket = classifyOrderBucket(order)
    const statusRow = ensure(statuses, month, emptyStatus)
    statusRow.total += 1
    const awaitingRebate = [1, 2].includes(Number(order.status)) && !rebateDetermined(order)
    if (awaitingRebate && !isNotCheckedOut(order, asOf)) statusRow.pending_settlement += 1
    else statusRow[bucket] += 1
    if (isNotCheckedOut(order, asOf)) statusRow.not_checked_out += 1
    else if (bucket === 'pending') statusRow.pending_settlement += 1
    const reason = ineligibleReason(order)
    if (reason === 'appealable') statusRow.ineligible_appealable += 1
    if (reason === 'appeal_timeout') statusRow.ineligible_timeout += 1
    if (reason === 'appeal_rejected') statusRow.ineligible_rejected += 1

    const matchedAmount = orderCommissionCny(order, commissionByOrder.get(order.id))
    if (matchedAmount > 0 && rebateDetermined(order)) {
      const opsRow = ensure(ops, month, emptyOps)
      opsRow.matched_commission += matchedAmount
      opsRow.matched_orders += 1
      if ([1, 2].includes(Number(order.status))) opsRow.payable_rebate += num(order.amount)
    }
    if (matchedAmount > 0 && !rebateDetermined(order)) {
      const opsRow = ensure(ops, month, emptyOps)
      opsRow.pending_orders += 1
      opsRow.pending_commission += matchedAmount
    }
  }

  for (const user of users) {
    const day = dayKey(user.registered_at || user.create_time)
    if (!inDayRange(day, from, to)) continue
    const month = day.slice(0, 7)
    if (!growth.has(month)) growth.set(month, { month, orders: 0, users: 0 })
    growth.get(month).users += 1
  }

  for (const item of withdrawals) {
    const paid = item.paid === true
      || ((item.channel === 'wechat' || item.channel === 'alipay') && Number(item.status) === 2)
      || (item.channel === 'zelle' && Number(item.status) === 4)
    if (!paid) continue
    const day = dayKey(item.paid_at || item.payout_at || item.at || item.created_at)
    if (!inDayRange(day, from, to)) continue
    ensure(cash, day.slice(0, 7), emptyCash).payout += num(item.amount)
  }

  const months = eachMonth(from, to)
  const cashflow = months.map((month) => packCash(cash.get(month) || emptyCash(month)))
  const operations = months.map((month) => {
    const row = ops.get(month) || emptyOps(month)
    const statusRow = statuses.get(month) || emptyStatus(month)
    return packOps(row, monthSettling(month, statusRow.pending + row.pending_orders, asOf))
  })
  const statusMonths = months.map((month) => {
    const row = statuses.get(month) || emptyStatus(month)
    return packStatus(row, monthSettling(month, row.pending_settlement + row.not_checked_out, asOf))
  })
  const growthMonths = months.map((month) => growth.get(month) || { month, orders: 0, users: 0 })

  const lifetimeCash = { commission: 0, rebate: 0, payout: 0 }
  for (const row of scrapers) lifetimeCash.commission += num(row.amount_cny ?? row.commission_cny)
  for (const order of orders) {
    if ([1, 2].includes(Number(order.status))) lifetimeCash.rebate += num(order.amount)
  }
  for (const item of withdrawals) {
    const paid = item.paid === true
      || ((item.channel === 'wechat' || item.channel === 'alipay') && Number(item.status) === 2)
      || (item.channel === 'zelle' && Number(item.status) === 4)
    if (paid) lifetimeCash.payout += num(item.amount)
  }

  let matchedCommission = 0
  let payableRebate = 0
  for (const order of orders) {
    if (selectedGroup && !matchesGroup(hotelGroupOfOrder(order), selectedGroup)) continue
    if (!rebateDetermined(order)) continue
    const matchedAmount = orderCommissionCny(order, commissionByOrder.get(order.id))
    if (matchedAmount <= 0) continue
    matchedCommission += matchedAmount
    if ([1, 2].includes(Number(order.status))) payableRebate += num(order.amount)
  }

  return {
    cashflow,
    operations,
    statuses: statusMonths,
    growth: growthMonths,
    unassigned_commission: money(unassigned),
    unassigned_commission_range: money(unassignedInRange),
    lifetime: {
      commission: money(lifetimeCash.commission),
      rebate: money(lifetimeCash.rebate),
      payout: money(lifetimeCash.payout),
      wallet_outstanding: money(lifetimeCash.rebate - lifetimeCash.payout),
      matched_commission: money(matchedCommission),
      payable_rebate: money(payableRebate),
      retention_amount: money(matchedCommission - payableRebate),
    },
    mapping: {
      eligible: '状态 1 可返现、2 已返现',
      ineligible: '状态 3 可申诉；以及申诉超时或申诉未通过后关闭的订单。明细保留原始状态和关闭原因',
      pending: '状态 0 已提交、4 已提交申诉。尚未退房与已退房待结算分开统计',
      cancelled: '备注含取消/cancelled 的关闭或删除订单',
      closed: '状态 5 关闭，且不是取消，也不是申诉失败或超时关闭',
      deleted: '状态 6 已删除，且备注未标明取消',
      excluded_import_days: '实收佣金排除 2026-09-03 历史导入批次',
    },
  }
}
