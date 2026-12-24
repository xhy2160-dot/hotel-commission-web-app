<template>
  <div class="stats">
    <div class="toolbar">
      <div class="toolbar__dates">
        <input v-model="from" type="date" lang="zh-CN" />
        <span>—</span>
        <input v-model="to" type="date" lang="zh-CN" />
      </div>
      <label v-if="tab === 'ops'" class="toolbar__group">
        <select v-model="group">
          <option value="">全部集团</option>
          <option v-for="item in HOTEL_GROUPS" :key="item.id" :value="item.id">{{ item.name }}</option>
          <option value="unmatched">未匹配</option>
        </select>
      </label>
      <button class="btn" type="button" @click="load">查询</button>
      <button class="btn btn--ghost" type="button" @click="exportRows">导出</button>
      <button class="icon-btn" type="button" title="统计口径" @click="notesOpen = true">i</button>
    </div>

    <div class="tabs">
      <button v-for="item in tabs" :key="item.id" type="button" :class="{ active: tab === item.id }" @click="tab = item.id">
        {{ item.label }}
      </button>
    </div>

    <div v-if="notesOpen" class="modal" @click.self="notesOpen = false">
      <div class="modal__card">
        <h3>统计口径</h3>
        <ul>
          <li>订单经营、订单状态按退房月份；资金收支按实际发生月份；用户与订单增长按注册月 / 提交月。</li>
          <li>整体实收佣金 = 已确定佣金 + 待结算佣金 + 未匹配佣金。留存率只用已匹配且返现结果已确定的订单。</li>
          <li>可返现含已返现。尚未退房不参与结算完成率。待结算含已退房仍待确认、以及可返现但返现尚未算出的订单。</li>
          <li>实收佣金排除 2026-09-03 历史导入批次。实际出款含微信和支付宝成功提现。</li>
          <li>7日 / 30日首单率只统计注册已满观察期的用户。无有效分母显示 —。</li>
        </ul>
        <button class="btn" type="button" @click="notesOpen = false">关闭</button>
      </div>
    </div>

    <LoadingSpinner v-if="loading" />
    <template v-else>
      <section v-if="tab === 'ops'">
        <p class="scope">按退房月份</p>
        <div class="kpis">
          <div><span>整体实收佣金</span><strong>¥{{ formatYuan(opsTotals.overall_commission) }}</strong></div>
          <div><span>对应应付返现</span><strong>¥{{ formatYuan(opsTotals.payable_rebate) }}</strong></div>
          <div><span>佣金净留存</span><strong>¥{{ formatYuan(opsTotals.operating_profit) }}</strong></div>
          <div><span>已匹配佣金留存率</span><strong>{{ formatPct(opsTotals.retention_rate) }}</strong></div>
        </div>
        <div class="grid grid--2">
          <BarChart title="月度佣金经营表现" unit="¥" :labels="opsLabels" :series="opsBarSeries" :muted="opsMuted" />
          <TrendChart title="佣金留存率" unit="%" :labels="opsLabels" :series="opsRateSeries" :muted="opsMuted" />
        </div>
        <div class="grid grid--2">
          <HBarChart title="月度订单状态" :labels="statusLabels" :series="statusSeries" :muted="statusMuted" />
          <div class="card">
            <div class="card__head"><h3>返现成功率与结算完成率</h3></div>
            <div class="rates">
              <div class="rates__head"><span>月份</span><span>成功率</span><span>完成率</span></div>
              <div v-for="row in statuses" :key="`rate-${row.month}`" class="rates__row" :class="{ settling: row.settling }">
                <span>{{ monthLabel(row.month) }}</span>
                <span class="rates__cell">
                  <i class="meter"><b :style="{ width: pctWidth(row.success_rate) }" /></i>
                  <em>{{ formatPct(row.success_rate) }}</em>
                </span>
                <span class="rates__cell">
                  <i class="meter meter--teal"><b :style="{ width: pctWidth(row.completion_rate) }" /></i>
                  <em>{{ formatPct(row.completion_rate) }}</em>
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card__head">
            <h3>明细</h3>
            <button class="btn btn--ghost" type="button" @click="opsDetail = !opsDetail">{{ opsDetail ? '收起明细' : '查看明细' }}</button>
          </div>
        <div v-if="opsDetail" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>月份</th>
                <th>整体佣金</th>
                <th>已匹配佣金</th>
                <th>应付返现</th>
                <th>净留存</th>
                <th>留存率</th>
                <th>待结算佣金</th>
                <th>未匹配佣金</th>
                <th>总订单</th>
                <th>可返现</th>
                <th>不可返现</th>
                <th>已取消</th>
                <th>尚未退房</th>
                <th>待结算</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in opsRows" :key="row.month">
                <tr :class="{ settling: row.settling }">
                  <td>{{ row.month }}<span v-if="row.settling" class="tag">结算中</span></td>
                  <td class="num">{{ formatAmount(row.overall_commission) }}</td>
                  <td class="num">{{ formatAmount(row.matched_commission) }}</td>
                  <td class="num">{{ formatAmount(row.payable_rebate) }}</td>
                  <td class="num">{{ formatAmount(row.operating_profit) }}</td>
                  <td class="num">{{ formatPct(row.retention_rate) }}</td>
                  <td class="num">{{ formatAmount(row.pending_commission) }}</td>
                  <td class="num">{{ formatAmount(row.unmatched_commission) }}</td>
                  <td class="num">{{ row.total }}</td>
                  <td class="num">{{ row.eligible }}</td>
                  <td class="num">{{ row.ineligible }}</td>
                  <td class="num">{{ row.cancelled }}</td>
                  <td class="num">{{ row.not_checked_out }}</td>
                  <td class="num">{{ row.pending_settlement }}</td>
                  <td>
                    <button class="linkish" type="button" @click="toggleRow(row.month)">{{ expanded[row.month] ? '收起' : '展开' }}</button>
                    <router-link :to="checkoutOrdersLink(row.month)">订单</router-link>
                  </td>
                </tr>
                <tr v-if="expanded[row.month]" class="sub">
                  <td colspan="15">
                    可申诉 {{ row.ineligible_appealable }}
                    · 申诉超时关闭 {{ row.ineligible_timeout }}
                    · 申诉未通过关闭 {{ row.ineligible_rejected }}
                    · 关闭 {{ row.closed }}
                    · 已删除 {{ row.deleted }}
                    · 已匹配留存 ¥{{ formatAmount(row.retention_amount) }}
                    · <router-link :to="checkoutOrdersLink(row.month, 3)">可申诉明细</router-link>
                    · <router-link :to="checkoutOrdersLink(row.month, 5)">关闭明细</router-link>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        </div>
      </section>

      <section v-else-if="tab === 'cash'">
        <p class="scope">按发生月份</p>
        <div class="kpis">
          <div>
            <span>实收佣金</span>
            <strong>¥{{ formatYuan(cashTotals.commission) }}</strong>
            <small>累计 ¥{{ formatYuan(lifetime.commission) }}</small>
          </div>
          <div>
            <span>已发放返现</span>
            <strong>¥{{ formatYuan(cashTotals.rebate) }}</strong>
            <small>累计 ¥{{ formatYuan(lifetime.rebate) }}</small>
          </div>
          <div>
            <span>实际出款</span>
            <strong>¥{{ formatYuan(cashTotals.payout) }}</strong>
            <small>累计 ¥{{ formatYuan(lifetime.payout) }}</small>
          </div>
          <div>
            <span>钱包净增加</span>
            <strong>¥{{ formatYuan(cashTotals.wallet_delta) }}</strong>
            <small>钱包未出款 ¥{{ formatYuan(lifetime.wallet_outstanding) }}</small>
          </div>
        </div>
        <TrendChart title="月度资金收支" unit="¥" :labels="cashLabels" :series="cashSeries">
          <template #action>
            <button class="btn btn--ghost" type="button" @click="cashDetail = !cashDetail">{{ cashDetail ? '收起明细' : '查看明细' }}</button>
          </template>
        </TrendChart>
        <div v-if="cashDetail" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>月份</th><th>实收佣金</th><th>已发放返现</th><th>实际出款</th><th>钱包净增加</th><th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in cashflow" :key="row.month">
                <td>{{ row.month }}</td>
                <td class="num">{{ formatAmount(row.commission) }}</td>
                <td class="num">{{ formatAmount(row.rebate) }}</td>
                <td class="num">{{ formatAmount(row.payout) }}</td>
                <td class="num">{{ formatAmount(row.wallet_delta) }}</td>
                <td>
                  <router-link to="/scrapper-orders">佣金</router-link>
                  ·
                  <router-link :to="`/withdrawals?from=${row.month}-01&to=${monthEnd(row.month)}`">出款</router-link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-else-if="tab === 'growth'">
        <p class="scope">用户按注册月 · 订单按提交月</p>
        <div class="kpis">
          <div><span>新增用户</span><strong>{{ growthTotals.users }}</strong></div>
          <div><span>新增订单</span><strong>{{ growthTotals.orders }}</strong></div>
          <div><span>7日首单率</span><strong>{{ formatFirstOrderRate(summary?.days7) }}</strong></div>
          <div><span>30日首单率</span><strong>{{ formatFirstOrderRate(summary?.days30) }}</strong></div>
        </div>
        <div class="grid grid--2">
          <TrendChart title="用户与订单增长" :labels="growthLabels" :series="countSeries" />
          <TrendChart title="首单率" unit="%" :labels="growthLabels" :series="rateSeries" />
        </div>
        <div class="card">
          <div class="card__head">
            <h3>会员等级分布</h3>
            <button class="btn btn--ghost" type="button" @click="growthDetail = !growthDetail">{{ growthDetail ? '收起明细' : '查看明细' }}</button>
          </div>
          <div v-for="vip in vipBars" :key="vip.vip_name" class="vip">
            <span>{{ vip.vip_name }}</span>
            <div class="vip__track"><i :style="{ width: vip.pct + '%', background: vip.color }" /></div>
            <em>{{ vip.count }}人 · {{ vip.pct.toFixed(1) }}%</em>
          </div>
        </div>
        <div v-if="growthDetail" class="table-wrap">
          <table>
            <thead>
              <tr><th>月份</th><th>订单量</th><th>新增用户</th><th>7日首单率</th><th>30日首单率</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="row in growth" :key="row.month">
                <td>{{ row.month }}</td>
                <td class="num">{{ row.orders }}</td>
                <td class="num">{{ row.users }}</td>
                <td class="num">{{ formatFirstOrderRate(row.first_order_7d) }}</td>
                <td class="num">{{ formatFirstOrderRate(row.first_order_30d) }}</td>
                <td><router-link :to="`/user-orders?from=${row.month}-01&to=${monthEnd(row.month)}`">订单</router-link></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-else>
        <div class="scope-row">
          <p class="scope">{{ retainKpis.period }}</p>
          <div class="seg">
            <button type="button" :class="{ active: retainGrain === 'month' }" @click="retainGrain = 'month'">月度</button>
            <button type="button" :class="{ active: retainGrain === 'week' }" @click="retainGrain = 'week'">周度</button>
          </div>
        </div>
        <div class="kpis">
          <div><span>老客订单</span><strong>{{ retainKpis.returning_orders }}</strong></div>
          <div><span>老客贡献占比</span><strong>{{ formatEmptyPct(retainKpis.returning_share) }}</strong></div>
          <div><span>老客日均订单</span><strong>{{ formatDaily(retainKpis.returning_daily) }}</strong></div>
          <div><span>老客回归率</span><strong>{{ formatEmptyPct(retainKpis.returning_rate) }}</strong></div>
        </div>
        <div class="grid grid--retain">
          <StackedBarChart title="新老客订单" unit="单" fill :labels="retainLabels" :series="retainStackSeries">
            <template #action>
              <button class="btn btn--ghost" type="button" @click="retainDetail = !retainDetail">{{ retainDetail ? '收起明细' : '查看明细' }}</button>
            </template>
          </StackedBarChart>
          <div class="stack">
            <TrendChart title="老客日均订单" compact :labels="retainLabels" :series="retainDailySeries" />
            <TrendChart title="老客回归率" unit="%" compact :labels="retainLabels" :series="retainRateSeries" />
          </div>
        </div>
        <div v-if="retainDetail" class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>周期</th><th>总订单</th><th>新客订单</th><th>老客订单</th><th>老客日均</th>
                <th>老客贡献占比</th><th>期初累计下单用户</th><th>回归老客</th><th>回归率</th><th>人均订单</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in retainRows" :key="row.key">
                <td>{{ row.label }}<span v-if="row.incomplete" class="tag">未结束</span></td>
                <td class="num">{{ row.total_orders }}</td>
                <td class="num">{{ row.new_orders }}</td>
                <td class="num">{{ row.returning_orders }}</td>
                <td class="num">{{ formatDaily(row.returning_daily) }}</td>
                <td class="num">{{ formatEmptyPct(row.returning_share) }}</td>
                <td class="num">{{ row.opening_users }}</td>
                <td class="num">{{ row.returning_users }}</td>
                <td class="num">{{ formatEmptyPct(row.returning_rate) }}</td>
                <td class="num">{{ formatPerUser(row.returning_per_user) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { getBusinessStats, getFirstOrderRates, getReturningOrderStats } from '@/api/index.js'
import TrendChart from '@/components/TrendChart.vue'
import StackedBarChart from '@/components/StackedBarChart.vue'
import BarChart from '@/components/BarChart.vue'
import HBarChart from '@/components/HBarChart.vue'
import { formatFirstOrderRate } from '@/utils/firstOrderRates.js'
import { formatDaily, formatPerUser } from '@/utils/returningOrderStats.js'
import { formatPct } from '@/utils/businessStats.js'
import { HOTEL_GROUPS } from '@/utils/hotelGroups.js'
import { lastMonths, monthEnd } from '@/utils/range.js'
import { formatAmount } from '@/utils/formatMoney.js'
import { downloadWorkbook, exportFileName } from '@/utils/exportExcel.js'

const route = useRoute()
const initial = lastMonths(6)
const from = ref(typeof route.query.from === 'string' ? route.query.from : initial.from)
const to = ref(typeof route.query.to === 'string' ? route.query.to : initial.to)
const group = ref(typeof route.query.group === 'string' ? route.query.group : '')
const tab = ref('ops')
const retainGrain = ref('month')
const loading = ref(false)
const notesOpen = ref(false)
const opsDetail = ref(false)
const cashDetail = ref(false)
const growthDetail = ref(false)
const retainDetail = ref(false)
const expanded = reactive({})
const cashflow = ref([])
const operations = ref([])
const statuses = ref([])
const growth = ref([])
const returningMonths = ref([])
const returningWeeks = ref([])
const vips = ref([])
const summary = ref(null)
const unassignedCommission = ref(null)
const lifetime = ref({ commission: null, rebate: null, payout: null, wallet_outstanding: null })
const tabs = [
  { id: 'ops', label: '订单经营' },
  { id: 'cash', label: '资金收支' },
  { id: 'growth', label: '用户增长' },
  { id: 'retain', label: '客户留存' },
]

function formatYuan(value) { return formatAmount(value, '—') }
function formatEmptyPct(value) { return formatPct(value) }
function monthLabel(month) { return `${Number(String(month).slice(5))}月` }
function pctWidth(value) { return value == null ? '0%' : `${Math.max(0, Math.min(100, value * 100))}%` }
function checkoutOrdersLink(month, status) {
  const base = `/user-orders?checkout_from=${month}-01&checkout_to=${monthEnd(month)}`
  return status == null || status === '' ? base : `${base}&status=${status}`
}
function toggleRow(month) { expanded[month] = !expanded[month] }
function sumRate(rows, key) {
  let converted = 0
  let cohort = 0
  for (const row of rows) {
    const item = row[key]
    if (!item) continue
    converted += Number(item.converted || 0)
    cohort += Number(item.cohort || 0)
  }
  return { converted, cohort, rate: cohort > 0 ? Math.round((converted / cohort) * 1000) / 1000 : null }
}

const cashLabels = computed(() => cashflow.value.map((row) => row.month))
const cashSeries = computed(() => [
  { key: 'commission', label: '实收佣金', color: '#2563eb', values: cashflow.value.map((row) => Number(row.commission) || 0) },
  { key: 'rebate', label: '已发放返现', color: '#d97706', values: cashflow.value.map((row) => Number(row.rebate) || 0) },
  { key: 'payout', label: '实际出款', color: '#0f766e', values: cashflow.value.map((row) => Number(row.payout) || 0) },
])
const cashTotals = computed(() => cashflow.value.reduce((acc, row) => ({
  commission: acc.commission + Number(row.commission || 0),
  rebate: acc.rebate + Number(row.rebate || 0),
  payout: acc.payout + Number(row.payout || 0),
  wallet_delta: acc.wallet_delta + Number(row.wallet_delta || 0),
}), { commission: 0, rebate: 0, payout: 0, wallet_delta: 0 }))

const opsLabels = computed(() => operations.value.map((row) => row.month))
const opsMuted = computed(() => operations.value.map((row) => Boolean(row.settling)))
const opsBarSeries = computed(() => [
  { key: 'rebate', label: '对应应付返现', color: '#d97706', values: operations.value.map((row) => Number(row.payable_rebate) || 0) },
  { key: 'retention', label: '已匹配净留存', color: '#0f766e', values: operations.value.map((row) => Number(row.retention_amount) || 0) },
  { key: 'pending', label: '待结算佣金', color: '#cbd5e1', values: operations.value.map((row) => Number(row.pending_commission) || 0) },
  { key: 'unmatched', label: '未匹配佣金', color: '#94a3b8', values: operations.value.map((row) => Number(row.unmatched_commission) || 0) },
])
const opsRateSeries = computed(() => [
  { key: 'retention', label: '佣金留存率%', color: '#2563eb', values: operations.value.map((row) => (row.retention_rate == null ? null : Math.round(row.retention_rate * 1000) / 10)) },
])
const opsTotals = computed(() => {
  const totals = operations.value.reduce((acc, row) => ({
    matched_commission: acc.matched_commission + Number(row.matched_commission || 0),
    payable_rebate: acc.payable_rebate + Number(row.payable_rebate || 0),
    unmatched_commission: acc.unmatched_commission + Number(row.unmatched_commission || 0),
    pending_commission: acc.pending_commission + Number(row.pending_commission || 0),
    overall_commission: acc.overall_commission + Number(row.overall_commission || row.total_commission || 0),
    operating_profit: acc.operating_profit + Number(row.operating_profit || 0),
    retention_amount: acc.retention_amount + Number(row.retention_amount || 0),
  }), { matched_commission: 0, payable_rebate: 0, unmatched_commission: 0, pending_commission: 0, overall_commission: 0, operating_profit: 0, retention_amount: 0 })
  const retention = totals.matched_commission - totals.payable_rebate
  return {
    ...totals,
    retention_rate: totals.matched_commission ? retention / totals.matched_commission : null,
  }
})

const statusByMonth = computed(() => new Map(statuses.value.map((row) => [row.month, row])))
const opsRows = computed(() => operations.value.map((row) => ({ ...row, ...(statusByMonth.value.get(row.month) || {}) })))
const statusLabels = computed(() => statuses.value.map((row) => row.month))
const statusMuted = computed(() => statuses.value.map((row) => Boolean(row.settling)))
const statusSeries = computed(() => [
  { key: 'eligible', label: '可返现', color: '#238B45', values: statuses.value.map((row) => Number(row.eligible) || 0) },
  { key: 'ineligible', label: '不可返现', color: '#FFB74D', values: statuses.value.map((row) => Number(row.ineligible) || 0) },
  { key: 'cancelled', label: '已取消', color: '#969696', values: statuses.value.map((row) => Number(row.cancelled) || 0) },
  { key: 'not_checked_out', label: '尚未退房', color: '#93c5fd', values: statuses.value.map((row) => Number(row.not_checked_out) || 0) },
  { key: 'pending_settlement', label: '待结算', color: '#d1d5db', values: statuses.value.map((row) => Number(row.pending_settlement) || 0) },
  { key: 'closed', label: '关闭', color: '#6b7280', values: statuses.value.map((row) => Number(row.closed) || 0) },
  { key: 'deleted', label: '已删除', color: '#111827', values: statuses.value.map((row) => Number(row.deleted) || 0) },
])

const growthLabels = computed(() => growth.value.map((row) => row.month))
const countSeries = computed(() => [
  { key: 'users', label: '新增用户', color: '#2563eb', values: growth.value.map((row) => Number(row.users) || 0) },
  { key: 'orders', label: '新增订单', color: '#0f766e', values: growth.value.map((row) => Number(row.orders) || 0) },
])
const percent = (item) => (item && item.cohort && item.rate != null ? Math.round(item.rate * 1000) / 10 : null)
const rateSeries = computed(() => [
  { key: 'd7', label: '7日首单率%', color: '#2563eb', values: growth.value.map((row) => percent(row.first_order_7d)) },
  { key: 'd30', label: '30日首单率%', color: '#d97706', values: growth.value.map((row) => percent(row.first_order_30d)) },
])
const growthTotals = computed(() => ({
  orders: growth.value.reduce((sum, row) => sum + Number(row.orders || 0), 0),
  users: growth.value.reduce((sum, row) => sum + Number(row.users || 0), 0),
  first_order_7d: sumRate(growth.value, 'first_order_7d'),
  first_order_30d: sumRate(growth.value, 'first_order_30d'),
}))
function vipColor(name) {
  const text = String(name || '')
  if (text.includes('钻')) return '#38bdf8'
  if (text.includes('金')) return '#d4a017'
  if (text.includes('银')) return '#94a3b8'
  return '#64748b'
}
const vipBars = computed(() => {
  const total = vips.value.reduce((sum, vip) => sum + Number(vip.count || 0), 0)
  return vips.value.map((vip) => ({
    ...vip,
    pct: total ? (Number(vip.count || 0) / total) * 100 : 0,
    color: vipColor(vip.vip_name),
  }))
})

const retainRows = computed(() => (retainGrain.value === 'month' ? returningMonths.value : returningWeeks.value).map((row) => ({
  ...row,
  key: row.month || row.week,
  label: row.label || row.month || row.week,
})))
const retainLabels = computed(() => retainRows.value.map((row) => row.label))
const retainStackSeries = computed(() => [
  { key: 'returning', label: '老客订单', color: '#2563eb', values: retainRows.value.map((row) => Number(row.returning_orders) || 0) },
  { key: 'new', label: '新客订单', color: '#93c5fd', values: retainRows.value.map((row) => Number(row.new_orders) || 0) },
])
const retainDailySeries = computed(() => [
  { key: 'daily', label: '老客日均订单', color: '#0f766e', values: retainRows.value.map((row) => row.returning_daily) },
])
const retainRateSeries = computed(() => [
  { key: 'rate', label: '老客回归率%', color: '#d97706', values: retainRows.value.map((row) => (
    row.returning_rate == null ? null : Math.round(row.returning_rate * 1000) / 10
  )) },
])
const retainKpis = computed(() => {
  const rows = retainRows.value
  const last = rows[rows.length - 1] || {}
  const returning = rows.reduce((sum, row) => sum + Number(row.returning_orders || 0), 0)
  const total = rows.reduce((sum, row) => sum + Number(row.total_orders || 0), 0)
  return {
    period: last.label || last.month || last.week || '',
    returning_orders: last.returning_orders ?? returning,
    returning_share: last.returning_share ?? (total ? returning / total : null),
    returning_daily: last.returning_daily ?? null,
    returning_rate: last.returning_rate ?? null,
  }
})

const applyLifetime = (payload) => {
  lifetime.value = {
    commission: payload?.lifetime?.commission ?? null,
    rebate: payload?.lifetime?.rebate ?? null,
    payout: payload?.lifetime?.payout ?? null,
    wallet_outstanding: payload?.lifetime?.wallet_outstanding ?? null,
  }
}
const loadLifetime = async () => {
  const res = await getBusinessStats({ from: '1970-01-01', to: to.value }).catch(() => ({ data: null }))
  applyLifetime(res?.data)
}
const load = async () => {
  loading.value = true
  try {
    const query = { from: from.value, to: to.value, group: group.value }
    const [res, rateRes, returningRes] = await Promise.all([
      getBusinessStats(query).catch(() => ({ data: null })),
      getFirstOrderRates(query).catch(() => ({ data: null })),
      getReturningOrderStats(query).catch(() => ({ data: null })),
    ])
    returningMonths.value = returningRes?.data?.months || []
    returningWeeks.value = returningRes?.data?.weeks || []
    cashflow.value = res?.data?.cashflow || []
    operations.value = res?.data?.operations || []
    statuses.value = res?.data?.statuses || []
    unassignedCommission.value = res?.data?.unassigned_commission ?? null
    const rateByMonth = new Map((rateRes?.data?.months || []).map((row) => [row.month, row]))
    growth.value = (res?.data?.growth || []).map((row) => ({
      ...row,
      first_order_7d: rateByMonth.get(row.month)?.days7 || { converted: 0, cohort: 0, rate: null },
      first_order_30d: rateByMonth.get(row.month)?.days30 || { converted: 0, cohort: 0, rate: null },
    }))
    for (const row of rateRes?.data?.months || []) {
      if (growth.value.some((item) => item.month === row.month)) continue
      growth.value.push({ month: row.month, orders: 0, users: row.users, first_order_7d: row.days7, first_order_30d: row.days30 })
    }
    growth.value.sort((a, b) => String(a.month).localeCompare(String(b.month)))
    summary.value = rateRes?.data || null
    vips.value = res?.data?.vips || []
  } finally {
    loading.value = false
  }
}

const cohortColumns = [
  { key: 'period', label: '周期' }, { key: 'total_orders', label: '总订单' }, { key: 'new_orders', label: '新客订单' },
  { key: 'returning_orders', label: '老客订单' }, { key: 'returning_daily', label: '老客日均订单' }, { key: 'returning_share', label: '老客贡献占比' },
  { key: 'opening_users', label: '期初累计下单用户' }, { key: 'returning_users', label: '回归老客人数' }, { key: 'returning_rate', label: '老客回归率' },
  { key: 'returning_per_user', label: '回归老客人均订单' },
]
function cohortRow(row, period) {
  return {
    period: row.incomplete ? `${period} 未结束` : period,
    total_orders: row.total_orders, new_orders: row.new_orders, returning_orders: row.returning_orders,
    returning_daily: formatDaily(row.returning_daily), returning_share: formatEmptyPct(row.returning_share),
    opening_users: row.opening_users, returning_users: row.returning_users,
    returning_rate: formatEmptyPct(row.returning_rate), returning_per_user: formatPerUser(row.returning_per_user),
  }
}
const exportRows = () => {
  downloadWorkbook(exportFileName('经营统计'), [
    {
      name: '累计与口径',
      columns: [{ key: 'item', label: '项目' }, { key: 'value', label: '数值' }],
      rows: [
        { item: '查询从', value: from.value }, { item: '查询到', value: to.value },
        { item: '酒店集团', value: group.value || '全部集团' },
        { item: '累计实收佣金', value: formatYuan(lifetime.value.commission) },
        { item: '累计已发放返现', value: formatYuan(lifetime.value.rebate) },
        { item: '累计实际出款', value: formatYuan(lifetime.value.payout) },
        { item: '钱包未出款', value: formatYuan(lifetime.value.wallet_outstanding) },
        { item: '未归属佣金', value: formatYuan(unassignedCommission.value) },
        { item: '注册后7日首单率', value: formatFirstOrderRate(summary.value?.days7) },
        { item: '注册后30日首单率', value: formatFirstOrderRate(summary.value?.days30) },
      ],
    },
    {
      name: '资金收支',
      columns: [
        { key: 'month', label: '月份' }, { key: 'commission', label: '实收佣金' }, { key: 'rebate', label: '已发放返现' },
        { key: 'payout', label: '实际出款' }, { key: 'wallet_delta', label: '钱包净增加' },
      ],
      rows: cashflow.value.map((row) => ({
        month: row.month, commission: formatAmount(row.commission), rebate: formatAmount(row.rebate),
        payout: formatAmount(row.payout), wallet_delta: formatAmount(row.wallet_delta),
      })),
    },
    {
      name: '订单经营',
      columns: [
        { key: 'month', label: '退房月份' }, { key: 'matched_commission', label: '已匹配佣金' }, { key: 'payable_rebate', label: '对应应付返现' },
        { key: 'retention_amount', label: '已匹配留存' }, { key: 'retention_rate', label: '留存率' },         { key: 'pending_commission', label: '待结算佣金' },
        { key: 'unmatched_commission', label: '未匹配佣金' },
        { key: 'overall_commission', label: '整体佣金收入' }, { key: 'operating_profit', label: '佣金净留存' }, { key: 'settling', label: '结算状态' },
      ],
      rows: operations.value.map((row) => ({
        month: row.month, matched_commission: formatAmount(row.matched_commission), payable_rebate: formatAmount(row.payable_rebate),
        retention_amount: formatAmount(row.retention_amount), retention_rate: formatPct(row.retention_rate),
        pending_commission: formatAmount(row.pending_commission),
        unmatched_commission: formatAmount(row.unmatched_commission), overall_commission: formatAmount(row.overall_commission || row.total_commission),
        operating_profit: formatAmount(row.operating_profit), settling: row.settling ? '结算中' : '已完成',
      })),
    },
    {
      name: '订单状态',
      columns: [
        { key: 'month', label: '退房月份' }, { key: 'total', label: '总订单数' }, { key: 'checked_out', label: '已退房' },
        { key: 'eligible', label: '可返现' }, { key: 'ineligible', label: '不可返现' }, { key: 'ineligible_appealable', label: '其中可申诉' },
        { key: 'ineligible_timeout', label: '申诉超时关闭' }, { key: 'ineligible_rejected', label: '申诉未通过关闭' },
        { key: 'cancelled', label: '已取消' }, { key: 'not_checked_out', label: '尚未退房' }, { key: 'pending_settlement', label: '待结算' },
        { key: 'closed', label: '关闭' }, { key: 'deleted', label: '已删除' }, { key: 'success_rate', label: '有效订单返现成功率' },
        { key: 'completion_rate', label: '结算完成率' },
      ],
      rows: statuses.value.map((row) => ({
        ...row, success_rate: formatPct(row.success_rate), completion_rate: formatPct(row.completion_rate),
      })),
    },
    {
      name: '用户增长',
      columns: [
        { key: 'month', label: '月份' }, { key: 'orders', label: '订单量' }, { key: 'users', label: '新增用户' },
        { key: 'first_order_7d', label: '7日首单率' }, { key: 'first_order_30d', label: '30日首单率' },
      ],
      rows: growth.value.map((row) => ({
        month: row.month, orders: row.orders, users: row.users,
        first_order_7d: formatFirstOrderRate(row.first_order_7d), first_order_30d: formatFirstOrderRate(row.first_order_30d),
      })),
    },
    { name: '月度老客', columns: cohortColumns, rows: returningMonths.value.map((row) => cohortRow(row, row.month)) },
    { name: '周度老客', columns: cohortColumns, rows: returningWeeks.value.map((row) => cohortRow(row, row.label || row.week)) },
    {
      name: '会员等级',
      columns: [{ key: 'vip_name', label: '等级' }, { key: 'rebate_rate', label: '返现比例' }, { key: 'count', label: '用户数' }],
      rows: vips.value.map((vip) => ({ vip_name: vip.vip_name, rebate_rate: `${Math.round(Number(vip.rebate_rate) * 1000) / 10}%`, count: vip.count })),
    },
  ])
}

onMounted(() => {
  loadLifetime()
  load()
})
</script>

<style scoped>
.stats { padding: 16px 20px 28px; }
.toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.toolbar__dates { display: flex; align-items: center; gap: 6px; }
.toolbar input, .toolbar select { height: 34px; border: 1px solid #d1d5db; border-radius: 6px; padding: 0 8px; background: #fff; }
.btn { height: 34px; padding: 0 12px; border: none; border-radius: 6px; background: #2563eb; color: #fff; cursor: pointer; }
.btn--ghost { background: #fff; color: #111827; border: 1px solid #d1d5db; }
.icon-btn { width: 34px; height: 34px; border: 1px solid #d1d5db; border-radius: 6px; background: #fff; cursor: pointer; }
.tabs { display: flex; gap: 4px; border-bottom: 1px solid #e5e7eb; margin-bottom: 14px; }
.tabs button { border: 0; background: none; padding: 10px 12px; cursor: pointer; color: #6b7280; }
.tabs button.active { color: #111827; box-shadow: inset 0 -2px 0 #2563eb; font-weight: 600; }
.scope { margin: 0 0 12px; color: #6b7280; font-size: 12px; }
.scope-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.seg { display: flex; border: 1px solid #d1d5db; border-radius: 6px; overflow: hidden; }
.seg button { border: 0; background: #fff; padding: 6px 10px; cursor: pointer; }
.seg button.active { background: #111827; color: #fff; }
.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 12px; }
.kpis--sub strong { font-size: 20px; }
.kpis div, .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; }
.kpis span { display: block; color: #6b7280; font-size: 12px; margin-bottom: 6px; }
.kpis strong { font-size: 26px; letter-spacing: -0.03em; }
.kpis small { display: block; margin-top: 6px; color: #6b7280; font-size: 12px; }
.grid { display: grid; gap: 12px; margin-bottom: 12px; }
.grid--2 { grid-template-columns: 1fr 1fr; }
.grid--2 > * { min-height: 280px; }
.grid--retain { grid-template-columns: 3fr 2fr; align-items: stretch; }
.stack { display: grid; gap: 12px; }
.card { margin-bottom: 12px; }
.card__head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; min-height: 28px; }
.card h3, .card__head h3 { margin: 0; font-size: 14px; }
.rates { display: grid; gap: 0; }
.rates__head, .rates__row { display: grid; grid-template-columns: 48px 1fr 1fr; gap: 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid #f3f4f6; font-size: 13px; }
.rates__head { color: #6b7280; font-size: 12px; }
.rates__row.settling { background: #f8fafc; }
.rates__cell { display: grid; grid-template-columns: 1fr 52px; gap: 8px; align-items: center; }
.meter { display: block; height: 6px; background: #f3f4f6; border-radius: 99px; overflow: hidden; }
.meter b { display: block; height: 100%; background: #2563eb; }
.meter--teal b { background: #0f766e; }
.rates em { font-style: normal; text-align: right; }
.linkish { border: 0; background: none; color: #2563eb; cursor: pointer; padding: 0; margin-right: 8px; }
.table-wrap { max-height: 420px; overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { padding: 8px 10px; border-bottom: 1px solid #f3f4f6; text-align: left; white-space: nowrap; }
thead th { position: sticky; top: 0; background: #fff; z-index: 1; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.settling { background: #f8fafc; }
.sub td { background: #f8fafc; color: #4b5563; }
.tag { margin-left: 6px; color: #9ca3af; font-size: 11px; }
.vip { display: grid; grid-template-columns: 88px 1fr 108px; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 13px; }
.vip__track { height: 8px; background: #f3f4f6; border-radius: 99px; overflow: hidden; }
.vip__track i { display: block; height: 100%; }
.vip em { font-style: normal; text-align: right; color: #4b5563; }
.modal { position: fixed; inset: 0; background: rgba(17,24,39,.35); display: grid; place-items: center; z-index: 30; }
.modal__card { width: min(560px, calc(100vw - 32px)); background: #fff; border-radius: 10px; padding: 18px; }
.modal__card h3 { margin: 0 0 10px; font-size: 16px; }
.modal__card ul { margin: 0 0 14px; padding-left: 18px; color: #4b5563; font-size: 13px; line-height: 1.6; }
@media (max-width: 1100px) {
  .kpis, .grid--2, .grid--retain { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 760px) {
  .kpis, .grid--2, .grid--retain { grid-template-columns: 1fr; }
}
</style>
