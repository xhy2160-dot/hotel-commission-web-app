<script setup>
import { computed, getCurrentInstance, nextTick, ref, watch } from 'vue'
import { getOrderDetail, searchScraperOrders, updateAppealStatus } from '@/api/index.js'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth.js'
import {
  buildAppealEmail,
  parseAppealImagePaths,
  pickScraperHit,
  resolveAppealImageUrl,
} from '@/utils/appealEmail.js'
import { APPEAL_REPLY_TEMPLATES } from '@/utils/appealReplyTemplates.js'

const { showToast } = useToast()
const authStore = useAuthStore()
const imgBaseUrl = getCurrentInstance()?.appContext.config.globalProperties.$imgBaseUrl
  || 'https://miniapp2.flyingkite.site/static/images/'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  data: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['close', 'save'])

const selectedStatus = ref('')
const remarkText = ref('')
const isSubmitting = ref(false)
const showPreview = ref(false)
const previewSrc = ref('')

const emailLoading = ref(false)
const emailDraft = ref({ subject: '', body: '', bodyHtml: '' })
const emailBodyEl = ref(null)
const copyingEmail = ref(false)
const copyingImage = ref(false)
let emailLoadSeq = 0

const statusLabel = { 0: '待处理', 1: '已通过', 2: '已拒绝' }

const imageSrcs = computed(() =>
  parseAppealImagePaths(props.data?.images).map((path) => resolveAppealImageUrl(path, imgBaseUrl))
)

watch(
  () => [props.isOpen, props.data],
  () => {
    if (!props.isOpen) {
      emailLoadSeq += 1
      showPreview.value = false
      return
    }
    const current = Number(props.data?.status)
    selectedStatus.value = current === 1 || current === 2 ? String(current) : ''
    remarkText.value = props.data?.reply_content || ''
    loadEmailDraft()
  },
  { immediate: true, deep: true }
)

const openImagePreview = (src) => {
  previewSrc.value = src
  showPreview.value = true
}

const closePreview = () => {
  showPreview.value = false
}

const loadEmailDraft = async () => {
  const seq = ++emailLoadSeq
  const row = props.data || {}
  emailLoading.value = true
  try {
    let extras = {}
    if (row.hotel_order_id) {
      try {
        const res = await getOrderDetail(row.hotel_order_id)
        extras = { order: res.data?.order || {}, user: res.data?.user || {} }
      } catch {
        extras = {}
      }
    }
    const confirmation = extras.order?.confirmation_num || row.confirmation_num
    if (confirmation) {
      try {
        const scraped = await searchScraperOrders({ query: confirmation })
        extras.scraper = pickScraperHit(scraped?.data, confirmation) || {}
      } catch {
        extras.scraper = {}
      }
    }
    if (seq !== emailLoadSeq) return
    emailDraft.value = buildAppealEmail(row, extras)
    await nextTick()
    if (seq !== emailLoadSeq) return
    if (emailBodyEl.value) emailBodyEl.value.innerHTML = emailDraft.value.bodyHtml
  } catch (error) {
    if (seq !== emailLoadSeq) return
    showToast(error.message || '生成邮件失败', 'error')
  } finally {
    if (seq === emailLoadSeq) emailLoading.value = false
  }
}

const syncEmailBody = () => {
  if (!emailBodyEl.value) return
  emailDraft.value = {
    ...emailDraft.value,
    bodyHtml: emailBodyEl.value.innerHTML,
    body: emailBodyEl.value.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trimEnd(),
  }
}

const copyEmailDraft = async () => {
  if (copyingEmail.value) return
  syncEmailBody()
  const html = emailDraft.value.bodyHtml || emailBodyEl.value?.innerHTML || ''
  const plain = `${emailDraft.value.subject}\n\n${emailDraft.value.body}`
  copyingEmail.value = true
  try {
    if (navigator.clipboard?.write && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([`<p>${emailDraft.value.subject}</p>${html}`], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ])
    } else {
      await navigator.clipboard.writeText(plain)
    }
    showToast('邮件草稿已复制', 'success')
  } catch {
    showToast('复制失败，请手动选择正文', 'error')
  } finally {
    copyingEmail.value = false
  }
}

