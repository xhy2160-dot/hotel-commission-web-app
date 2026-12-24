/**
 * Overrides /webapp/stats commission with ONYX + TACS scraper totals.
 * Mount BEFORE webappAdminP1, and rename P1 /stats so this handler wins.
 * Does not change mini-program /users or /admin responses.
 */
const fs = require('fs')
const path = require('path')

function num(value) {
    const n = parseFloat(value)
    return Number.isFinite(n) ? n : 0
}

function money(value) {
    return num(value).toFixed(2)
}

function ratio(numer, denom) {
    const d = num(denom)
    if (!d) return null
    return num(numer) / d
}

function dayRange(from, to) {
    if (!from && !to) return null
    const start = from ? new Date(`${from}T00:00:00+08:00`) : new Date('1970-01-01T00:00:00+08:00')
    const end = to ? new Date(`${to}T23:59:59.999+08:00`) : new Date()
    return {
        startSql: `${from || '1970-01-01'} 00:00:00`,
        endSql: `${to || '2099-12-31'} 23:59:59`,
        startDay: from || '1970-01-01',
        endDay: to || '2099-12-31',
        startUnix: Math.floor(start.getTime() / 1000),
        endUnix: Math.floor(end.getTime() / 1000)
    }
}

function pickCol(cols, names) {
    const map = {}
    for (const col of cols) map[String(col).toLowerCase()] = col
    for (const name of names) {
        if (map[name.toLowerCase()]) return map[name.toLowerCase()]
    }
    return null
}

const EXCLUDED_IMPORT_DAYS = ['2026-09-03']
const CANCEL_RE = /取消|cancel+ed|canceled|cancellation/i
const INELIGIBLE_CLOSE_RE = /申诉超时|自动关闭|申诉未通过|不符合返现|无佣金|不可返现/i

function beijingDay(value) {
    if (!value && value !== 0) return null
    if (typeof value === 'number') {
        const ms = value < 1e12 ? value * 1000 : value
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
    }
    const text = String(value).trim()
    const match = text.match(/(\d{4}-\d{2}-\d{2})/)
    if (match && !(value instanceof Date)) return match[1]
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return match ? match[1] : null
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function monthKey(value) {
    const day = beijingDay(value)
    return day ? day.slice(0, 7) : null
}

function inDayRange(day, from, to) {
    if (!day) return false
    if (from && day < from) return false
    if (to && day > to) return false
    return true
}

function monthEnd(month) {
    const [year, mon] = String(month).split('-').map(Number)
    const last = new Date(year, mon, 0).getDate()
    return `${month}-${String(last).padStart(2, '0')}`
}

function eachMonth(from, to) {
    const start = String(from || '').slice(0, 7)
    const end = String(to || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end) || start > end) return []
    const months = []
    let [year, month] = start.split('-').map(Number)
    const [endYear, endMonth] = end.split('-').map(Number)
    while (year < endYear || (year === endYear && month <= endMonth)) {
        months.push(`${year}-${String(month).padStart(2, '0')}`)
        month += 1
        if (month > 12) {
            month = 1
            year += 1
        }
    }
    return months
}

function toCny(amount, currency, rates) {
    const amt = num(amount)
    if (amt === 0) return 0
    const cur = String(currency || 'CNY').trim().toUpperCase()
    if (!cur || cur === 'CNY' || cur === 'RMB') return amt
    const row = rates.find((item) => String(item.target || '').toUpperCase() === cur)
        || rates.find((item) => String(item.base || '').toUpperCase() === cur)
    if (!row || !row.rate) return 0
    if (String(row.base || '').toUpperCase() === 'CNY' || String(row.base || '').toUpperCase() === 'RMB') return amt / row.rate
    if (String(row.target || '').toUpperCase() === 'CNY' || String(row.target || '').toUpperCase() === 'RMB') return amt * row.rate
    return amt / row.rate
}

