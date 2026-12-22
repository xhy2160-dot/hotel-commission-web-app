<template>
  <div class="guide-page">
    <div class="page-toolbar">
      <div>
        <h2 class="page-title">返现指南</h2>
        <p class="page-sub">小程序「返现指南」页内容由这里管理，保存后即时生效，不用重新编译提交审核。</p>
      </div>
      <button type="button" class="btn btn-primary" @click="startAdd">新增集团</button>
    </div>

    <LoadingSpinner v-if="loading" />
    <template v-else>
      <!-- Group selector -->
      <div class="card">
        <div class="group-tabs">
          <button
            v-for="g in guides"
            :key="g.id"
            type="button"
            class="group-tab"
            :class="{ 'group-tab-active': selected && selected.id === g.id }"
            @click="selectGuide(g)"
          >
            {{ g.name }}
            <span v-if="!g.is_active" class="hidden-badge">已隐藏</span>
          </button>
          <span v-if="guides.length === 0" class="empty-text">暂无集团，点击右上角新增。</span>
        </div>
      </div>

      <!-- Group edit form -->
      <form v-if="showForm" class="card guide-form" @submit.prevent="submitForm">
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">集团名称 <span class="required">*</span></label>
            <input v-model.trim="form.name" type="text" placeholder="例如：万豪" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">集团标识 <span class="required">*</span></label>
            <input v-model.trim="form.group_key" type="text" placeholder="例如：marriott" class="form-input" />
          </div>
          <div class="form-group form-group-narrow">
            <label class="form-label">排序</label>
            <input v-model.number="form.sort_order" type="number" min="0" class="form-input" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Logo 图片地址</label>
            <input v-model.trim="form.logo_url" type="text" placeholder="https://..." class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">官网链接（复制按钮）</label>
            <input v-model.trim="form.official_url" type="text" placeholder="https://..." class="form-input" />
          </div>
        </div>

        <div class="steps-head">
          <strong>教程步骤</strong>
          <span class="steps-hint">单选标记「粘贴返现码」那一步，「返现码填在哪？」会滚动到它。</span>
          <button type="button" class="btn btn-secondary btn-sm" @click="addStep">新增步骤</button>
        </div>

        <div v-for="(step, index) in form.steps" :key="index" class="step-box">
          <div class="step-box-head">
            <strong>步骤 {{ index + 1 }}</strong>
            <label class="check-row">
              <input v-model.number="form.code_step" type="radio" :value="index" />
              填码步骤
            </label>
            <div class="step-box-actions">
              <button type="button" class="btn btn-secondary btn-sm" :disabled="index === 0" @click="moveStep(index, -1)">上移</button>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="index === form.steps.length - 1" @click="moveStep(index, 1)">下移</button>
              <button type="button" class="btn btn-danger btn-sm" :disabled="form.steps.length <= 1" @click="removeStep(index)">删除</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">标题 <span class="required">*</span></label>
            <input v-model.trim="step.title" type="text" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">说明</label>
            <input v-model.trim="step.desc" type="text" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">截图地址（留空则不显示图片）</label>
            <input v-model.trim="step.img" type="text" placeholder="https://..." class="form-input" />
          </div>
        </div>

        <label class="check-row">
          <input v-model="form.is_active" type="checkbox" />
          在小程序显示
        </label>

        <div class="form-actions">
          <button type="submit" :disabled="submitting" class="btn btn-primary">
            {{ submitting ? '保存中...' : (editingId ? '保存修改' : '添加') }}
          </button>
          <button v-if="editingId" type="button" class="btn btn-danger" :disabled="submitting" @click="removeGuide">删除集团</button>
          <button type="button" class="btn btn-secondary" :disabled="submitting" @click="cancelForm">取消</button>
        </div>
      </form>

      <!-- Shared config -->
      <form class="card guide-form" @submit.prevent="submitConfig">
        <div class="steps-head">
          <strong>页面共用内容</strong>
          <span class="steps-hint">三步提示、返现示例和页面底部常见问题，六个集团共用。</span>
        </div>

        <div class="form-row">
          <div v-for="(hint, index) in configForm.hint" :key="index" class="form-group">
            <label class="form-label">三步提示 {{ index + 1 }}</label>
            <input v-model.trim="configForm.hint[index]" type="text" class="form-input" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">示例房费（元）</label>
            <input v-model.number="configForm.example.amount" type="number" min="0" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">白银会员比例 %</label>
            <input v-model.number="configForm.example.silverRate" type="number" min="0" step="0.1" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">黄金会员比例 %</label>
            <input v-model.number="configForm.example.goldRate" type="number" min="0" step="0.1" class="form-input" />
          </div>
        </div>

        <div class="steps-head">
          <strong>常见问题</strong>
          <button type="button" class="btn btn-secondary btn-sm" @click="addFaq">新增问题</button>
        </div>
        <div v-for="(item, index) in configForm.faq" :key="index" class="step-box">
          <div class="step-box-head">
            <strong>问题 {{ index + 1 }}</strong>
            <div class="step-box-actions">
              <button type="button" class="btn btn-secondary btn-sm" :disabled="index === 0" @click="moveFaq(index, -1)">上移</button>
              <button type="button" class="btn btn-secondary btn-sm" :disabled="index === configForm.faq.length - 1" @click="moveFaq(index, 1)">下移</button>
              <button type="button" class="btn btn-danger btn-sm" @click="configForm.faq.splice(index, 1)">删除</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">问题 <span class="required">*</span></label>
            <input v-model.trim="item.q" type="text" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label">答案 <span class="required">*</span></label>
            <textarea v-model="item.a" rows="3" class="form-input form-textarea" />
          </div>
        </div>

        <div class="form-actions">
          <button type="submit" :disabled="savingConfig" class="btn btn-primary">
            {{ savingConfig ? '保存中...' : '保存共用内容' }}
          </button>
        </div>
      </form>
    </template>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import {
  getBookingGuides,
  createBookingGuide,
  updateBookingGuide,
  deleteBookingGuide,
  updateBookingGuideConfig,
} from '@/api/index.js'
import { useToast } from '@/composables/useToast'

