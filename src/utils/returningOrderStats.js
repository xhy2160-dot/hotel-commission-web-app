import { eachDay, eachMonth, formatDay, monthEnd, nextDay, parseTime, startOfDay } from './range.js'

const CLOSED_STATUS = 5
const DELETED_STATUS = 6

function text(value) {
  return String(value ?? '').trim()
}

function isDeleted(order) {
  const flag = order?.deleted ?? order?.is_deleted ?? order?.isDeleted
  if (flag === 1 || flag === true || flag === '1') return true
  const stamp = order?.delete_time ?? order?.deleted_at ?? order?.deletedAt
  if (stamp === null || stamp === undefined || stamp === '' || stamp === 0 || stamp === '0') return false
  if (stamp === '0000-00-00 00:00:00') return false
  return true
}

export function isValidReturningOrder(order) {
  if (!order) return false
  const status = Number(order.status)
  if (status === CLOSED_STATUS || status === DELETED_STATUS) return false
  if (isDeleted(order)) return false
  return true
}

export function orderKeyOf(order) {
  return text(order?.order_no) || `#${order?.id ?? ''}`
}

export function orderSubmitAt(order) {
  return parseTime(order?.submitted_at || order?.created_at || order?.createdAt || order?.create_time)
}

export function monthOfDate(date) {
  if (!date) return null
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function addDays(day, count) {
  let cursor = day
  for (let i = 0; i < count; i += 1) cursor = nextDay(cursor)
  return cursor
}

export function weekStartOf(day) {
  const [year, month, date] = String(day).slice(0, 10).split('-').map(Number)
  if (!year || !month || !date) return null
  const utc = new Date(Date.UTC(year, month - 1, date))
  const weekday = utc.getUTCDay() || 7
  utc.setUTCDate(utc.getUTCDate() - weekday + 1)
  const pad = (num) => String(num).padStart(2, '0')
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`
}

export function eachWeek(from, to) {
  const startDay = String(from || '').slice(0, 10)
  const endDay = String(to || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay) || !/^\d{4}-\d{2}-\d{2}$/.test(endDay) || startDay > endDay) return []
  const weeks = []
  let cursor = weekStartOf(startDay)
  const end = weekStartOf(endDay)
  while (cursor && end && cursor <= end) {
    weeks.push(cursor)
    cursor = addDays(cursor, 7)
  }
  return weeks
}

function weekLabel(weekStart) {
  const end = addDays(weekStart, 6)
  return `${weekStart}～${end.slice(5)}`
}

function calendarDays(month) {
  const [year, mon] = String(month).split('-').map(Number)
  return new Date(year, mon, 0).getDate()
}

function countedDays(month, asOfDay) {
  const start = `${month}-01`
  const end = monthEnd(month)
  const last = asOfDay && asOfDay < end ? asOfDay : end
  if (!asOfDay || last < start) return { days: 0, incomplete: true }
  return {
    days: eachDay(start, last).length,
    incomplete: last < end,
  }
}

function ratio(numer, denom, digits = 3) {
  const n = Number(numer)
  const d = Number(denom)
  if (!d) return null
  const factor = 10 ** digits
  return Math.round((n / d) * factor) / factor
}

export function formatShare(value) {
  if (value === null || value === undefined) return '-'
  return `${(Number(value) * 100).toFixed(1)}%`
}

export function formatDaily(value) {
  if (value === null || value === undefined) return '-'
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatPerUser(value) {
  if (value === null || value === undefined) return '-'
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function dedupeValidOrders(orders) {
  const byKey = new Map()
  for (const order of orders || []) {
    if (!isValidReturningOrder(order)) continue
    const at = orderSubmitAt(order)
    if (!at) continue
    const userId = Number(order.user_id)
    if (!userId) continue
    const key = orderKeyOf(order)
    const prev = byKey.get(key)
    if (!prev || at < prev.at || (at.getTime() === prev.at.getTime() && Number(order.id || 0) < Number(prev.id || 0))) {
      const day = formatDay(at)
      byKey.set(key, { id: order.id, user_id: userId, at, month: monthOfDate(at), week: weekStartOf(day), day })
    }
  }
  return [...byKey.values()]
}

export function firstOrderMonthByUser(rows) {
  const firsts = new Map()
  for (const row of rows) {
    const prev = firsts.get(row.user_id)
    if (!prev || row.month < prev) firsts.set(row.user_id, row.month)
  }
  return firsts
}

function firstPeriodByUser(rows, key) {
  const firsts = new Map()
  for (const row of rows) {
    const period = row[key]
    if (!period) continue
    const prev = firsts.get(row.user_id)
    if (!prev || period < prev) firsts.set(row.user_id, period)
  }
  return firsts
}

function buildPeriods(rows, periods, periodOf, firsts, counted, asOf) {
  const buckets = new Map()
  for (const period of periods) buckets.set(period, { orders: [], returningUsers: new Set() })
  for (const row of rows) {
    const period = periodOf(row)
    const bucket = buckets.get(period)
    if (!bucket) continue
    bucket.orders.push(row)
    const firstPeriod = firsts.get(row.user_id)
    if (firstPeriod && firstPeriod < period) bucket.returningUsers.add(row.user_id)
  }
  return periods.map((period) => {
    const bucket = buckets.get(period)
    let newOrders = 0
    let returningOrders = 0
    for (const row of bucket.orders) {
      const firstPeriod = firsts.get(row.user_id)
      if (firstPeriod === period) newOrders += 1
      else if (firstPeriod && firstPeriod < period) returningOrders += 1
    }
    const total = newOrders + returningOrders
    let openingUsers = 0
    for (const firstPeriod of firsts.values()) {
      if (firstPeriod < period) openingUsers += 1
    }
    const returningUsers = bucket.returningUsers.size
    const { days, incomplete } = counted(period, asOf)
    return {
      total_orders: total,
      new_orders: newOrders,
      returning_orders: returningOrders,
      returning_daily: days ? ratio(returningOrders, days, 2) : null,
      returning_share: ratio(returningOrders, total, 3),
      opening_users: openingUsers,
      returning_users: returningUsers,
      returning_rate: ratio(returningUsers, openingUsers, 3),
      returning_per_user: ratio(returningOrders, returningUsers, 2),
      days,
      incomplete,
    }
  })
}

export function buildReturningOrderStats(orders, query = {}, now = new Date()) {
  const rows = dedupeValidOrders(orders)
  const today = formatDay(startOfDay(now))
  const from = query.from || '1970-01-01'
  const to = query.to || today
  const asOf = today < to ? today : to
  const inRange = rows.filter((row) => row.day >= from && row.day <= to)
  const monthFirsts = firstOrderMonthByUser(rows)
  const weekFirsts = firstPeriodByUser(rows, 'week')
  const months = eachMonth(from, to)
  const weeks = eachWeek(from, to)

  return {
    as_of: asOf,
    months: buildPeriods(inRange, months, (row) => row.month, monthFirsts, countedDays, asOf).map((row, index) => ({
      month: months[index],
      ...row,
      calendar_days: calendarDays(months[index]),
    })),
    weeks: buildPeriods(inRange, weeks, (row) => row.week, weekFirsts, (week) => {
      const end = addDays(week, 6)
      const last = asOf && asOf < end ? asOf : end
      if (!asOf || last < week) return { days: 0, incomplete: true }
      return { days: eachDay(week, last).length, incomplete: last < end }
    }, asOf).map((row, index) => ({
      week: weeks[index],
      label: weekLabel(weeks[index]),
      ...row,
      calendar_days: 7,
    })),
  }
}