async function loadRates(sequelize) {
    try {
        const [rows] = await sequelize.query('SELECT base_currency AS base, target_currency AS target, exchange_rate AS rate FROM site_exchange_rate')
        return rows.map((row) => ({ base: row.base, target: row.target, rate: num(row.rate) })).filter((row) => row.rate > 0)
    } catch {
        return []
    }
}

async function tableNames(sequelize) {
    const [rows] = await sequelize.query('SHOW TABLES')
    return rows.map((row) => Object.values(row)[0])
}

async function columnsOf(sequelize, table) {
    const [rows] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\``)
    return rows.map((row) => row.Field)
}

function parseCalc(raw) {
    if (!raw) return []
    try {
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw
        return Array.isArray(data) ? data : []
    } catch {
        return []
    }
}

function confirmKeys(order) {
    const keys = new Set()
    const add = (value) => {
        const text = String(value || '').trim().toUpperCase()
        if (text) keys.add(text)
    }
    add(order?.confirmation_num)
    String(order?.manual_bind || '').split(',').forEach(add)
    return keys
}

function scraperKeys(row) {
    const keys = new Set()
    const add = (value) => {
        const text = String(value || '').trim().toUpperCase()
        if (text) keys.add(text)
    }
    add(row.confirmation_number)
    add(row.confirmation)
    add(row.gnr_num)
    return keys
}

function classifyOrderBucket(order) {
    const status = Number(order?.status)
    const remark = String(order?.remark || '')
    if (status === 1 || status === 2) return 'eligible'
    if (status === 3) return 'ineligible'
    if (status === 4 || status === 0) return 'pending'
    if (CANCEL_RE.test(remark)) return 'cancelled'
    if (status === 5 && (INELIGIBLE_CLOSE_RE.test(remark) || Number(order.appeal_status) === 2)) return 'ineligible'
    if (status === 6) return 'deleted'
    if (status === 5) return 'closed'
    return 'pending'
}

function ineligibleReason(order) {
    const status = Number(order?.status)
    const remark = String(order?.remark || '')
    if (status === 3) return 'appealable'
    if (status === 5 && Number(order.appeal_status) === 2) return 'appeal_rejected'
    if (status === 5 && INELIGIBLE_CLOSE_RE.test(remark)) return 'appeal_timeout'
    return null
}

function isNotCheckedOut(order, today) {
    const checkout = beijingDay(order.check_out_date)
    return Boolean(checkout && today && checkout > today)
}

function rebateDetermined(order) {
    const bucket = classifyOrderBucket(order)
    if (bucket === 'pending') return false
    const status = Number(order.status)
    if (status === 1 || status === 2) {
        return num(order.amount) > 0 || Boolean(order.rebate_calculated_at)
    }
    return true
}

function orderCommissionCny(order, matchedAmount) {
    const snapshot = num(order.commission_cny)
    if (snapshot > 0) return snapshot
    const fromLines = parseCalc(order.calc_detail).reduce((sum, line) => sum + num(line.cny), 0)
    if (fromLines > 0) return fromLines
    return num(matchedAmount)
}

function issuedRebateAt(order) {
    if (![1, 2].includes(Number(order.status))) return null
    return order.rebate_calculated_at || order.updated_at || order.created_at || order.create_time
}

function loadCatalog() {
    const files = [
        path.join(__dirname, 'hotel-groups.json'),
        path.join(__dirname, '..', 'src', 'data', 'hotel-groups.json'),
    ]
    const file = files.find((item) => fs.existsSync(item))
    return file ? JSON.parse(fs.readFileSync(file, 'utf8')) : []
}

function normalize(value) {
    return String(value || '').trim().toLowerCase()
}

