<template>
  <div class="orders-page">
    <header class="page-header">
      <h2>经营统计</h2>
    </header>
    <div class="filter-toolbar">
      <label>从 <input v-model="from" type="date" lang="zh-CN" /></label>
      <label>到 <input v-model="to" type="date" lang="zh-CN" /></label>
      <label>酒店集团
        <select v-model="group">
          <option value="">全部集团</option>
          <option v-for="item in HOTEL_GROUPS" :key="item.id" :value="item.id">{{ item.name }}</option>
          <option value="unmatched">未匹配</option>
        </select>
      </label>
      <button class="search-btn" @click="load">查询</button>
      <button class="search-btn ghost" @click="exportRows">导出</button>
    </div>
    <p class="hint">资金收支按实际发生月份；订单经营和返现成功率按退房月份。酒店集团筛选只作用于订单经营和订单状态。实收佣金排除 2026-09-03 历史导入批次。实际出款含微信和支付宝成功提现。7日 / 30日首单率只统计注册已满观察期的用户。无有效分母时显示 —。</p>
    <div class="summary summary--money">
      <div>
        <strong>¥{{ formatYuan(lifetime.commission) }}</strong>
        <span>累计实收佣金</span>
      </div>
      <div>
        <strong>¥{{ formatYuan(lifetime.rebate) }}</strong>
        <span>累计已发放返现</span>
      </div>
      <div>
        <strong>¥{{ formatYuan(lifetime.payout) }}</strong>
        <span>累计实际出款</span>
      </div>
      <div>
        <strong>¥{{ formatYuan(lifetime.wallet_outstanding) }}</strong>
        <span>钱包未出款</span>
      </div>
    </div>
    <div v-if="!loading && summary" class="pies">
      <PieChart
          title="注册后7日首单率"
          subtitle="已满7日观察期的注册用户"
          :center="formatFirstOrderRate(summary.days7)"
          :center-hint="firstOrderRateHint(summary.days7)"
          empty-text="这个范围内没有注册用户"
          :slices="rateSlices(summary.days7, '#2563eb', '#93c5fd')"
      />
      <PieChart
          title="注册后30日首单率"
          subtitle="已满30日观察期的注册用户"
          :center="formatFirstOrderRate(summary.days30)"
          :center-hint="firstOrderRateHint(summary.days30)"
          empty-text="这个范围内没有注册用户"
          :slices="rateSlices(summary.days30, '#d97706', '#fcd34d')"
      />
    </div>
    <LoadingSpinner v-if="loading" />
    <template v-else>
      <h3 class="section-title">月度资金收支</h3>
      <p class="hint">实收佣金按爬虫入账月，含未匹配佣金，并排除 2026-09-03 历史导入批次。已发放返现按进入用户钱包的月份，实际出款按提现成功月，含微信和支付宝。这里只看资金进出和钱包负债，不算订单毛利率。</p>
      <div v-if="cashflow.length" class="charts">
        <TrendChart
            title="月度资金收支"
            subtitle="按实际发生月份，单位人民币"
            :labels="cashLabels"
            :series="cashSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>月份</th>
            <th>实收佣金(¥)</th>
            <th>已发放返现(¥)</th>
            <th>实际出款(¥)</th>
            <th>钱包净增加(¥)</th>
            <th></th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="cashflow.length === 0"><td colspan="6">这个范围内没有资金记录</td></tr>
          <tr v-for="row in cashflow" :key="`cash-${row.month}`">
            <td>{{ row.month }}</td>
            <td>{{ formatAmount(row.commission) }}</td>
            <td>{{ formatAmount(row.rebate) }}</td>
            <td>{{ formatAmount(row.payout) }}</td>
            <td>{{ formatAmount(row.wallet_delta) }}</td>
            <td>
              <router-link :to="`/scrapper-orders`">佣金明细</router-link>
              ·
              <router-link :to="`/withdrawals?from=${row.month}-01&to=${monthEnd(row.month)}`">出款明细</router-link>
            </td>
          </tr>
          </tbody>
          <tfoot v-if="cashflow.length">
            <tr>
              <td>区间合计</td>
              <td>{{ formatAmount(cashTotals.commission) }}</td>
              <td>{{ formatAmount(cashTotals.rebate) }}</td>
              <td>{{ formatAmount(cashTotals.payout) }}</td>
              <td>{{ formatAmount(cashTotals.wallet_delta) }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h3 class="section-title">月度订单经营分析</h3>
      <p class="hint">佣金和返现都归到退房月份。佣金留存率只按已匹配、且返现结果已确定的同一批订单计算。未匹配佣金不进入留存率，但计入整体佣金收入和经营收益。没有退房日期的佣金记为未归属佣金 ¥{{ formatYuan(unassignedCommission) }}。实收佣金排除 2026-09-03 历史导入批次。</p>
      <div v-if="operations.length" class="charts">
        <TrendChart
            title="月度订单经营"
            subtitle="按退房月份，已匹配佣金、整体佣金收入与应付返现"
            :labels="opsLabels"
            :series="opsSeries"
        />
        <TrendChart
            title="佣金留存率"
            subtitle="留存金额 ÷ 已匹配实收佣金"
            :labels="opsLabels"
            :series="opsRateSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>退房月份</th>
            <th>实收佣金(¥)</th>
            <th>对应应付返现(¥)</th>
            <th>佣金留存金额(¥)</th>
            <th>佣金留存率</th>
            <th>返现占佣金比例</th>
            <th>未匹配佣金(¥)</th>
            <th>整体佣金收入(¥)</th>
            <th>经营收益(¥)</th>
            <th></th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="operations.length === 0"><td colspan="10">这个范围内没有退房订单</td></tr>
          <tr v-for="row in operations" :key="`ops-${row.month}`">
            <td>
              {{ row.month }}
              <span v-if="row.settling" class="tag">结算中</span>
            </td>
            <td>{{ formatAmount(row.matched_commission) }}</td>
            <td>{{ formatAmount(row.payable_rebate) }}</td>
            <td>{{ formatAmount(row.retention_amount) }}</td>
            <td>{{ formatPct(row.retention_rate) }}</td>
            <td>{{ formatPct(row.rebate_share) }}</td>
            <td>{{ formatAmount(row.unmatched_commission) }}</td>
            <td>{{ formatAmount(row.overall_commission || row.total_commission) }}</td>
            <td>{{ formatAmount(row.operating_profit) }}</td>
            <td><router-link :to="checkoutOrdersLink(row.month)">订单明细</router-link></td>
          </tr>
          </tbody>
          <tfoot v-if="operations.length">
            <tr>
              <td>区间合计</td>
              <td>{{ formatAmount(opsTotals.matched_commission) }}</td>
              <td>{{ formatAmount(opsTotals.payable_rebate) }}</td>
              <td>{{ formatAmount(opsTotals.retention_amount) }}</td>
              <td>{{ formatPct(opsTotals.retention_rate) }}</td>
              <td>{{ formatPct(opsTotals.rebate_share) }}</td>
              <td>{{ formatAmount(opsTotals.unmatched_commission) }}</td>
              <td>{{ formatAmount(opsTotals.overall_commission) }}</td>
              <td>{{ formatAmount(opsTotals.operating_profit) }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h3 class="section-title">月度订单状态及返现成功率</h3>
      <p class="hint">按退房月份统计用户登记订单。可返现含已返现。尚未退房与已退房待结算分开统计，尚未退房不参与结算完成率。不可返现保留原始状态：可申诉、申诉超时关闭、申诉未通过关闭，可点进订单明细继续看。待确认不计入不可返现。</p>
      <div v-if="statuses.length" class="charts">
        <StackedBarChart
            title="月度订单状态"
            subtitle="按退房月份的互斥状态占比"
            percent
            :labels="statusLabels"
            :series="statusSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>退房月份</th>
            <th>总订单数</th>
            <th>已退房</th>
            <th>可返现</th>
            <th>不可返现</th>
            <th>其中可申诉</th>
            <th>申诉超时关闭</th>
            <th>申诉未通过关闭</th>
            <th>已取消</th>
            <th>尚未退房</th>
            <th>已退房待结算</th>
            <th>关闭</th>
            <th>已删除</th>
            <th>有效订单返现成功率</th>
            <th>结算完成率</th>
            <th></th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="statuses.length === 0"><td colspan="16">这个范围内没有退房订单</td></tr>
          <tr v-for="row in statuses" :key="`st-${row.month}`">
            <td>
              {{ row.month }}
              <span v-if="row.settling" class="tag">结算中</span>
            </td>
            <td>{{ row.total }}</td>
            <td>{{ row.checked_out }}</td>
            <td>{{ countShare(row.eligible, row.eligible_share) }}</td>
            <td>{{ countShare(row.ineligible, row.ineligible_share) }}</td>
            <td><router-link :to="checkoutOrdersLink(row.month, 3)">{{ row.ineligible_appealable }}</router-link></td>
            <td><router-link :to="checkoutOrdersLink(row.month, 5)">{{ row.ineligible_timeout }}</router-link></td>
            <td><router-link :to="checkoutOrdersLink(row.month, 5)">{{ row.ineligible_rejected }}</router-link></td>
            <td>{{ countShare(row.cancelled, row.cancelled_share) }}</td>
            <td>{{ row.not_checked_out }}</td>
            <td>{{ row.pending_settlement }}</td>
            <td>{{ countShare(row.closed, row.closed_share) }}</td>
            <td>{{ countShare(row.deleted, row.deleted_share) }}</td>
            <td>{{ formatPct(row.success_rate) }}</td>
            <td>{{ formatPct(row.completion_rate) }}</td>
            <td><router-link :to="checkoutOrdersLink(row.month)">订单明细</router-link></td>
          </tr>
          </tbody>
        </table>
      </div>

      <h3 class="section-title">用户增长</h3>
      <p class="hint">用户按注册月，订单按提交月。首单率只统计已满观察期的注册队列。</p>
      <div v-if="growth.length" class="charts">
        <TrendChart
            title="月度新增用户与订单"
            subtitle="用户按注册月，订单按提交月"
            :labels="growthLabels"
            :series="countSeries"
        />
        <TrendChart
            title="月度首单率"
            subtitle="已满观察期的注册队列"
            :labels="growthLabels"
            :series="rateSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>月份</th>
            <th>订单量</th>
            <th>新增用户</th>
            <th>7日首单率</th>
            <th>30日首单率</th>
            <th></th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="growth.length === 0"><td colspan="6">这个范围内没有新增用户或订单</td></tr>
          <tr v-for="row in growth" :key="`g-${row.month}`">
            <td>{{ row.month }}</td>
            <td>{{ row.orders }}</td>
            <td>{{ row.users }}</td>
            <td :title="firstOrderRateHint(row.first_order_7d)">{{ formatFirstOrderRate(row.first_order_7d) }}</td>
            <td :title="firstOrderRateHint(row.first_order_30d)">{{ formatFirstOrderRate(row.first_order_30d) }}</td>
            <td><router-link :to="`/user-orders?from=${row.month}-01&to=${monthEnd(row.month)}`">订单明细</router-link></td>
          </tr>
          </tbody>
          <tfoot v-if="growth.length">
            <tr>
              <td>区间合计</td>
              <td>{{ growthTotals.orders }}</td>
              <td>{{ growthTotals.users }}</td>
              <td :title="firstOrderRateHint(growthTotals.first_order_7d)">{{ formatFirstOrderRate(growthTotals.first_order_7d) }}</td>
              <td :title="firstOrderRateHint(growthTotals.first_order_30d)">{{ formatFirstOrderRate(growthTotals.first_order_30d) }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h3 class="section-title">月度老客订单及留存分析</h3>
      <p class="hint">当月首次下单=新客，上月或之前下过单=老客，关闭和已删除订单不计入，未结束月份的日均按已过天数计算</p>
      <div v-if="returningMonths.length" class="charts charts--cohort">
        <StackedBarChart
            title="月度新老客订单"
            subtitle="按提交月拆分新客订单和老客订单"
            :labels="returningLabels"
            :series="returningStackSeries"
        />
        <TrendChart
            title="老客日均订单"
            subtitle="存量客户当月贡献，未结束月份按已统计天数"
            :labels="returningLabels"
            :series="returningDailySeries"
        />
        <TrendChart
            title="月度老客回归率"
            subtitle="当月下单老客 ÷ 月初累计下单用户"
            :labels="returningLabels"
            :series="returningRateSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>月份</th>
            <th>总订单</th>
            <th>新客订单</th>
            <th>老客订单</th>
            <th>老客日均订单</th>
            <th>老客贡献占比</th>
            <th>月初累计下单用户</th>
            <th>当月回归老客人数</th>
            <th>老客回归率</th>
            <th>回归老客人均订单</th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="returningMonths.length === 0"><td colspan="10">这个范围内没有有效订单</td></tr>
          <tr v-for="row in returningMonths" :key="`ret-${row.month}`">
            <td>
              {{ row.month }}
              <span v-if="row.incomplete" class="tag">未结束</span>
            </td>
            <td>{{ row.total_orders }}</td>
            <td>{{ row.new_orders }}</td>
            <td>{{ row.returning_orders }}</td>
            <td>{{ formatDaily(row.returning_daily) }}</td>
            <td>{{ formatShare(row.returning_share) }}</td>
            <td>{{ row.opening_users }}</td>
            <td>{{ row.returning_users }}</td>
            <td>{{ formatShare(row.returning_rate) }}</td>
            <td>{{ formatPerUser(row.returning_per_user) }}</td>
          </tr>
          </tbody>
        </table>
      </div>
      <h3 class="section-title">周度老客订单及留存分析</h3>
      <p class="hint">当周首次下单=新客，上周或之前下过单=老客，关闭和已删除订单不计入，未结束周的日均按已过天数计算。周从周一开始。</p>
      <div v-if="returningWeeks.length" class="charts charts--cohort">
        <StackedBarChart
            title="周度新老客订单"
            subtitle="按提交周拆分新客订单和老客订单"
            :labels="returningWeekLabels"
            :series="returningWeekStackSeries"
        />
        <TrendChart
            title="老客日均订单"
            subtitle="存量客户当周贡献，未结束周按已统计天数"
            :labels="returningWeekLabels"
            :series="returningWeekDailySeries"
        />
        <TrendChart
            title="周度老客回归率"
            subtitle="当周下单老客 ÷ 周初累计下单用户"
            :labels="returningWeekLabels"
            :series="returningWeekRateSeries"
        />
      </div>
      <div class="table-container">
        <table>
          <thead>
          <tr>
            <th>周</th>
            <th>总订单</th>
            <th>新客订单</th>
            <th>老客订单</th>
            <th>老客日均订单</th>
            <th>老客贡献占比</th>
            <th>周初累计下单用户</th>
            <th>当周回归老客人数</th>
            <th>老客回归率</th>
            <th>回归老客人均订单</th>
          </tr>
          </thead>
          <tbody>
          <tr v-if="returningWeeks.length === 0"><td colspan="10">这个范围内没有有效订单</td></tr>
          <tr v-for="row in returningWeeks" :key="`week-${row.week}`">
            <td>
              {{ row.label || row.week }}
              <span v-if="row.incomplete" class="tag">未结束</span>
            </td>
            <td>{{ row.total_orders }}</td>
            <td>{{ row.new_orders }}</td>
            <td>{{ row.returning_orders }}</td>
            <td>{{ formatDaily(row.returning_daily) }}</td>
            <td>{{ formatShare(row.returning_share) }}</td>
            <td>{{ row.opening_users }}</td>
            <td>{{ row.returning_users }}</td>
            <td>{{ formatShare(row.returning_rate) }}</td>
            <td>{{ formatPerUser(row.returning_per_user) }}</td>
          </tr>
          </tbody>
        </table>
      </div>
      <h3>会员等级分布</h3>
      <div class="table-container">
        <table>
          <thead><tr><th>等级</th><th>返现比例</th><th>用户数</th></tr></thead>
          <tbody>
          <tr v-for="vip in vips" :key="vip.vip_name">
            <td>{{ vip.vip_name }}</td>
            <td>{{ formatRate(vip.rebate_rate) }}</td>
            <td>{{ vip.count }}</td>
          </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { getBusinessStats, getFirstOrderRates, getReturningOrderStats } from '@/api/index.js'
import PieChart from '@/components/PieChart.vue'
import TrendChart from '@/components/TrendChart.vue'
import StackedBarChart from '@/components/StackedBarChart.vue'
import { firstOrderRateHint, formatFirstOrderRate } from '@/utils/firstOrderRates.js'
import { formatDaily, formatPerUser, formatShare } from '@/utils/returningOrderStats.js'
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
const loading = ref(false)
const cashflow = ref([])
const operations = ref([])
const statuses = ref([])
const growth = ref([])
const returningMonths = ref([])
const returningWeeks = ref([])
const vips = ref([])
const summary = ref(null)
const unassignedCommission = ref(null)
const lifetime = ref({
  commission: null,
  rebate: null,
  payout: null,
  wallet_outstanding: null,
})

const formatRate = (rate) => `${Math.round(Number(rate) * 1000) / 10}%`
function formatYuan(value) {
  return formatAmount(value, '—')
}
function countShare(count, share) {
  return `${count}（${formatPct(share)}）`
}
function checkoutOrdersLink(month, status) {
  const base = `/user-orders?checkout_from=${month}-01&checkout_to=${monthEnd(month)}`
  return status === undefined || status === null || status === '' ? base : `${base}&status=${status}`
}
function sumRate(rows, key) {
  let converted = 0
  let cohort = 0
  for (const row of rows) {
    const item = row[key]
    if (!item) continue
    converted += Number(item.converted || 0)
    cohort += Number(item.cohort || 0)
  }
  return {
    converted,
    cohort,
    rate: cohort > 0 ? Math.round((converted / cohort) * 1000) / 1000 : null,
  }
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
const opsSeries = computed(() => [
  { key: 'commission', label: '已匹配实收佣金', color: '#2563eb', values: operations.value.map((row) => Number(row.matched_commission) || 0) },
  { key: 'overall', label: '整体佣金收入', color: '#1d4ed8', values: operations.value.map((row) => Number(row.overall_commission || row.total_commission) || 0) },
  { key: 'rebate', label: '对应应付返现', color: '#d97706', values: operations.value.map((row) => Number(row.payable_rebate) || 0) },
  { key: 'profit', label: '经营收益', color: '#0f766e', values: operations.value.map((row) => Number(row.operating_profit) || 0) },
])
const opsRateSeries = computed(() => [
  { key: 'retention', label: '佣金留存率%', color: '#2563eb', values: operations.value.map((row) => (row.retention_rate == null ? null : Math.round(row.retention_rate * 1000) / 10)) },
  { key: 'rebate', label: '返现占佣金%', color: '#d97706', values: operations.value.map((row) => (row.rebate_share == null ? null : Math.round(row.rebate_share * 1000) / 10)) },
])
const opsTotals = computed(() => {
  const totals = operations.value.reduce((acc, row) => ({
    matched_commission: acc.matched_commission + Number(row.matched_commission || 0),
    payable_rebate: acc.payable_rebate + Number(row.payable_rebate || 0),
    unmatched_commission: acc.unmatched_commission + Number(row.unmatched_commission || 0),
    total_commission: acc.total_commission + Number(row.total_commission || 0),
    overall_commission: acc.overall_commission + Number(row.overall_commission || row.total_commission || 0),
    operating_profit: acc.operating_profit + Number(row.operating_profit || 0),
  }), { matched_commission: 0, payable_rebate: 0, unmatched_commission: 0, total_commission: 0, overall_commission: 0, operating_profit: 0 })
  const retention = totals.matched_commission - totals.payable_rebate
  return {
    ...totals,
    retention_amount: retention,
    retention_rate: totals.matched_commission ? retention / totals.matched_commission : null,
    rebate_share: totals.matched_commission ? totals.payable_rebate / totals.matched_commission : null,
  }
})
const statusLabels = computed(() => statuses.value.map((row) => row.month))
const statusSeries = computed(() => [
  { key: 'eligible', label: '可返现', color: '#238B45', values: statuses.value.map((row) => Number(row.eligible) || 0) },
  { key: 'ineligible', label: '不可返现', color: '#FFB74D', values: statuses.value.map((row) => Number(row.ineligible) || 0) },
  { key: 'cancelled', label: '已取消', color: '#969696', values: statuses.value.map((row) => Number(row.cancelled) || 0) },
  { key: 'not_checked_out', label: '尚未退房', color: '#93c5fd', values: statuses.value.map((row) => Number(row.not_checked_out) || 0) },
  { key: 'pending_settlement', label: '已退房待结算', color: '#2563eb', values: statuses.value.map((row) => Number(row.pending_settlement) || 0) },
  { key: 'closed', label: '关闭', color: '#6b7280', values: statuses.value.map((row) => Number(row.closed) || 0) },
  { key: 'deleted', label: '已删除', color: '#111827', values: statuses.value.map((row) => Number(row.deleted) || 0) },
])
const growthLabels = computed(() => growth.value.map((row) => row.month))
const countSeries = computed(() => [
  { key: 'users', label: '新增用户', color: '#2563eb', values: growth.value.map((row) => Number(row.users) || 0) },
  { key: 'orders', label: '订单量', color: '#0f766e', values: growth.value.map((row) => Number(row.orders) || 0) },
])
const rateSeries = computed(() => [
  { key: 'd7', label: '7日首单率%', color: '#2563eb', values: growth.value.map((row) => percent(row.first_order_7d)) },
  { key: 'd30', label: '30日首单率%', color: '#d97706', values: growth.value.map((row) => percent(row.first_order_30d)) },
])
const percent = (item) => (item && item.cohort && item.rate !== null && item.rate !== undefined ? Math.round(item.rate * 1000) / 10 : null)
const growthTotals = computed(() => ({
  orders: growth.value.reduce((sum, row) => sum + Number(row.orders || 0), 0),
  users: growth.value.reduce((sum, row) => sum + Number(row.users || 0), 0),
  first_order_7d: sumRate(growth.value, 'first_order_7d'),
  first_order_30d: sumRate(growth.value, 'first_order_30d'),
}))
const returningLabels = computed(() => returningMonths.value.map((row) => row.month))
const returningStackSeries = computed(() => [
  { key: 'returning', label: '老客订单', color: '#2563eb', values: returningMonths.value.map((row) => Number(row.returning_orders) || 0) },
  { key: 'new', label: '新客订单', color: '#93c5fd', values: returningMonths.value.map((row) => Number(row.new_orders) || 0) },
])
const returningDailySeries = computed(() => [
  { key: 'daily', label: '老客日均订单', color: '#0f766e', values: returningMonths.value.map((row) => row.returning_daily) },
])
const returningRateSeries = computed(() => [
  { key: 'rate', label: '老客回归率%', color: '#d97706', values: returningMonths.value.map((row) => (
    row.returning_rate === null || row.returning_rate === undefined ? null : Math.round(row.returning_rate * 1000) / 10
  )) },
])
const returningWeekLabels = computed(() => returningWeeks.value.map((row) => row.label || row.week))
const returningWeekStackSeries = computed(() => [
  { key: 'returning', label: '老客订单', color: '#2563eb', values: returningWeeks.value.map((row) => Number(row.returning_orders) || 0) },
  { key: 'new', label: '新客订单', color: '#93c5fd', values: returningWeeks.value.map((row) => Number(row.new_orders) || 0) },
])
const returningWeekDailySeries = computed(() => [
  { key: 'daily', label: '老客日均订单', color: '#0f766e', values: returningWeeks.value.map((row) => row.returning_daily) },
])
const returningWeekRateSeries = computed(() => [
  { key: 'rate', label: '老客回归率%', color: '#d97706', values: returningWeeks.value.map((row) => (
    row.returning_rate === null || row.returning_rate === undefined ? null : Math.round(row.returning_rate * 1000) / 10
  )) },
])
const registeredUsers = computed(() => growth.value.reduce((sum, row) => sum + Number(row.users || 0), 0))
function rateSlices(item, convertedColor, missedColor) {
  const converted = Number(item?.converted || 0)
  const cohort = Number(item?.cohort || 0)
  return [
    { key: 'converted', label: '期内首单', value: converted, color: convertedColor },
    { key: 'missed', label: '期满未下单', value: Math.max(0, cohort - converted), color: missedColor },
    { key: 'watching', label: '观察中', value: Math.max(0, registeredUsers.value - cohort), color: '#e5e7eb' },
  ]
}

const applyLifetime = (payload) => {
  lifetime.value = {
    commission: payload?.lifetime?.commission ?? payload?.months?.reduce((sum, row) => sum + Number(row.commission || 0), 0) ?? null,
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
    const growthRows = res?.data?.growth || res?.data?.months || []
    growth.value = growthRows.map((row) => ({
      ...row,
      first_order_7d: row.first_order_7d || rateByMonth.get(row.month)?.days7 || { converted: 0, cohort: 0, rate: null },
      first_order_30d: row.first_order_30d || rateByMonth.get(row.month)?.days30 || { converted: 0, cohort: 0, rate: null },
    }))
    for (const row of rateRes?.data?.months || []) {
      if (growth.value.some((item) => item.month === row.month)) continue
      growth.value.push({
        month: row.month,
        orders: 0,
        users: row.users,
        first_order_7d: row.days7,
        first_order_30d: row.days30,
      })
    }
    growth.value.sort((a, b) => String(a.month).localeCompare(String(b.month)))
    summary.value = rateRes?.data || {
      days7: res?.data?.first_order_7d || null,
      days30: res?.data?.first_order_30d || null,
    }
    vips.value = res?.data?.vips || []
    if (res?.data?.lifetime && from.value === '1970-01-01') applyLifetime(res.data)
  } finally {
    loading.value = false
  }
}

const cohortColumns = [
  { key: 'period', label: '周期' },
  { key: 'total_orders', label: '总订单' },
  { key: 'new_orders', label: '新客订单' },
  { key: 'returning_orders', label: '老客订单' },
  { key: 'returning_daily', label: '老客日均订单' },
  { key: 'returning_share', label: '老客贡献占比' },
  { key: 'opening_users', label: '期初累计下单用户' },
  { key: 'returning_users', label: '回归老客人数' },
  { key: 'returning_rate', label: '老客回归率' },
  { key: 'returning_per_user', label: '回归老客人均订单' },
]
function cohortRow(row, period) {
  return {
    period: row.incomplete ? `${period} 未结束` : period,
    total_orders: row.total_orders,
    new_orders: row.new_orders,
    returning_orders: row.returning_orders,
    returning_daily: formatDaily(row.returning_daily),
    returning_share: formatShare(row.returning_share),
    opening_users: row.opening_users,
    returning_users: row.returning_users,
    returning_rate: formatShare(row.returning_rate),
    returning_per_user: formatPerUser(row.returning_per_user),
  }
}
const exportRows = () => {
  downloadWorkbook(exportFileName('经营统计'), [
    {
      name: '累计与首单',
      columns: [
        { key: 'item', label: '项目' },
        { key: 'value', label: '数值' },
      ],
      rows: [
        { item: '查询从', value: from.value },
        { item: '查询到', value: to.value },
        { item: '酒店集团', value: group.value || '全部集团' },
        { item: '累计实收佣金', value: formatYuan(lifetime.value.commission) },
        { item: '累计已发放返现', value: formatYuan(lifetime.value.rebate) },
        { item: '累计实际出款', value: formatYuan(lifetime.value.payout) },
        { item: '钱包未出款', value: formatYuan(lifetime.value.wallet_outstanding) },
        { item: '未归属佣金', value: formatYuan(unassignedCommission.value) },
        { item: '实收佣金口径', value: '含未匹配佣金，排除 2026-09-03 历史导入批次' },
        { item: '实际出款口径', value: '微信和支付宝成功提现，按提现成功月' },
        { item: '注册后7日首单率', value: formatFirstOrderRate(summary.value?.days7) },
        { item: '注册后30日首单率', value: formatFirstOrderRate(summary.value?.days30) },
      ],
    },
    {
      name: '资金收支',
      columns: [
        { key: 'month', label: '月份' },
        { key: 'commission', label: '实收佣金' },
        { key: 'rebate', label: '已发放返现' },
        { key: 'payout', label: '实际出款' },
        { key: 'wallet_delta', label: '钱包净增加' },
      ],
      rows: [
        ...cashflow.value.map((row) => ({
          month: row.month,
          commission: formatAmount(row.commission),
          rebate: formatAmount(row.rebate),
          payout: formatAmount(row.payout),
          wallet_delta: formatAmount(row.wallet_delta),
        })),
        ...(cashflow.value.length ? [{
          month: '区间合计',
          commission: formatAmount(cashTotals.value.commission),
          rebate: formatAmount(cashTotals.value.rebate),
          payout: formatAmount(cashTotals.value.payout),
          wallet_delta: formatAmount(cashTotals.value.wallet_delta),
        }] : []),
      ],
    },
    {
      name: '订单经营',
      columns: [
        { key: 'month', label: '退房月份' },
        { key: 'matched_commission', label: '实收佣金' },
        { key: 'payable_rebate', label: '对应应付返现' },
        { key: 'retention_amount', label: '佣金留存金额' },
        { key: 'retention_rate', label: '佣金留存率' },
        { key: 'rebate_share', label: '返现占佣金比例' },
        { key: 'unmatched_commission', label: '未匹配佣金' },
        { key: 'overall_commission', label: '整体佣金收入' },
        { key: 'operating_profit', label: '经营收益' },
        { key: 'settling', label: '结算状态' },
      ],
      rows: [
        ...operations.value.map((row) => ({
          month: row.month,
          matched_commission: formatAmount(row.matched_commission),
          payable_rebate: formatAmount(row.payable_rebate),
          retention_amount: formatAmount(row.retention_amount),
          retention_rate: formatPct(row.retention_rate),
          rebate_share: formatPct(row.rebate_share),
          unmatched_commission: formatAmount(row.unmatched_commission),
          overall_commission: formatAmount(row.overall_commission || row.total_commission),
          operating_profit: formatAmount(row.operating_profit),
          settling: row.settling ? '结算中' : '已完成',
        })),
        ...(operations.value.length ? [{
          month: '区间合计',
          matched_commission: formatAmount(opsTotals.value.matched_commission),
          payable_rebate: formatAmount(opsTotals.value.payable_rebate),
          retention_amount: formatAmount(opsTotals.value.retention_amount),
          retention_rate: formatPct(opsTotals.value.retention_rate),
          rebate_share: formatPct(opsTotals.value.rebate_share),
          unmatched_commission: formatAmount(opsTotals.value.unmatched_commission),
          overall_commission: formatAmount(opsTotals.value.overall_commission),
          operating_profit: formatAmount(opsTotals.value.operating_profit),
          settling: '',
        }] : []),
      ],
    },
    {
      name: '订单状态',
      columns: [
        { key: 'month', label: '退房月份' },
        { key: 'total', label: '总订单数' },
        { key: 'checked_out', label: '已退房' },
        { key: 'eligible', label: '可返现' },
        { key: 'ineligible', label: '不可返现' },
        { key: 'ineligible_appealable', label: '其中可申诉' },
        { key: 'ineligible_timeout', label: '申诉超时关闭' },
        { key: 'ineligible_rejected', label: '申诉未通过关闭' },
        { key: 'cancelled', label: '已取消' },
        { key: 'not_checked_out', label: '尚未退房' },
        { key: 'pending_settlement', label: '已退房待结算' },
        { key: 'closed', label: '关闭' },
        { key: 'deleted', label: '已删除' },
        { key: 'success_rate', label: '有效订单返现成功率' },
        { key: 'completion_rate', label: '结算完成率' },
        { key: 'settling', label: '结算状态' },
      ],
      rows: statuses.value.map((row) => ({
        month: row.month,
        total: row.total,
        checked_out: row.checked_out,
        eligible: countShare(row.eligible, row.eligible_share),
        ineligible: countShare(row.ineligible, row.ineligible_share),
        ineligible_appealable: row.ineligible_appealable,
        ineligible_timeout: row.ineligible_timeout,
        ineligible_rejected: row.ineligible_rejected,
        cancelled: countShare(row.cancelled, row.cancelled_share),
        not_checked_out: row.not_checked_out,
        pending_settlement: row.pending_settlement,
        closed: countShare(row.closed, row.closed_share),
        deleted: countShare(row.deleted, row.deleted_share),
        success_rate: formatPct(row.success_rate),
        completion_rate: formatPct(row.completion_rate),
        settling: row.settling ? '结算中' : '已完成',
      })),
    },
    {
      name: '用户增长',
      columns: [
        { key: 'month', label: '月份' },
        { key: 'orders', label: '订单量' },
        { key: 'users', label: '新增用户' },
        { key: 'first_order_7d', label: '7日首单率' },
        { key: 'first_order_30d', label: '30日首单率' },
      ],
      rows: [
        ...growth.value.map((row) => ({
          month: row.month,
          orders: row.orders,
          users: row.users,
          first_order_7d: formatFirstOrderRate(row.first_order_7d),
          first_order_30d: formatFirstOrderRate(row.first_order_30d),
        })),
        ...(growth.value.length ? [{
          month: '区间合计',
          orders: growthTotals.value.orders,
          users: growthTotals.value.users,
          first_order_7d: formatFirstOrderRate(growthTotals.value.first_order_7d),
          first_order_30d: formatFirstOrderRate(growthTotals.value.first_order_30d),
        }] : []),
      ],
    },
    { name: '月度老客', columns: cohortColumns, rows: returningMonths.value.map((row) => cohortRow(row, row.month)) },
    { name: '周度老客', columns: cohortColumns, rows: returningWeeks.value.map((row) => cohortRow(row, row.label || row.week)) },
    {
      name: '会员等级',
      columns: [
        { key: 'vip_name', label: '等级' },
        { key: 'rebate_rate', label: '返现比例' },
        { key: 'count', label: '用户数' },
      ],
      rows: vips.value.map((vip) => ({
        vip_name: vip.vip_name,
        rebate_rate: formatRate(vip.rebate_rate),
        count: vip.count,
      })),
    },
  ])
}

onMounted(() => {
  loadLifetime()
  load()
})
</script>

<style scoped>
.orders-page { max-width: 1200px; margin: 0 auto; padding: 24px; }
.filter-toolbar { display: flex; gap: 12px; align-items: center; margin: 16px 0; flex-wrap: wrap; }
.filter-toolbar select { padding: 6px 8px; border: 1px solid #d1d5db; border-radius: 6px; }
.hint { margin: 0 0 12px; color: #6b7280; font-size: 13px; }
.summary { display: grid; gap: 12px; margin-bottom: 16px; }
.summary--money { grid-template-columns: repeat(4, 1fr); }
.pies { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.summary div { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; }
.summary strong { display: block; font-size: 28px; letter-spacing: -0.03em; }
.summary span { color: #6b7280; font-size: 13px; }
tfoot td { font-weight: 600; background: #f8fafc; }
.charts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
.charts > :last-child:nth-child(odd) { grid-column: 1 / -1; }
.charts--cohort > :first-child { grid-column: 1 / -1; }
.charts--cohort > :last-child { grid-column: auto; }
@media (max-width: 900px) {
  .charts, .summary--money, .pies { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 700px) {
  .summary--money, .pies, .charts { grid-template-columns: 1fr; }
  .charts > :last-child { grid-column: auto; }
}
.section-title { margin: 8px 0 8px; font-size: 16px; }
.tag { margin-left: 6px; padding: 1px 6px; border-radius: 999px; background: #fff7ed; color: #c2410c; font-size: 11px; font-weight: 600; }
.search-btn { padding: 8px 14px; border: none; border-radius: 6px; background: #2563eb; color: white; cursor: pointer; }
.search-btn.ghost { background: #fff; color: #111827; border: 1px solid #d1d5db; }
.table-container { overflow-x: auto; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; margin-bottom: 20px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: left; }
a { color: #2563eb; }
</style>
