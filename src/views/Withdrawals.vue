<template>
  <div class="orders-page">
    <header class="page-header">
      <h2>提现记录</h2>
      <button class="search-btn" type="button" @click="exportRows">导出</button>
    </header>
    <p class="hint">关联订单按各订单返现到账时间先进先出分摊。失败或拒绝的提现不占额度。</p>
    <p v-if="pendingOnly" class="hint">当前只看已提交。微信 {{ pendingByType.wechat }} 笔，支付宝 {{ pendingByType.alipay }} 笔。</p>

    <!-- Tab Bar for Switching Withdrawal Methods -->
    <div class="tab-bar">
      <button
          :class="['tab-btn', { active: activeTab === 'alipay' }]"
          @click="handleTabChange('alipay')"
      >
        支付宝<span v-if="pendingByType.alipay" class="tab-count">{{ pendingByType.alipay }}</span>
      </button>
      <button
          :class="['tab-btn', { active: activeTab === 'wechat' }]"
          @click="handleTabChange('wechat')"
      >
        微信<span v-if="pendingByType.wechat" class="tab-count">{{ pendingByType.wechat }}</span>
      </button>
    </div>

    <!-- Search Bar & Filters -->
    <div class="filter-toolbar">
      <div class="search-box">
        <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索流水号/用户/关联订单号..."
            class="search-input"
        />
        <button v-if="searchQuery" @click="searchQuery = ''" class="clear-btn">✕</button>
      </div>

      <!-- Status Select Dropdown -->
      <div class="status-select-wrapper">
        <select v-model="selectedStatus" class="status-select">
          <option value="All">全部状态</option>
          <option
              v-for="(label, key) in statusMap"
              :key="key"
              :value="key"
          >
            {{ label.label }}
          </option>
        </select>
      </div>
    </div>

<!--     Data Table-->
    <WithdrawPopover :isOpen="isPopoverOpen" :data="currentTransaction" @close="isPopoverOpen = false" @save="fetchWithdrawals()" />
    <LoadingSpinner v-if="loading" />
    <div v-if="!loading" class="table-container">
      <DataTable
          :columns="activeColumns"
          :data="filteredData"
          v-model:page="currentPage"
          :limit="limit"
          :total="filteredData.length"
          :enableAction
          @action_btn_click="handleActionClick"
      >
        <template #[`cell(user_id)`]="{ row }">
          <router-link class="order-link" :to="`/users/${row.user_id}`">{{ row.user_id }}</router-link>
        </template>
        <template #[`cell(status)`]="{ row }">
          <span :style="{ color: row.status.color || '#000' }">{{ row.status.label }}</span>
        </template>
        <template #[`cell(order_alloc_text)`]="{ row }">
          <div v-if="row.order_lines?.length" class="alloc">
            <div v-for="line in row.order_lines" :key="line.order_id">
              <router-link class="order-link" :to="`/user-orders/${line.order_id}`">{{ line.order_no }}</router-link>
              <span> ¥{{ formatAmount(line.amount) }}</span>
            </div>
            <div v-if="row.order_unallocated > 0" class="alloc-gap">未匹配 ¥{{ formatAmount(row.order_unallocated) }}</div>
          </div>
          <span v-else-if="row.order_unallocated > 0" class="alloc-gap">未匹配 ¥{{ formatAmount(row.order_unallocated) }}</span>
          <span v-else>-</span>
        </template>

      </DataTable>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import DataTable from "@/components/DataTable.vue"
import { formatRowTime } from "@/utils/formatDate.js"
import { getWithdrawals, getUserOrders } from "@/api/index.js";
import LoadingSpinner from "@/components/LoadingSpinner.vue";
import WithdrawPopover from "@/components/WithdrawPopover.vue";
import { useToast } from '@/composables/useToast';
const { showToast } = useToast();
import { downloadExcel, exportFileName } from '@/utils/exportExcel.js'
import { allocateWithdrawalsFifo, withdrawalKey } from '@/utils/withdrawAllocation.js'
import { formatAmount } from '@/utils/formatMoney.js'



