/**
 * Monthly returning-customer order stats for /webapp only.
 * Mount after other admin routes:
 *   require('./webappReturningOrders')(router);
 * Does not change GET /stats.
 */
function dayRange(from, to) {
    const start = from ? `${from} 00:00:00` : '1970-01-01 00:00:00'
    const end = to ? `${to} 23:59:59` : '2099-12-31 23:59:59'
    return { startSql: start, endSql: end, from: from || '1970-01-01', to: to || '2099-12-31' }
}

function num(value) {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
}

function ratio(numer, denom, digits) {
    const d = num(denom)
    if (!d) return null
    const factor = 10 ** digits
    return Math.round((num(numer) / d) * factor) / factor
}

function pad(value) {
    return String(value).padStart(2, '0')
}

function beijingToday() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function calendarDays(month) {
    const [year, mon] = String(month).split('-').map(Number)
    return new Date(year, mon, 0).getDate()
}

function monthEnd(month) {
    return `${month}-${pad(calendarDays(month))}`
}

function nextDay(day) {
    const [year, month, date] = String(day).split('-').map(Number)
    const next = new Date(Date.UTC(year, month - 1, date + 1))
    return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
}

function countedDays(month, asOfDay) {
    const start = `${month}-01`
    const end = monthEnd(month)
    const last = asOfDay && asOfDay < end ? asOfDay : end
    if (!asOfDay || last < start) return { days: 0, incomplete: true }
    let days = 0
    let cursor = start
    while (cursor <= last) {
        days += 1
        cursor = nextDay(cursor)
    }
    return { days, incomplete: last < end }
}

function eachMonth(from, to) {
    const start = String(from || '').slice(0, 7)
    const end = String(to || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end) || start > end) return []
    const months = []
    let [year, month] = start.split('-').map(Number)
    const [endYear, endMonth] = end.split('-').map(Number)
    while (year < endYear || (year === endYear && month <= endMonth)) {
        months.push(`${year}-${pad(month)}`)
        month += 1
        if (month > 12) {
            month = 1
            year += 1
        }
    }
    return months
}

function addDays(day, count) {
    let cursor = day
    for (let i = 0; i < count; i += 1) cursor = nextDay(cursor)
    return cursor
}

function weekStartOf(day) {
    const [year, month, date] = String(day).slice(0, 10).split('-').map(Number)
    if (!year || !month || !date) return null
    const utc = new Date(Date.UTC(year, month - 1, date))
    const weekday = utc.getUTCDay() || 7
    utc.setUTCDate(utc.getUTCDate() - weekday + 1)
    return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`
}

function eachWeek(from, to) {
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
    return `${weekStart}～${addDays(weekStart, 6).slice(5)}`
}

function buildPeriods(rows, periods, periodOf, firsts, counted, asOf) {
    const buckets = new Map()
    for (const period of periods) buckets.set(period, { newOrders: 0, returningOrders: 0, returningUsers: new Set() })
    for (const row of rows) {
        const period = periodOf(row)
        const bucket = buckets.get(period)
        if (!bucket) continue
        const firstPeriod = firsts.get(row.user_id)
        if (firstPeriod === period) bucket.newOrders += 1
        else if (firstPeriod && firstPeriod < period) {
            bucket.returningOrders += 1
            bucket.returningUsers.add(row.user_id)
        }
    }
    return periods.map((period) => {
        const bucket = buckets.get(period)
        const newOrders = bucket.newOrders
        const returningOrders = bucket.returningOrders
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
            incomplete
        }
    })
}

async function columnsOf(sequelize, table) {
    const [rows] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\``)
    return rows.map((row) => row.Field)
}

function hasCol(cols, name) {
    return cols.some((col) => String(col).toLowerCase() === String(name).toLowerCase())
}

function pickCol(cols, names) {
    const map = {}
    for (const col of cols) map[String(col).toLowerCase()] = col
    for (const name of names) {
        if (map[String(name).toLowerCase()]) return map[String(name).toLowerCase()]
    }
    return null
}

