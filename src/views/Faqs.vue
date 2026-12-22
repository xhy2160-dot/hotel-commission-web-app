<template>
  <div class="faq-page">
    <div class="page-toolbar">
      <div>
        <h2 class="page-title">常见问题</h2>
        <p class="page-sub">内容由这里管理，保存后小程序学习中心即时生效，不用重新编译提交审核。</p>
      </div>
      <button type="button" class="btn btn-primary" @click="startAdd">新增问题</button>
    </div>

    <!-- Add / Edit form -->
    <form v-if="showForm" class="card faq-form" @submit.prevent="submitForm">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">分类 <span class="required">*</span></label>
          <input
              v-model.trim="form.category"
              type="text"
              list="faq-categories"
              placeholder="例如：1. 订单与进度"
              class="form-input"
              :class="{ 'input-error': errors.category }"
              @input="errors.category = ''"
          />
          <datalist id="faq-categories">
            <option v-for="c in categories" :key="c" :value="c" />
          </datalist>
          <p v-if="errors.category" class="error-text">{{ errors.category }}</p>
        </div>
        <div class="form-group form-group-narrow">
          <label class="form-label">分类排序</label>
          <input v-model.number="form.category_order" type="number" min="0" class="form-input" />
        </div>
        <div class="form-group form-group-narrow">
          <label class="form-label">问题排序</label>
          <input v-model.number="form.sort_order" type="number" min="0" class="form-input" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">问题 <span class="required">*</span></label>
        <input
            v-model.trim="form.question"
            type="text"
            placeholder="例如：Q5：是否提供酒店代订服务？"
            class="form-input"
            :class="{ 'input-error': errors.question }"
            @input="errors.question = ''"
        />
        <p v-if="errors.question" class="error-text">{{ errors.question }}</p>
      </div>

      <div class="form-group">
        <label class="form-label">答案 <span class="required">*</span></label>
        <textarea
            v-model="form.answer"
            rows="4"
            placeholder="请输入答案"
            class="form-input form-textarea"
            :class="{ 'input-error': errors.answer }"
            @input="errors.answer = ''"
        />
        <p v-if="errors.answer" class="error-text">{{ errors.answer }}</p>
      </div>

      <label class="check-row">
        <input v-model="form.is_active" type="checkbox" />
        在小程序显示
      </label>

      <div class="form-actions">
        <button type="submit" :disabled="submitting" class="btn btn-primary">
          {{ submitting ? '保存中...' : (editingId ? '保存修改' : '添加') }}
        </button>
        <button type="button" class="btn btn-secondary" :disabled="submitting" @click="cancelForm">取消</button>
      </div>
    </form>

    <!-- List grouped by category -->
    <LoadingSpinner v-if="loading" />
    <template v-else>
      <p v-if="faqs.length === 0" class="empty-text">暂无常见问题，点击右上角新增。</p>
      <div v-for="group in groups" :key="group.category" class="card faq-group">
        <div class="group-header">
          <strong>{{ group.category }}</strong>
          <span class="group-meta">分类排序 {{ group.category_order }}</span>
        </div>
        <div v-for="item in group.items" :key="item.id" class="faq-row">
          <div class="faq-main">
            <div class="faq-q">
              {{ item.question }}
              <span v-if="!item.is_active" class="hidden-badge">已隐藏</span>
            </div>
            <div class="faq-a">{{ item.answer }}</div>
            <div class="faq-meta">排序 {{ item.sort_order }} · ID {{ item.id }}</div>
          </div>
          <div class="faq-actions">
            <button type="button" class="btn btn-secondary btn-sm" @click="startEdit(item)">编辑</button>
            <button type="button" class="btn btn-secondary btn-sm" @click="toggleActive(item)">
              {{ item.is_active ? '隐藏' : '显示' }}
            </button>
            <button type="button" class="btn btn-danger btn-sm" @click="removeFaq(item)">删除</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { getFaqs, createFaq, updateFaq, deleteFaq } from '@/api/index.js'
import { useToast } from '@/composables/useToast'

const { showToast } = useToast()

const loading = ref(false)
const submitting = ref(false)
const faqs = ref([])
const showForm = ref(false)
const editingId = ref(null)

const form = reactive({
  category: '',
  category_order: 0,
  sort_order: 0,
  question: '',
  answer: '',
  is_active: true,
})
const errors = reactive({ category: '', question: '', answer: '' })

const categories = computed(() => {
  const seen = []
  for (const f of faqs.value) {
    if (!seen.includes(f.category)) seen.push(f.category)
  }
  return seen
})

const groups = computed(() => {
  const out = []
  const byCategory = new Map()
  for (const f of faqs.value) {
    let group = byCategory.get(f.category)
    if (!group) {
      group = { category: f.category, category_order: f.category_order, items: [] }
      byCategory.set(f.category, group)
      out.push(group)
    }
    group.items.push(f)
  }
  return out
})