const route = useRoute()
const loading = ref(false);


// --- Active Tab State ---
const activeTab = ref('wechat') // 'alipay' or 'wechat'

// --- Table State ---
const searchQuery = ref('')
const selectedStatus = ref('All')
const currentPage = ref(1)
const limit = 10
const totalItems = ref(0)
const data = ref([])

//popover
const isPopoverOpen = ref(false);
const currentTransaction = ref({})

// Status mapping
const wStatusMap = {
  "-1": { label: "失败", color: "#f56c6c" },          // Danger Red
  "0":  { label: "已提交", color: "#909399" },        // Info Gray
  "1":  { label: "出款中", color: "#e6a23c" },        // Warning Orange
  "2":  { label: "已出款", color: "#67c23a" },        // Success Green
  "3":  { label: "等待用户确认", color: "#409eff" }   // Primary Blue
};

const aStatusMap = {
  "-1": { label: "失败", color: "#f56c6c" },          // Danger Red
  "0":  { label: "已提交", color: "#909399" },        // Info Gray
  "1":  { label: "出款中", color: "#e6a23c" },        // Warning Orange
  "2":  { label: "已出款", color: "#67c23a" }         // Success Green
};

const statusMap = ref(wStatusMap)
// Columns dynamically change based on active tab
const alipayColumns = ref([
  { key: "out_biz_no", label: "ID" },
  { key: "user_id", label: "用户ID" },
  { key: "real_name", label: "姓名" },
  { key: "payee_account", label: "账号" },
  { key: "amount", label: "提现金额 (¥)", format: "money" },
  { key: "order_alloc_text", label: "关联订单" },
  { key: "status", label: "状态" },
  { key: "created_at", label: "申请时间" },
  { key: "paid_at", label: "付款时间" },
])

const wechatColumns = ref([
  { key: "out_bill_no", label: "ID" },
  { key: "user_id", label: "用户ID" },
  { key: "real_name", label: "姓名" },
  { key: "amount", label: "提现金额 (¥)", format: "money" },
  { key: "order_alloc_text", label: "关联订单" },
  { key: "status", label: "状态" },
  { key: "created_at", label: "申请时间" },
  { key: "updated_at", label: "付款时间" },
])

const activeColumns = computed(() => {
  return activeTab.value === 'alipay' ? alipayColumns.value : wechatColumns.value
})

const enableAction = computed(() => {
  // Both tabs now list automated payouts; there is no manual review action.
  return false
})

const allocMap = ref(new Map())
const allByType = ref({ wechat: [], alipay: [] })

const allocationOf = (item, type = activeTab.value) => {
  return allocMap.value.get(withdrawalKey(item, type)) || { lines: [], unallocated: 0, text: '', nos: '' }
}

const decorateRow = (item, type = activeTab.value) => {
  const alloc = allocationOf(item, type)
  return {
    ...item,
    created_at: formatRowTime(item, ['created_at', 'create_time', 'createdAt']),
    updated_at: formatRowTime(item, ['updated_at', 'update_time', 'updatedAt']),
    paid_at: formatRowTime(item, ['payout_at', 'paid_at', 'pay_time', 'paidAt']),
    status: type === 'alipay' ? aStatusMap[item.status] : wStatusMap[item.status],
    actionable: item.status === 0,
    order_lines: alloc.lines,
    order_unallocated: alloc.unallocated,
    order_alloc_text: alloc.text,
    order_nos: alloc.nos,
  }
}

