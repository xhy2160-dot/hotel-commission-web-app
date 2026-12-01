<template>
  <div class="orders-page">
    <header class="page-header">
      <h2>用户管理</h2>
    </header>
    <div class="filter-toolbar">
      <div class="search-box">
        <input
            v-model="keyword"
            type="text"
            class="search-input"
            placeholder="搜索用户ID、昵称或姓名"
            @keyup.enter="search"
        />
      </div>
      <div class="date-range">
        <label class="date-field">
          <span>从</span>
          <input v-model="from" type="date" lang="zh-CN" class="date-input" @keyup.enter="search" />
        </label>
        <label class="date-field">
          <span>到</span>
          <input v-model="to" type="date" lang="zh-CN" class="date-input" @keyup.enter="search" />
        </label>
      </div>
      <button class="search-btn" @click="search">查询</button>
      <button class="search-btn ghost" @click="exportRows">导出</button>
    </div>
    <LoadingSpinner v-if="loading" />
    <div v-else class="table-container">
      <DataTable
          :columns="columns"
          :data="rows"
          v-model:page="page"
          :limit="limit"
          :total="total"
          @page-change="load"
          @update:page="val => page = val"
      >
        <template #[`cell(id)`]="{ row }">
          <router-link class="order-link" :to="`/users/${row.id}`">{{ row.id }}</router-link>
        </template>
        <template #[`cell(rebate_rate)`]="{ row }">
          {{ formatRate(row.rebate_rate) }}
        </template>
      </DataTable>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DataTable from '@/components/DataTable.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { getAdminUsers, getVipLevels } from '@/api/index.js'
import { attachCurrentVip, readVipLevels } from '@/utils/vipRate.js'
import { useToast } from '@/composables/useToast.js'
import { downloadExcel, exportFileName } from '@/utils/exportExcel.js'
import { formatRowTime } from '@/utils/formatDate.js'

const route = useRoute()

const { showToast } = useToast()
const keyword = ref('')
const from = ref(route.query.from ? String(route.query.from) : '')
const to = ref(route.query.to ? String(route.query.to) : '')
const loading = ref(false)
const rows = ref([])
const page = ref(1)
const limit = 10
const total = ref(0)

const columns = [
  { key: 'id', label: '用户ID' },
  { key: 'legal_name', label: '姓名' },
  { key: 'nickname', label: '昵称' },
  { key: 'registered_at', label: '注册时间' },
  { key: 'vip_name', label: '会员等级' },
  { key: 'rebate_rate', label: '返现比例' },
  { key: 'inviter_id', label: '邀请人ID' },
  { key: 'status', label: '状态' },
  { key: 'order_count', label: '累计订单' },
  { key: 'rebate_sum', label: '累计返现(¥)', format: 'money' }
]

const formatRate = (rate) => {
  if (rate === null || rate === undefined || rate === '') return '-'
  return `${Math.round(Number(rate) * 1000) / 10}%`
}

const load = async () => {
  loading.value = true
  try {
    const [res, vipRes] = await Promise.all([
      getAdminUsers({
        page: page.value,
        limit,
        q: keyword.value.trim(),
        from: from.value || undefined,
        to: to.value || undefined,
      }),
      getVipLevels().catch(() => ({ data: [] })),
    ])
    const levels = readVipLevels(vipRes)
    rows.value = (res.data || []).map((row) => attachCurrentVip({
      ...row,
      registered_at: formatRowTime(row, ['registered_at', 'create_time', 'created_at', 'createdAt']),
    }, levels))
    total.value = res.pagination?.totalItems || 0
  } catch (error) {
    showToast('获取用户失败', 'error')
  } finally {
    loading.value = false
  }
}

const search = async () => {
  page.value = 1
  await load()
}

const exportRows = async () => {
  try {
    const [res, vipRes] = await Promise.all([
      getAdminUsers({
        page: 1,
        limit: 5000,
        q: keyword.value.trim(),
        from: from.value || undefined,
        to: to.value || undefined,
      }),
      getVipLevels().catch(() => ({ data: [] })),
    ])
    const levels = readVipLevels(vipRes)
    downloadExcel(exportFileName('用户'), columns, (res.data || []).map((row) => {
      const user = attachCurrentVip({
        ...row,
        registered_at: formatRowTime(row, ['registered_at', 'create_time', 'created_at', 'createdAt']),
      }, levels)
      return {
        ...user,
        rebate_rate: formatRate(user.rebate_rate),
      }
    }))
  } catch (error) {
    showToast('导出用户失败', 'error')
  }
}

onMounted(load)
watch(() => [route.query.from, route.query.to], ([newFrom, newTo]) => {
  from.value = newFrom ? String(newFrom) : ''
  to.value = newTo ? String(newTo) : ''
  page.value = 1
  load()
})
</script>

<style scoped>
.orders-page { max-width: 1500px; margin: 0 auto; padding: 24px; }
.page-header h2 { margin-top: 0; }
.filter-toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 20px; }
.search-box { flex: 1; min-width: 220px; }
.search-input { width: 100%; padding: 10px 14px; border: 1px solid #d1d5db; border-radius: 6px; box-sizing: border-box; }
.date-range { display: flex; gap: 8px; align-items: center; }
.date-field { display: flex; align-items: center; gap: 6px; font-size: 14px; color: #4b5563; }
.date-input { padding: 9px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; color: #111827; background: #fff; box-sizing: border-box; }
.search-btn { padding: 10px 18px; border: none; border-radius: 6px; background: #2563eb; color: white; cursor: pointer; white-space: nowrap; }
.search-btn.ghost { background: #fff; color: #111827; border: 1px solid #d1d5db; }
.table-container { overflow-x: auto; border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; }
.order-link { color: #2563eb; font-weight: 600; text-decoration: none; }
</style>