module.exports = function registerReturningOrders(router) {
    const db = require('../models')
    const { sequelize } = db

    router.get('/stats/returning-orders', async (req, res) => {
        try {
            const today = beijingToday()
            const from = req.query.from || '1970-01-01'
            const to = req.query.to || today
            const range = dayRange(from, to)
            const asOf = today < to ? today : to
            const cols = await columnsOf(sequelize, 'site2_user_orders')
            const timeCol = pickCol(cols, ['created_at', 'createdAt', 'create_time'])
            if (!timeCol) throw new Error('site2_user_orders missing created_at')
            const isUnix = /^create_time$/i.test(timeCol)
            const timeExpr = isUnix ? `FROM_UNIXTIME(\`${timeCol}\`)` : `\`${timeCol}\``
            const orderNoCol = pickCol(cols, ['order_no'])
            const orderNoExpr = orderNoCol
                ? `COALESCE(NULLIF(TRIM(\`${orderNoCol}\`), ''), CONCAT('#', id))`
                : "CONCAT('#', id)"
            const deleteCol = pickCol(cols, ['delete_time', 'deleted_at'])
            const deleteWhere = deleteCol
                ? `AND (\`${deleteCol}\` IS NULL OR CAST(\`${deleteCol}\` AS CHAR) IN ('', '0', '0000-00-00 00:00:00'))`
                : ''

            const [raw] = await sequelize.query(
                `SELECT ${orderNoExpr} AS order_key, user_id, ${timeExpr} AS submitted_at,
                        DATE_FORMAT(${timeExpr}, '%Y-%m') AS month,
                        DATE_FORMAT(${timeExpr}, '%Y-%m-%d') AS day
                 FROM site2_user_orders
                 WHERE (status IS NULL OR status NOT IN (5, 6)) ${deleteWhere}`
            )

            const byKey = new Map()
            for (const row of raw) {
                const key = String(row.order_key || '')
                const userId = Number(row.user_id)
                const stamp = row.submitted_at
                const month = String(row.month || '').slice(0, 7)
                const day = String(row.day || '').slice(0, 10)
                if (!key || !userId || !stamp || !/^\d{4}-\d{2}$/.test(month) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
                const prev = byKey.get(key)
                const time = new Date(stamp).getTime()
                if (!prev || time < prev.time) {
                    byKey.set(key, { user_id: userId, month, week: weekStartOf(day), day, time })
                }
            }

            const tagged = []
            const monthFirsts = new Map()
            const weekFirsts = new Map()
            for (const item of byKey.values()) {
                tagged.push({ user_id: item.user_id, month: item.month, week: item.week, day: item.day })
                const prevMonth = monthFirsts.get(item.user_id)
                if (!prevMonth || item.month < prevMonth) monthFirsts.set(item.user_id, item.month)
                const prevWeek = weekFirsts.get(item.user_id)
                if (item.week && (!prevWeek || item.week < prevWeek)) weekFirsts.set(item.user_id, item.week)
            }
            const inRange = tagged.filter((row) => row.day >= range.from && row.day <= range.to)
            const months = eachMonth(range.from, range.to)
            const weeks = eachWeek(range.from, range.to)
            const dataMonths = buildPeriods(inRange, months, (row) => row.month, monthFirsts, countedDays, asOf)
                .map((row, index) => ({
                    month: months[index],
                    ...row,
                    calendar_days: calendarDays(months[index])
                }))
            const dataWeeks = buildPeriods(inRange, weeks, (row) => row.week, weekFirsts, (week) => {
                const end = addDays(week, 6)
                const last = asOf && asOf < end ? asOf : end
                if (!asOf || last < week) return { days: 0, incomplete: true }
                let days = 0
                let cursor = week
                while (cursor <= last) {
                    days += 1
                    cursor = nextDay(cursor)
                }
                return { days, incomplete: last < end }
            }, asOf).map((row, index) => ({
                week: weeks[index],
                label: weekLabel(weeks[index]),
                ...row,
                calendar_days: 7
            }))

            return res.json({ success: true, data: { as_of: asOf, months: dataMonths, weeks: dataWeeks } })
        } catch (error) {
            return res.status(500).json({ success: false, message: error.message || String(error) })
        }
    })
}