function compact(value) {
    return normalize(value).replace(/[\s.\-_'’·]/g, '')
}

function buildMatchers(catalog) {
    const rows = []
    for (const group of catalog) {
        for (const brand of group.brands || []) {
            for (const keyword of brand.keywords || []) {
                rows.push({
                    groupId: group.id,
                    keyword: normalize(keyword),
                    packed: compact(keyword),
                })
            }
        }
    }
    rows.sort((a, b) => (b.packed.length - a.packed.length) || (b.keyword.length - a.keyword.length))
    return rows
}

function classifyGroup(name, matchers) {
    const normal = normalize(name)
    const packed = compact(name)
    if (!normal) return 'unmatched'
    const hits = matchers.filter((row) => (
        (row.keyword && normal.includes(row.keyword))
        || (row.packed && packed.includes(row.packed))
    ))
    hits.sort((a, b) => (b.packed.length - a.packed.length) || (b.keyword.length - a.keyword.length))
    return hits[0]?.groupId || 'unmatched'
}

async function loadScraperRows(sequelize, table, kind, rates) {
    const cols = await columnsOf(sequelize, table)
    const dateCol = pickCol(cols, ['created_at', 'createdAt', 'create_time'])
    const amountCol = kind === 'tacs'
        ? pickCol(cols, ['paid_amt', 'payment_amt', 'commission_amount'])
        : pickCol(cols, ['commission_amount', 'payment_amt', 'paid_amt'])
    const currencyCol = kind === 'tacs'
        ? pickCol(cols, ['paid_curr', 'payment_curr', 'commission_currency'])
        : pickCol(cols, ['commission_currency', 'payment_curr', 'paid_curr'])
    if (!amountCol) return []
    const confirmCol = pickCol(cols, ['confirmation_number', 'confirmation', 'confirm_no', 'confirmation_num'])
    const gnrCol = pickCol(cols, ['gnr_num', 'gnr'])
    const checkoutCol = pickCol(cols, ['departure_date', 'departure', 'check_out_date', 'checkout_date'])
    const hotelCol = pickCol(cols, ['property_name', 'hotel_name', 'hotel_name_cn', 'payor_name', 'hotel'])
    const idCol = pickCol(cols, ['id', 'tacs_id'])
    const select = [
        idCol ? `\`${idCol}\` AS id` : 'NULL AS id',
        dateCol ? `\`${dateCol}\` AS received_at` : 'NULL AS received_at',
        `\`${amountCol}\` AS amount`,
        currencyCol ? `\`${currencyCol}\` AS currency` : "'CNY' AS currency",
        confirmCol ? `\`${confirmCol}\` AS confirmation_number` : 'NULL AS confirmation_number',
        gnrCol ? `\`${gnrCol}\` AS gnr_num` : 'NULL AS gnr_num',
        checkoutCol ? `\`${checkoutCol}\` AS departure_date` : 'NULL AS departure_date',
        hotelCol ? `\`${hotelCol}\` AS property_name` : 'NULL AS property_name',
    ].join(', ')
    const [rows] = await sequelize.query(`SELECT ${select} FROM \`${table}\``)
    return rows.map((row) => ({
        id: `${table}:${row.id}`,
        received_at: row.received_at,
        amount_cny: toCny(row.amount, row.currency, rates),
        confirmation_number: row.confirmation_number,
        gnr_num: row.gnr_num,
        departure_date: row.departure_date,
        property_name: row.property_name,
        excluded: EXCLUDED_IMPORT_DAYS.includes(beijingDay(row.received_at)),
    })).filter((row) => !row.excluded)
}

async function loadOrders(sequelize) {
    const cols = await columnsOf(sequelize, 'site2_user_orders')
    const select = [
        'id',
        pickCol(cols, ['order_no']) ? 'order_no' : 'NULL AS order_no',
        pickCol(cols, ['user_id']) ? 'user_id' : 'NULL AS user_id',
        pickCol(cols, ['confirmation_num']) ? 'confirmation_num' : 'NULL AS confirmation_num',
        pickCol(cols, ['manual_bind']) ? 'manual_bind' : 'NULL AS manual_bind',
        pickCol(cols, ['hotel_name_cn']) ? 'hotel_name_cn' : 'NULL AS hotel_name_cn',
        pickCol(cols, ['hotel_name_en']) ? 'hotel_name_en' : 'NULL AS hotel_name_en',
        pickCol(cols, ['check_out_date']) ? 'check_out_date' : 'NULL AS check_out_date',
        pickCol(cols, ['status']) ? 'status' : '0 AS status',
        pickCol(cols, ['amount']) ? 'amount' : '0 AS amount',
        pickCol(cols, ['commission_cny']) ? 'commission_cny' : 'NULL AS commission_cny',
        pickCol(cols, ['calc_detail']) ? 'calc_detail' : 'NULL AS calc_detail',
        pickCol(cols, ['remark']) ? 'remark' : 'NULL AS remark',
        pickCol(cols, ['rebate_calculated_at']) ? 'rebate_calculated_at' : 'NULL AS rebate_calculated_at',
        pickCol(cols, ['created_at']) ? 'created_at' : 'NULL AS created_at',
        pickCol(cols, ['create_time']) ? 'create_time' : 'NULL AS create_time',
        pickCol(cols, ['updated_at', 'updatedAt']) ? `\`${pickCol(cols, ['updated_at', 'updatedAt'])}\` AS updated_at` : 'NULL AS updated_at',
    ].join(', ')
    const [rows] = await sequelize.query(`SELECT ${select} FROM site2_user_orders`)
    try {
        const [appeals] = await sequelize.query(
            `SELECT hotel_order_id, status FROM site_hotel_order_appeal ORDER BY id ASC`
        )
        const latest = new Map()
        for (const appeal of appeals) latest.set(Number(appeal.hotel_order_id), appeal.status)
        for (const row of rows) row.appeal_status = latest.has(Number(row.id)) ? latest.get(Number(row.id)) : null
    } catch {
        for (const row of rows) row.appeal_status = null
    }
    return rows
}

async function loadWithdrawals(sequelize) {
    const items = []
    try {
        const cols = await columnsOf(sequelize, 'site2_user_withdraw_wechat')
        const paidCol = pickCol(cols, ['payout_at', 'paid_at', 'pay_time'])
        const [rows] = await sequelize.query(
            `SELECT amount, status, created_at, ${paidCol ? `\`${paidCol}\` AS paid_at` : 'NULL AS paid_at'} FROM site2_user_withdraw_wechat WHERE status=2`
        )
        for (const row of rows) items.push({ channel: 'wechat', status: 2, amount: row.amount, paid_at: row.paid_at || row.created_at })
    } catch (error) { console.error(error) }
    try {
        const cols = await columnsOf(sequelize, 'site2_user_withdraw_alipay')
        const paidCol = pickCol(cols, ['payout_at', 'paid_at', 'pay_time'])
        const [rows] = await sequelize.query(
            `SELECT amount, status, created_at, ${paidCol ? `\`${paidCol}\` AS paid_at` : 'NULL AS paid_at'} FROM site2_user_withdraw_alipay WHERE status=2`
        )
        for (const row of rows) items.push({ channel: 'alipay', status: 2, amount: row.amount, paid_at: row.paid_at || row.created_at })
    } catch (error) { console.error(error) }
    try {
        const cols = await columnsOf(sequelize, 'site_user_withdraw_apply')
        const paidCol = pickCol(cols, ['paid_at', 'payout_at', 'pay_time'])
        const timeCol = pickCol(cols, ['create_time', 'created_at'])
        const [rows] = await sequelize.query(
            `SELECT amount, status, ${timeCol ? `\`${timeCol}\` AS created_at` : 'NULL AS created_at'}, ${paidCol ? `\`${paidCol}\` AS paid_at` : 'NULL AS paid_at'} FROM site_user_withdraw_apply WHERE status=4`
        )
        for (const row of rows) items.push({ channel: 'zelle', status: 4, amount: row.amount, paid_at: row.paid_at || row.created_at })
    } catch (error) { console.error(error) }
    return items
}

function emptyCash(month) {
    return { month, commission: 0, rebate: 0, payout: 0 }
}
function emptyOps(month) {
    return { month, matched_commission: 0, payable_rebate: 0, unmatched_commission: 0, pending_commission: 0, matched_orders: 0, pending_orders: 0 }
}
function emptyStatus(month) {
    return { month, total: 0, eligible: 0, ineligible: 0, cancelled: 0, pending: 0, closed: 0, deleted: 0, not_checked_out: 0, pending_settlement: 0, ineligible_appealable: 0, ineligible_timeout: 0, ineligible_rejected: 0 }
}
function ensure(map, month, factory) {
    if (!map.has(month)) map.set(month, factory(month))
    return map.get(month)
}
function monthSettling(month, pending, today) {
    if (pending > 0) return true
    return monthEnd(month) >= today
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

module.exports = function registerStats(router) {
    const db = require('../models')
    const { sequelize } = db
    const matchers = buildMatchers(loadCatalog())

    router.get('/stats', async (req, res) => {
        try {
            const from = req.query.from || '1970-01-01'
            const to = req.query.to || beijingDay(new Date())
            const group = String(req.query.group || '').trim()
            const today = beijingDay(new Date())
            const rates = await loadRates(sequelize)
            const names = await tableNames(sequelize)
            const scrapers = []
            for (const table of names) {
                const lower = String(table).toLowerCase()
                if (lower.includes('onyx') && !lower.includes('pull')) {
                    scrapers.push(...await loadScraperRows(sequelize, table, 'onyx', rates))
                } else if (lower.includes('tacs')) {
                    scrapers.push(...await loadScraperRows(sequelize, table, 'tacs', rates))
                }
            }
            const orders = await loadOrders(sequelize)
            const withdrawals = await loadWithdrawals(sequelize)

            let userRows = []
            try {
                const [rows] = await sequelize.query(
                    `SELECT id, create_time FROM site_user`
                )
                userRows = rows
            } catch (error) { console.error(error) }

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
            const commissionByOrder = new Map()
            let unassigned = 0
            let unassignedInRange = 0

            for (const row of scrapers) {
                const receivedDay = beijingDay(row.received_at)
                const receivedMonth = receivedDay ? receivedDay.slice(0, 7) : null
                if (receivedMonth && inDayRange(receivedDay, from, to)) {
                    ensure(cash, receivedMonth, emptyCash).commission += num(row.amount_cny)
                }
                let matched = null
                for (const key of scraperKeys(row)) {
                    if (orderByKey.has(key)) {
                        matched = orderByKey.get(key)
                        break
                    }
                }
                if (matched) {
                    commissionByOrder.set(matched.id, num(commissionByOrder.get(matched.id)) + num(row.amount_cny))
                    continue
                }
                const checkout = beijingDay(row.departure_date)
                const groupId = classifyGroup(row.property_name, matchers)
                if (!checkout) {
                    unassigned += num(row.amount_cny)
                    if (inDayRange(receivedDay, from, to) && (!group || groupId === group)) unassignedInRange += num(row.amount_cny)
                    continue
                }
                if (!inDayRange(checkout, from, to)) continue
                if (group && groupId !== group) continue
                ensure(ops, checkout.slice(0, 7), emptyOps).unmatched_commission += num(row.amount_cny)
            }

            for (const order of orders) {
                const issuedDay = beijingDay(issuedRebateAt(order))
                if (issuedDay && inDayRange(issuedDay, from, to)) {
                    ensure(cash, issuedDay.slice(0, 7), emptyCash).rebate += num(order.amount)
                }
                const submitDay = beijingDay(order.created_at || order.create_time)
                if (submitDay && inDayRange(submitDay, from, to)) {
                    const month = submitDay.slice(0, 7)
                    if (!growth.has(month)) growth.set(month, { month, orders: 0, users: 0 })
                    growth.get(month).orders += 1
                }

                const checkout = beijingDay(order.check_out_date)
                if (!checkout || !inDayRange(checkout, from, to)) continue
                const hotelName = order.hotel_name_cn || order.hotel_name_en || ''
                if (group && classifyGroup(hotelName, matchers) !== group) continue
                const month = checkout.slice(0, 7)
                const bucket = classifyOrderBucket(order)
                const statusRow = ensure(statuses, month, emptyStatus)
                statusRow.total += 1
                const awaitingRebate = [1, 2].includes(Number(order.status)) && !rebateDetermined(order)
                if (awaitingRebate && !isNotCheckedOut(order, today)) statusRow.pending_settlement += 1
                else statusRow[bucket] += 1
                if (isNotCheckedOut(order, today)) statusRow.not_checked_out += 1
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

            for (const user of userRows) {
                const day = beijingDay(user.create_time)
                if (!inDayRange(day, from, to)) continue
                const month = day.slice(0, 7)
                if (!growth.has(month)) growth.set(month, { month, orders: 0, users: 0 })
                growth.get(month).users += 1
            }

            for (const item of withdrawals) {
                const day = beijingDay(item.paid_at)
                if (!inDayRange(day, from, to)) continue
                ensure(cash, day.slice(0, 7), emptyCash).payout += num(item.amount)
            }

            const months = eachMonth(from, to)
            const cashflow = months.map((month) => packCash(cash.get(month) || emptyCash(month)))
            const operations = months.map((month) => {
                const row = ops.get(month) || emptyOps(month)
                const statusRow = statuses.get(month) || emptyStatus(month)
                return packOps(row, monthSettling(month, statusRow.pending + row.pending_orders, today))
            })
            const statusMonths = months.map((month) => {
                const row = statuses.get(month) || emptyStatus(month)
                return packStatus(row, monthSettling(month, row.pending_settlement + row.not_checked_out, today))
            })
            const growthMonths = months.map((month) => growth.get(month) || { month, orders: 0, users: 0 })

            let lifetimeCommission = 0
            let lifetimeRebate = 0
            let lifetimePayout = 0
            for (const row of scrapers) lifetimeCommission += num(row.amount_cny)
            for (const order of orders) {
                if ([1, 2].includes(Number(order.status))) lifetimeRebate += num(order.amount)
            }
            for (const item of withdrawals) lifetimePayout += num(item.amount)

            let matchedCommission = 0
            let payableRebate = 0
            for (const order of orders) {
                const hotelName = order.hotel_name_cn || order.hotel_name_en || ''
                if (group && classifyGroup(hotelName, matchers) !== group) continue
                if (!rebateDetermined(order)) continue
                const matchedAmount = orderCommissionCny(order, commissionByOrder.get(order.id))
                if (matchedAmount <= 0) continue
                matchedCommission += matchedAmount
                if ([1, 2].includes(Number(order.status))) payableRebate += num(order.amount)
            }

            const [vipRows] = await sequelize.query('SELECT v.vip_name, v.rebate_rate, COUNT(u.id) AS count FROM site2_app_vip_level v LEFT JOIN site_user u ON u.vip_id=v.id GROUP BY v.id, v.vip_name, v.rebate_rate ORDER BY v.id')

            const merged = months.map((month) => {
                const cashRow = cashflow.find((row) => row.month === month) || packCash(emptyCash(month))
                const growthRow = growthMonths.find((row) => row.month === month) || { orders: 0, users: 0 }
                return {
                    month,
                    commission: cashRow.commission,
                    rebate: cashRow.rebate,
                    payout: cashRow.payout,
                    profit: money(num(cashRow.commission) - num(cashRow.rebate)),
                    orders: growthRow.orders,
                    users: growthRow.users,
                }
            })

            return res.json({
                success: true,
                data: {
                    months: merged,
                    cashflow,
                    operations,
                    statuses: statusMonths,
                    growth: growthMonths,
                    unassigned_commission: money(unassigned),
                    unassigned_commission_range: money(unassignedInRange),
                    lifetime: {
                        commission: money(lifetimeCommission),
                        rebate: money(lifetimeRebate),
                        payout: money(lifetimePayout),
                        wallet_outstanding: money(lifetimeRebate - lifetimePayout),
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
                    vips: vipRows.map((row) => ({ vip_name: row.vip_name, rebate_rate: num(row.rebate_rate), count: Number(row.count || 0) }))
                }
            })
        } catch (error) {
            return res.status(500).json({ success: false, message: error.message || String(error) })
        }
    })

    try {
        require('./webappReturningOrders')(router)
    } catch (error) {
        console.error('webappReturningOrders', error)
    }
}