const filteredData = computed(() => {
  if (!activeTab.value) return []
  const keyword = searchQuery.value.trim().toLowerCase()
  return data.value.filter((item) => {
    if (selectedStatus.value !== 'All' && String(item.status) !== String(selectedStatus.value)) return false
    const alloc = allocationOf(item)
    if (!keyword) return true
    const haystack = [
      ...Object.values(item),
      alloc.text,
      alloc.nos,
      ...(alloc.lines || []).map((line) => `${line.order_no} ${line.confirmation_num} ${line.order_id}`),
    ].join(' ').toLowerCase()
    return haystack.includes(keyword)
  }).map((item) => decorateRow(item))
})

const pendingOnly = computed(() => String(route.query.pending) === '1')
const pendingByType = computed(() => ({
  wechat: (allByType.value.wechat || []).filter((item) => Number(item.status) === 0).length,
  alipay: (allByType.value.alipay || []).filter((item) => Number(item.status) === 0).length,
}))

const handleTabChange = (tab) => {
  if (activeTab.value === tab) return
  activeTab.value = tab
  statusMap.value = tab === 'alipay' ? aStatusMap : wStatusMap
  selectedStatus.value = pendingOnly.value ? '0' : 'All'
  currentPage.value = 1
  data.value = allByType.value[tab] || []
  totalItems.value = data.value.length
}

async function fetchAllPages(loadPage) {
  const pageSize = 200
  const rows = []
  let page = 1
  let total = Infinity
  while (page <= 50 && rows.length < total) {
    const res = await loadPage(page, pageSize)
    const chunk = res?.data || []
    total = Number(res?.pagination?.totalItems || rows.length + chunk.length)
    rows.push(...chunk)
    if (!chunk.length || chunk.length < pageSize) break
    page += 1
  }
  return rows
}

async function fetchAllWithdrawals(type) {
  return fetchAllPages((page, pageSize) => {
    const params = new URLSearchParams({
      type,
      page: String(page),
      limit: String(pageSize),
      status: 'All',
    })
    if (route.query.from) params.set('from', route.query.from)
    if (route.query.to) params.set('to', route.query.to)
    return getWithdrawals(params)
  })
}

async function fetchCashbackOrders() {
  const rows = await fetchAllPages((page, pageSize) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
      cashback: '1',
    })
    return getUserOrders(params)
  })
  return rows.filter((order) => [1, 2].includes(Number(order.status)))
}

const fetchWithdrawals = async () => {
  loading.value = true
  try {
    const [orders, wechat, alipay] = await Promise.all([
      fetchCashbackOrders().catch(() => []),
      fetchAllWithdrawals('wechat'),
      fetchAllWithdrawals('alipay'),
    ])
    allByType.value = { wechat, alipay }
    allocMap.value = allocateWithdrawalsFifo(orders, [
      ...wechat.map((item) => ({ ...item, channel: 'wechat' })),
      ...alipay.map((item) => ({ ...item, channel: 'alipay' })),
    ])
    if (pendingOnly.value) {
      selectedStatus.value = '0'
      const wechatPending = wechat.filter((item) => Number(item.status) === 0).length
      const alipayPending = alipay.filter((item) => Number(item.status) === 0).length
      if (wechatPending === 0 && alipayPending > 0) handleTabChange('alipay')
    }
    data.value = allByType.value[activeTab.value] || []
    totalItems.value = data.value.length
    loading.value = false
  } catch (error) {
    loading.value = false
    console.error("Failed to fetch withdrawals:", error)
    showToast('获取提现订单失败，请重试','error')
  }
}

const handleActionClick =(item)=>{
  currentTransaction.value = item
  isPopoverOpen.value = true
}