const canvasFromImage = async (img) => {
  if (!img || !img.naturalWidth) throw new Error('截图尚未加载')
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  canvas.getContext('2d').drawImage(img, 0, 0)
  return await new Promise((resolve, reject) => {
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('无法读取截图'))), 'image/png')
  })
}

const displayedProofImg = () => document.querySelector('.popover-card .screenshot-list img')

const pngFromUrl = async (url) => {
  const displayed = displayedProofImg()
  if (displayed && displayed.complete && displayed.naturalWidth) {
    try {
      return await canvasFromImage(displayed)
    } catch {
      // Fall through to fetch if the on-screen image is tainted.
    }
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error('截图下载失败')
  const blob = await res.blob()
  try {
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d').drawImage(bitmap, 0, 0)
    return await new Promise((resolve, reject) => {
      canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('无法转换截图'))), 'image/png')
    })
  } catch {
    const img = new Image()
    img.src = URL.createObjectURL(blob)
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = () => reject(new Error('截图加载失败'))
    })
    try {
      return await canvasFromImage(img)
    } finally {
      URL.revokeObjectURL(img.src)
    }
  }
}

const copyScreenshot = async (src) => {
  if (copyingImage.value) return
  const url = src || imageSrcs.value[0]
  if (!url) {
    showToast('没有客人提供的订单截图', 'error')
    return
  }
  copyingImage.value = true
  try {
    if (!navigator.clipboard?.write || !window.ClipboardItem) {
      throw new Error('当前浏览器不支持复制图片')
    }
    const png = await pngFromUrl(url)
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    showToast('截图已复制', 'success')
  } catch {
    showToast('复制截图失败，请点击图片后手动复制', 'error')
  } finally {
    copyingImage.value = false
  }
}

const handleSave = async () => {
  if (isSubmitting.value) return
  if (selectedStatus.value !== '1' && selectedStatus.value !== '2') {
    showToast('请选择通过或拒绝', 'error')
    return
  }
  try {
    isSubmitting.value = true
    await updateAppealStatus({
      id: props.data.id,
      status: Number(selectedStatus.value),
      reply_content: remarkText.value,
      staff: authStore.user?.id || authStore.user?.nickname || ''
    })
    showToast('已保存', 'success')
    emit('save')
    emit('close')
  } catch (error) {
    console.error('Failed to update appeal status:', error)
    showToast('保存失败', 'error')
  } finally {
    isSubmitting.value = false
  }
}

const handleClose = () => {
  emit('close')
}

const applyReplyTemplate = (item) => {
  if (!item.text) {
    showToast('这条话术还没写内容', 'error')
    return
  }
  remarkText.value = item.text
}
</script>