async function loadFaqs() {
  loading.value = true
  try {
    const res = await getFaqs()
    faqs.value = res.data?.list || []
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '加载失败', 'error')
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.category = ''
  form.category_order = 0
  form.sort_order = 0
  form.question = ''
  form.answer = ''
  form.is_active = true
  Object.keys(errors).forEach((k) => { errors[k] = '' })
}

function startAdd() {
  editingId.value = null
  resetForm()
  showForm.value = true
}

function startEdit(item) {
  editingId.value = item.id
  form.category = item.category
  form.category_order = item.category_order
  form.sort_order = item.sort_order
  form.question = item.question
  form.answer = item.answer
  form.is_active = !!item.is_active
  Object.keys(errors).forEach((k) => { errors[k] = '' })
  showForm.value = true
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function cancelForm() {
  showForm.value = false
  editingId.value = null
  resetForm()
}

function validate() {
  errors.category = form.category.trim() ? '' : '请填写分类'
  errors.question = form.question.trim() ? '' : '请填写问题'
  errors.answer = form.answer.trim() ? '' : '请填写答案'
  return !errors.category && !errors.question && !errors.answer
}

async function submitForm() {
  if (!validate()) return
  submitting.value = true
  try {
    const payload = {
      category: form.category.trim(),
      category_order: Number(form.category_order) || 0,
      sort_order: Number(form.sort_order) || 0,
      question: form.question.trim(),
      answer: form.answer.trim(),
      is_active: !!form.is_active,
    }
    if (editingId.value) {
      await updateFaq(editingId.value, payload)
      showToast('已保存', 'success')
    } else {
      await createFaq(payload)
      showToast('已添加', 'success')
    }
    cancelForm()
    await loadFaqs()
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '保存失败，请稍后重试', 'error')
  } finally {
    submitting.value = false
  }
}

async function toggleActive(item) {
  try {
    await updateFaq(item.id, { is_active: !item.is_active })
    showToast(item.is_active ? '已隐藏' : '已显示', 'success')
    await loadFaqs()
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '操作失败', 'error')
  }
}

async function removeFaq(item) {
  if (!window.confirm(`确定删除「${item.question}」吗？`)) return
  try {
    await deleteFaq(item.id)
    showToast('已删除', 'success')
    await loadFaqs()
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '删除失败', 'error')
  }
}

onMounted(loadFaqs)
</script>

<style scoped>
* {
  box-sizing: border-box;
}

.faq-page {
  max-width: 1100px;
  margin: 24px auto;
}

.page-toolbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #1f2937;
}

.page-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: #6b7280;
}

.card {
  padding: 24px;
  background-color: #fff;
  border-radius: 12px;
  border: 1px solid #eaedf1;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
  margin-bottom: 16px;
}

.faq-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-row {
  display: flex;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.form-group-narrow {
  flex: 0 0 140px;
}

.form-label {
  font-size: 14px;
  font-weight: 600;
  color: #374151;
  margin-bottom: 6px;
}

.required {
  color: #ef4444;
}

.form-input {
  width: 100%;
  padding: 10px 12px;
  font-size: 14px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  outline: none;
  background-color: #fff;
  font-family: inherit;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.form-input:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
}

.form-textarea {
  resize: vertical;
  min-height: 120px;
}

.input-error {
  border-color: #ef4444 !important;
}

.error-text {
  margin: 4px 0 0;
  font-size: 12px;
  color: #ef4444;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #374151;
  cursor: pointer;
}

.form-actions {
  display: flex;
  gap: 12px;
}

.btn {
  padding: 9px 20px;
  min-height: 40px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 6px;
  border: none;
  cursor: pointer;
  transition: background-color 0.2s;
}

.btn:disabled {
  cursor: not-allowed;
}

.btn-sm {
  padding: 6px 12px;
  min-height: 36px;
  font-size: 13px;
}

.btn-primary {
  background-color: #2563eb;
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.btn-primary:disabled {
  background-color: #93c5fd;
}

.btn-secondary {
  background-color: #f3f4f6;
  color: #374151;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #e5e7eb;
}

.btn-danger {
  background-color: #fef2f2;
  color: #dc2626;
}

.btn-danger:hover:not(:disabled) {
  background-color: #fee2e2;
}

.empty-text {
  color: #9ca3af;
  font-size: 14px;
}

.group-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid #e5e9ef;
  font-size: 15px;
  color: #1f2937;
}

.group-meta {
  font-size: 12px;
  color: #9ca3af;
}

.faq-row {
  display: flex;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid #f3f4f6;
}

.faq-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.faq-main {
  flex: 1;
  min-width: 0;
}

.faq-q {
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
  margin-bottom: 4px;
}

.faq-a {
  font-size: 14px;
  line-height: 1.6;
  color: #6b7280;
  white-space: pre-wrap;
  word-break: break-word;
}

.faq-meta {
  margin-top: 6px;
  font-size: 12px;
  color: #9ca3af;
}

.hidden-badge {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  font-size: 12px;
  font-weight: 500;
  color: #92400e;
  background-color: #fef3c7;
  border-radius: 999px;
  vertical-align: middle;
}

.faq-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}
</style>
