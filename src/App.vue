<script setup>
import Toast from "@/components/Toast.vue";
const mockMode = import.meta.env.VITE_USE_MOCK === 'true'
</script>

<template>
  <Toast />
  <p v-if="mockMode" class="mock-banner">前端预览：数据是模拟的，没有连接服务器，也没有改动小程序。</p>
  <router-view />
</template>

<style>
/* Design tokens (Emil design-eng + Vercel web interface guidelines, 2026-12-21).
   Values match the existing palette; no rebrand. */
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --shadow-sm: 0 1px 2px rgba(17, 24, 39, 0.06);
  --shadow-md: 0 8px 24px rgba(17, 24, 39, 0.12);
  --focus-ring: 0 0 0 2px rgba(37, 99, 235, 0.35);
  --text: #111827;
  --text-muted: #6b7280;
  --border: #e5e7eb;
  --accent: #2563eb;
}
html { -webkit-tap-highlight-color: transparent; }
html, body, #app { margin: 0; min-height: 100%; }
body {
  font-family: "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
  font-weight: 400;
  background: #f4f6f8;
}
button, input, select, textarea { font-family: inherit; }
button, a, input, select, textarea, label { touch-action: manipulation; }
/* Press feedback: buttons must feel responsive (scale 0.97, 160ms ease-out).
   Excludes the full-screen backdrop and icon clear buttons positioned by transform. */
button:not(.backdrop):not(.clear-btn) {
  transition: transform 160ms var(--ease-out), background-color 150ms ease,
    border-color 150ms ease, color 150ms ease, box-shadow 150ms ease, opacity 150ms ease;
}
button:not(.backdrop):not(.clear-btn):active:not(:disabled) { transform: scale(0.97); }
/* Visible keyboard focus everywhere; scoped input focus styles still win where defined. */
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible,
textarea:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
/* Money / counts align in columns. */
table { font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
h1, h2, h3, h4 { font-family: inherit; font-weight: 600; }
</style>
<style scoped>
.mock-banner {
  margin: 0;
  padding: 8px 16px;
  background: #fff7ed;
  color: #9a3412;
  font-size: 13px;
  text-align: center;
}
</style>