<template>
  <Transition name="popover-fade">
    <div v-if="isOpen" class="popover-overlay">
      <div class="popover-card">
        <div class="popover-header">
          <span class="title">申诉办理</span>
          <button type="button" class="close-icon" @click="handleClose">&times;</button>
        </div>

        <div class="popover-body">
          <div class="detail-row">
            <span class="label">用户ID:</span>
            <span class="value">{{ data.user_id }}</span>
          </div>
          <div class="detail-row">
            <span class="label">订单号:</span>
            <span class="value font-mono">{{ data.order?.confirmation_num || data.confirmation_num || '-' }}</span>
          </div>
          <div class="detail-row screenshot-row">
            <span class="label">截图:</span>
            <div v-if="imageSrcs.length" class="screenshot-list">
              <img
                  v-for="src in imageSrcs"
                  :key="src"
                  alt="order proof"
                  :src="src"
                  @click="openImagePreview(src)"
              >
              <button
                  type="button"
                  class="btn btn-ghost"
                  :disabled="copyingImage"
                  @click="copyScreenshot()"
              >
                {{ copyingImage ? '复制中...' : '复制截图' }}
              </button>
            </div>
            <span v-else class="value">-</span>
          </div>
          <div class="detail-row">
            <span class="label">当前状态:</span>
            <span class="value">{{ statusLabel[data.status] || data.status_label || '-' }}</span>
          </div>
          <div class="content-box">
            <span class="section-label">客人描述</span>
            <p>{{ data.content || '无' }}</p>
          </div>

          <div class="status-selection">
            <span class="status-label">处理结果:</span>
            <div class="radio-group">
              <label class="radio-option">
                <input type="radio" value="1" v-model="selectedStatus" />
                <span class="radio-text success">通过</span>
              </label>
              <label class="radio-option">
                <input type="radio" value="2" v-model="selectedStatus" />
                <span class="radio-text danger">拒绝</span>
              </label>
            </div>
          </div>

          <div class="remark-section">
            <label for="appeal-reply" class="section-label">处理回复:</label>
            <textarea
                id="appeal-reply"
                v-model="remarkText"
                placeholder="请输入审核说明或拒绝原因..."
                rows="3"
                class="remark-textarea"
            />
            <div class="reply-templates">
              <span class="template-label">常用回复:</span>
              <button
                  v-for="item in APPEAL_REPLY_TEMPLATES"
                  :key="item.id"
                  type="button"
                  class="template-btn"
                  :class="{ empty: !item.text }"
                  @click="applyReplyTemplate(item)"
              >
                {{ item.label }}
              </button>
            </div>
          </div>

          <div class="email-section">
            <div class="email-section-head">
              <span class="section-label">酒店申诉邮件</span>
              <span v-if="emailLoading" class="email-hint">生成中...</span>
            </div>
            <label class="email-label" for="appeal-email-subject">主题</label>
            <input
                id="appeal-email-subject"
                v-model="emailDraft.subject"
                class="email-subject"
                :disabled="emailLoading"
            />
            <label class="email-label">正文（加粗斜体下划线为需手填）</label>
            <div
                ref="emailBodyEl"
                class="email-body email-body--rich"
                contenteditable="true"
                @input="syncEmailBody"
            />
            <div class="email-actions">
              <button
                  type="button"
                  class="btn btn-ghost"
                  :disabled="emailLoading || copyingEmail"
                  @click="copyEmailDraft"
              >
                {{ copyingEmail ? '复制中...' : '复制邮件草稿' }}
              </button>
              <button
                  type="button"
                  class="btn btn-ghost"
                  :disabled="copyingImage || !imageSrcs.length"
                  @click="copyScreenshot()"
              >
                {{ copyingImage ? '复制中...' : '复制截图' }}
              </button>
            </div>
          </div>
        </div>

        <div class="popover-footer">
          <button type="button" class="btn btn-cancel" @click="handleClose">取消</button>
          <button type="button" class="btn btn-save" :disabled="isSubmitting" @click="handleSave">
            {{ isSubmitting ? '保存中...' : '保存' }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
  <Teleport to="body">
    <div
        v-if="showPreview"
        class="image-preview-overlay"
        @click="closePreview"
    >
      <img
          :src="previewSrc"
          alt="order proof full size"
          class="image-preview-full"
          @click.stop
      >
      <button class="close-btn" @click="closePreview">×</button>
    </div>
  </Teleport>
</template>

<style scoped>
.popover-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background-color: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
  box-sizing: border-box;
}

.popover-card {
  background: #ffffff;
  width: 100%;
  max-width: 720px;
  max-height: 90vh;
  border-radius: 10px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.popover-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid #f0f0f0;
  background-color: #fafafa;
}

.popover-header .title {
  font-weight: 600;
  font-size: 0.95rem;
  color: #1f2937;
}