const { showToast } = useToast()

const loading = ref(false)
const submitting = ref(false)
const savingConfig = ref(false)
const guides = ref([])
const selected = ref(null)
const showForm = ref(false)
const editingId = ref(null)

const form = reactive({
  group_key: '',
  name: '',
  logo_url: '',
  official_url: '',
  code_step: 0,
  sort_order: 0,
  is_active: true,
  steps: [],
})

const configForm = reactive({
  hint: ['', '', ''],
  example: { amount: 1000, silverRate: 4, goldRate: 5 },
  faq: [],
})

async function loadGuides(keepSelection = true) {
  loading.value = true
  try {
    const res = await getBookingGuides()
    guides.value = res.data?.list || []
    const config = res.data?.config || {}
    if (Array.isArray(config.hint) && config.hint.length > 0) {
      configForm.hint = [...config.hint]
      while (configForm.hint.length < 3) configForm.hint.push('')
    }
    if (config.example) configForm.example = { ...config.example }
    if (Array.isArray(config.faq)) configForm.faq = config.faq.map((f) => ({ ...f }))

    const current = keepSelection && selected.value
      ? guides.value.find((g) => g.id === selected.value.id)
      : null
    if (current) {
      selectGuide(current)
    } else if (guides.value.length > 0) {
      selectGuide(guides.value[0])
    } else {
      selected.value = null
      showForm.value = false
    }
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '加载失败', 'error')
  } finally {
    loading.value = false
  }
}

function selectGuide(guide) {
  selected.value = guide
  editingId.value = guide.id
  form.group_key = guide.group_key
  form.name = guide.name
  form.logo_url = guide.logo_url || ''
  form.official_url = guide.official_url || ''
  form.code_step = guide.code_step || 0
  form.sort_order = guide.sort_order || 0
  form.is_active = !!guide.is_active
  form.steps = (guide.steps || []).map((s) => ({ title: s.title || '', desc: s.desc || '', img: s.img || '' }))
  showForm.value = true
}