const exportRows = () => {
  const withdrawalColumns = (activeTab.value === 'alipay' ? alipayColumns.value : wechatColumns.value)
    .filter((column) => column.key !== 'order_alloc_text')
  const columns = [
    ...withdrawalColumns,
    { key: 'rel_confirmation_num', label: '关联确认号' },
    { key: 'rel_order_no', label: '关联订单号' },
    { key: 'rel_order_id', label: '关联订单ID' },
    { key: 'rel_orig_amount', label: '原币金额' },
    { key: 'rel_orig_currency', label: '原币种' },
    { key: 'rel_fx_rate', label: '汇率' },
    { key: 'rel_cny_amount', label: '人民币金额' },
    { key: 'rel_amount', label: '分摊金额' },
    { key: 'rel_unmatched', label: '未匹配金额' },
  ]
  const emptySnapshot = {
    rel_orig_amount: '',
    rel_orig_currency: '',
    rel_fx_rate: '',
    rel_cny_amount: '',
  }
  const rows = []
  for (const item of filteredData.value) {
    const lines = item.order_lines || []
    if (!lines.length) {
      rows.push({
        ...item,
        rel_confirmation_num: '',
        rel_order_no: '',
        rel_order_id: '',
        ...emptySnapshot,
        rel_amount: '',
        rel_unmatched: item.order_unallocated > 0 ? Number(item.order_unallocated).toFixed(2) : '',
      })
      continue
    }
    for (const line of lines) {
      rows.push({
        ...item,
        rel_confirmation_num: line.confirmation_num || line.order_no || '',
        rel_order_no: line.match_order_no || line.order_no || '',
        rel_order_id: line.order_id || '',
        rel_orig_amount: line.orig_amount || '',
        rel_orig_currency: line.orig_currency || '',
        rel_fx_rate: line.fx_rate || '',
        rel_cny_amount: line.cny_amount || '',
        rel_amount: Number(line.amount).toFixed(2),
        rel_unmatched: '',
      })
    }
    if (item.order_unallocated > 0) {
      rows.push({
        ...item,
        rel_confirmation_num: '',
        rel_order_no: '',
        rel_order_id: '',
        ...emptySnapshot,
        rel_amount: '',
        rel_unmatched: Number(item.order_unallocated).toFixed(2),
      })
    }
  }
  downloadExcel(
    exportFileName(activeTab.value === 'alipay' ? '支付宝' : '微信'),
    columns,
    rows,
  )
}

watch([searchQuery, selectedStatus], () => {
  currentPage.value = 1
})

onMounted(() => {
  if (route.query.pending === '1') selectedStatus.value = '0'
  fetchWithdrawals()
})
</script>

<style scoped>
.orders-page {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px;
  color: #333;
}
.page-header { display: flex; justify-content: space-between; align-items: center; }
.hint { color: #6b7280; font-size: 13px; margin: 8px 0 16px; }
.search-btn { padding: 8px 14px; border: 1px solid #d1d5db; border-radius: 6px; background: #fff; cursor: pointer; }
.alloc { display: flex; flex-direction: column; gap: 4px; font-size: 13px; line-height: 1.4; }
.alloc-gap { color: #b45309; }
.order-link { color: #2563eb; }

/* Tab Switcher Styling */
.tab-bar {
  display: flex;
  gap: 12px;
  border-bottom: 2px solid #e5e7eb;
  margin-bottom: 20px;
}

.tab-btn {
  padding: 10px 20px;
  background: none;
  border: none;
  border-bottom: 3px solid transparent;
  font-size: 1rem;
  font-weight: 500;
  color: #6b7280;
  cursor: pointer;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease, transform 0.2s var(--ease-out);
  margin-bottom: -2px;
}

.tab-btn:hover {
  color: #2563eb;
}

.tab-btn.active {
  color: #2563eb;
  border-bottom-color: #2563eb;
  font-weight: 600;
}
.tab-count {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 600;
  color: inherit;
}

/* Toolbar & Filters */
.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 280px;
}

.search-input {
  width: 100%;
  padding: 10px 36px 10px 14px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.9rem;
  box-sizing: border-box;
}

.clear-btn {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  color: #9ca3af;
}

.status-select-wrapper {
  min-width: 160px;
}

.status-select {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #ffffff;
  font-size: 0.9rem;
  color: #374151;
  outline: none;
  cursor: pointer;
}

.table-container {
  overflow-x: auto;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #ffffff;
}
</style>