.close-icon {
  background: transparent;
  border: none;
  font-size: 1.25rem;
  color: #9ca3af;
  cursor: pointer;
  line-height: 1;
}

.close-icon:hover {
  color: #4b5563;
}

.popover-body {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  overflow: auto;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.875rem;
}

.detail-row .label {
  color: #6b7280;
}

.detail-row .value {
  font-weight: 500;
  color: #111827;
}

.screenshot-row {
  align-items: flex-start;
}

.screenshot-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.screenshot-list img {
  height: 100px;
  width: 100px;
  object-fit: cover;
  cursor: zoom-in;
  border-radius: 4px;
}

.font-mono {
  font-family: monospace;
}

.detail-row .amount {
  color: #059669;
  font-weight: 700;
  font-size: 1rem;
}

.content-box {
  padding: 0.75rem;
  background: #f9fafb;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
}

.content-box p {
  margin: 0.35rem 0 0;
  font-size: 0.875rem;
  color: #111827;
  line-height: 1.5;
  white-space: pre-wrap;
}

.section-label,
.status-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #374151;
}

.status-selection {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.radio-group {
  display: flex;
  gap: 1.25rem;
}

.radio-option {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  cursor: pointer;
  font-size: 0.875rem;
}

.radio-text.success {
  color: #059669;
  font-weight: 500;
}

.radio-text.danger {
  color: #dc2626;
  font-weight: 500;
}

.remark-section {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.remark-textarea {
  width: 100%;
  padding: 0.5rem;
  font-size: 0.85rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  outline: none;
  resize: vertical;
  box-sizing: border-box;
  font-family: inherit;
  color: #111827;
}

.remark-textarea:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
}

.reply-templates {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.template-label {
  font-size: 12px;
  color: #6b7280;
}

.template-btn {
  padding: 4px 8px;
  border: 1px solid #d1d5db;
  background: #fff;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  color: #374151;
}

.template-btn:hover {
  background: #f3f4f6;
}

.template-btn.empty {
  color: #9ca3af;
}

.email-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 0.5rem;
  border-top: 1px solid #f0f0f0;
}

.email-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.email-hint {
  font-size: 12px;
  color: #6b7280;
}

.email-label {
  font-size: 12px;
  color: #6b7280;
}

.email-subject,
.email-body {
  width: 100%;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 14px;
  box-sizing: border-box;
  font-family: inherit;
}

.email-body--rich {
  min-height: 220px;
  overflow: auto;
  background: #fff;
  line-height: 1.5;
}

.email-body--rich:focus {
  outline: 1px solid #409eff;
}

.email-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.popover-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.625rem;
  padding: 0.875rem 1.25rem;
  border-top: 1px solid #f0f0f0;
  background-color: #fafafa;
}

.btn {
  padding: 0.4rem 0.875rem;
  font-size: 0.85rem;
  font-weight: 500;
  border-radius: 6px;
  cursor: pointer;
  border: 1px solid transparent;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-cancel {
  background-color: #ffffff;
  border-color: #d1d5db;
  color: #374151;
}

.btn-cancel:hover {
  background-color: #f3f4f6;
}

.btn-save {
  background-color: #2563eb;
  color: #ffffff;
}

.btn-save:hover {
  background-color: #1d4ed8;
}

.btn-ghost {
  background: #fff;
  border-color: #d1d5db;
  color: #1d4ed8;
}

.btn-ghost:hover:not(:disabled) {
  background: #eff6ff;
}

.image-preview-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  cursor: zoom-out;
}

.image-preview-full {
  max-width: 90vw;
  max-height: 90vh;
  object-fit: contain;
  cursor: default;
  border-radius: 4px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4);
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 20px;
  background: transparent;
  border: none;
  color: #fff;
  font-size: 28px;
  cursor: pointer;
  line-height: 1;
}
</style>