function startAdd() {
  selected.value = null
  editingId.value = null
  form.group_key = ''
  form.name = ''
  form.logo_url = ''
  form.official_url = ''
  form.code_step = 0
  form.sort_order = guides.value.length + 1
  form.is_active = true
  form.steps = [{ title: '', desc: '', img: '' }]
  showForm.value = true
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function cancelForm() {
  if (guides.value.length > 0) {
    selectGuide(selected.value && guides.value.some((g) => g.id === selected.value.id) ? selected.value : guides.value[0])
  } else {
    showForm.value = false
    editingId.value = null
  }
}

function addStep() {
  form.steps.push({ title: '', desc: '', img: '' })
}

function removeStep(index) {
  form.steps.splice(index, 1)
  if (form.code_step >= form.steps.length) form.code_step = form.steps.length - 1
  else if (form.code_step > index) form.code_step -= 1
}

function moveStep(index, delta) {
  const target = index + delta
  const [step] = form.steps.splice(index, 1)
  form.steps.splice(target, 0, step)
  if (form.code_step === index) form.code_step = target
  else if (form.code_step === target) form.code_step = index
}

function validateForm() {
  if (!form.name.trim()) return '请填写集团名称'
  if (!/^[a-z0-9_-]+$/.test(form.group_key.trim())) return '集团标识只能用小写字母、数字、- 和 _'
  if (form.steps.length === 0) return '教程步骤不能为空'
  for (let i = 0; i < form.steps.length; i++) {
    if (!form.steps[i].title.trim()) return `第 ${i + 1} 步标题不能为空`
  }
  if (form.code_step < 0 || form.code_step >= form.steps.length) return '请选择填码步骤'
  return ''
}

async function submitForm() {
  const error = validateForm()
  if (error) {
    showToast(error, 'error')
    return
  }
  submitting.value = true
  try {
    const payload = {
      group_key: form.group_key.trim(),
      name: form.name.trim(),
      logo_url: form.logo_url.trim(),
      official_url: form.official_url.trim(),
      code_step: Number(form.code_step) || 0,
      sort_order: Number(form.sort_order) || 0,
      is_active: !!form.is_active,
      steps: form.steps.map((s) => ({ title: s.title.trim(), desc: s.desc.trim(), img: s.img.trim() })),
    }
    if (editingId.value) {
      await updateBookingGuide(editingId.value, payload)
      showToast('已保存', 'success')
    } else {
      const res = await createBookingGuide(payload)
      selected.value = res.data
      showToast('已添加', 'success')
    }
    await loadGuides()
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '保存失败，请稍后重试', 'error')
  } finally {
    submitting.value = false
  }
}

async function removeGuide() {
  if (!editingId.value) return
  if (!window.confirm(`确定删除集团「${form.name}」吗？小程序上将不再显示。`)) return
  submitting.value = true
  try {
    await deleteBookingGuide(editingId.value)
    selected.value = null
    showToast('已删除', 'success')
    await loadGuides(false)
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '删除失败', 'error')
  } finally {
    submitting.value = false
  }
}

function addFaq() {
  configForm.faq.push({ q: '', a: '' })
}

function moveFaq(index, delta) {
  const target = index + delta
  const [item] = configForm.faq.splice(index, 1)
  configForm.faq.splice(target, 0, item)
}

async function submitConfig() {
  if (configForm.hint.some((h) => !h.trim())) {
    showToast('三步提示不能为空', 'error')
    return
  }
  for (let i = 0; i < configForm.faq.length; i++) {
    if (!configForm.faq[i].q.trim() || !configForm.faq[i].a.trim()) {
      showToast(`第 ${i + 1} 条常见问题的问题和答案不能为空`, 'error')
      return
    }
  }
  savingConfig.value = true
  try {
    await updateBookingGuideConfig({
      hint: configForm.hint.map((h) => h.trim()),
      example: {
        amount: Number(configForm.example.amount) || 0,
        silverRate: Number(configForm.example.silverRate) || 0,
        goldRate: Number(configForm.example.goldRate) || 0,
      },
      faq: configForm.faq.map((f) => ({ q: f.q.trim(), a: f.a.trim() })),
    })
    showToast('已保存', 'success')
    await loadGuides()
  } catch (err) {
    showToast(err.response?.data?.message || err.message || '保存失败，请稍后重试', 'error')
  } finally {
    savingConfig.value = false
  }
}

onMounted(() => loadGuides(false))
</script>

<style scoped>
* {
  box-sizing: border-box;
}

.guide-page {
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

.group-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.group-tab {
  padding: 9px 18px;
  font-size: 14px;
  font-weight: 500;
  color: #374151;
  background-color: #f3f4f6;
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
}

.group-tab:hover {
  background-color: #e5e7eb;
}

.group-tab-active {
  color: #1d4ed8;
  background-color: #eff6ff;
  border-color: #2563eb;
}

.hidden-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 8px;
  font-size: 12px;
  font-weight: 500;
  color: #92400e;
  background-color: #fef3c7;
  border-radius: 999px;
  vertical-align: middle;
}

.empty-text {
  color: #9ca3af;
  font-size: 14px;
}

.guide-form {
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
  min-height: 80px;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #374151;
  cursor: pointer;
}

.steps-head {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 15px;
  color: #1f2937;
}

.steps-head .btn {
  margin-left: auto;
}

.steps-hint {
  font-size: 12px;
  font-weight: 400;
  color: #9ca3af;
}

.step-box {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  background-color: #f9fafb;
  border: 1px solid #eaedf1;
  border-radius: 10px;
}

.step-box-head {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 14px;
  color: #1f2937;
}

.step-box-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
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
  opacity: 0.6;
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
</style>
