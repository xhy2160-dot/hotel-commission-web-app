import { get, post, patch, del, put } from './http.js'
import * as mock from './mock.js'

const useMock = import.meta.env.VITE_USE_MOCK === 'true'
const pick = (mockFn, liveFn) => (...args) => (useMock ? mockFn(...args) : liveFn(...args))

export const loginPost = pick(mock.loginPost, (form) => {
  const email = form?.email ?? form?.get?.('email') ?? ''
  const password = form?.password ?? form?.get?.('password') ?? ''
  return post('/login', new URLSearchParams({ email, password }))
})
export const authMeGet = pick(mock.authMeGet, () => get('/auth/me'))
export const logoutPost = pick(mock.logoutPost, () => post('/logout'))

export const getAllStaff = pick(mock.getAllStaff, () => get('/get-all-staff'))
export const addStaff = pick(mock.addStaff, (formData) => post('/staff/add', formData))
export const updateStaffPost = pick(mock.updateStaffPost, (formData) => post('/staff/update', formData))

export const addArticlePost = pick(mock.addArticlePost, (formData) => post('/article/add', formData))

export const sendUserNotice = pick(mock.sendUserNotice, (data) => post('/notices/send', data))
export const getUserNotices = pick(mock.getUserNotices, (query) => get('/notices', query))

// FAQ admin (no mock stand-in; live only)
export const getFaqs = () => get('/faqs')
export const createFaq = (data) => post('/faqs', data)
export const updateFaq = (id, data) => patch(`/faqs/${id}`, data)
export const deleteFaq = (id) => del(`/faqs/${id}`)

// Booking-guide admin (no mock stand-in; live only)
export const getBookingGuides = () => get('/booking-guides')
export const createBookingGuide = (data) => post('/booking-guides', data)
export const updateBookingGuide = (id, data) => patch(`/booking-guides/${id}`, data)
export const deleteBookingGuide = (id) => del(`/booking-guides/${id}`)
export const updateBookingGuideConfig = (data) => put('/booking-guides/config', data)

export const getRecentManualOrders = pick(mock.getRecentManualOrders, () => get('/orders/get-recent-manual-orders'))
export const postManualOrder = pick(mock.postManualOrder, (formData) => post('/orders/add-manual-order', formData))
export const getUserOrders = pick(mock.getUserOrders, (params) => get('/orders/admin-list', params))
export const getOderByConfirm = pick(mock.getOderByConfirm, (query) => get('/orders/admin-list', query))
export const getScrapperOrders = pick(mock.getScrapperOrders, (query) => get('/orders/get-scraper-orders', query))
export const searchScraperOrders = pick(mock.searchScraperOrders, (query) => get('/orders/search-scraper-orders', query))

export const getWithdrawals = pick(mock.getWithdrawals, (query) => get('/withdrawals/get-withdrawals', query))
export const updateWithdrawalStatus = pick(mock.updateWithdrawalStatus, (data) => post('/withdrawals/update-withdrawal-status', data))
export const getWithdrawalReviewers = pick(mock.getWithdrawalReviewers, () => get('/withdrawals/reviewers'))

export const getAppeals = pick(mock.getAppeals, (query) => get('/appeals/get-appeals', query))
export const updateAppealStatus = pick(mock.updateAppealStatus, (data) => post('/appeals/update-appeal-status', data))

export const getVipLevels = pick(mock.getVipLevels, () => get('/vip-levels'))
export const getAdminUsers = pick(mock.getAdminUsers, (params) => get('/users', params))
export const getAdminUserDetail = pick(mock.getAdminUserDetail, (id) => get('/users/detail', { id }))
export const updateAdminUser = pick(mock.updateAdminUser, (data) => post('/users/update', data))
export const getOrderDetail = pick(mock.getOrderDetail, (id) => get('/orders/detail', { id }))
export const getDashboard = pick(mock.getDashboard, (query) => get('/dashboard', query))
export const getBusinessStats = pick(mock.getBusinessStats, (query) => get('/stats', query))
export const getReturningOrderStats = pick(mock.getReturningOrderStats, (query) => get('/stats/returning-orders', query))
export const getFirstOrderRates = pick(mock.getFirstOrderRates, (query) => get('/first-order-rates', query))
export const getDashboardSeries = pick(mock.getDashboardSeries, (query) => get('/dashboard/series', query))
export const getWechatMerchantBalance = pick(mock.getWechatMerchantBalance, () => get('/wechat-merchant/balance'))
export const getAlipayMerchantBalance = pick(mock.getAlipayMerchantBalance, () => get('/alipay-merchant/balance'))
export const getPromotions = pick(mock.getPromotions, () => get('/promotions'))
export const previewPromotion = pick(mock.previewPromotion, (query) => get('/promotions/preview', query))
export const getPromotionDetail = pick(mock.getPromotionDetail, (id) => get('/promotions/detail', { id }))
export const createPromotion = pick(mock.createPromotion, (data) => post('/promotions', data))
export const updatePromotion = pick(mock.updatePromotion, (data) => post('/promotions/update', data))
export const deletePromotion = pick(mock.deletePromotion, (data) => post('/promotions/delete', data))

export const getHotelGroupStats = pick(mock.getHotelGroupStats, (query) => get('/hotel-groups', query))
export const getHyattOrders = pick(mock.getHyattOrders, (params) => get('/orders/hyatt-orders', params))
export const bindHyattOrder = pick(mock.bindHyattOrder, (data) => post('/orders/hyatt-orders/bind', data))
export const getAccorOrders = pick(mock.getAccorOrders, (params) => get('/orders/accor-orders', params))
export const bindAccorOrder = pick(mock.bindAccorOrder, (data) => post('/orders/accor-orders/bind', data))

export const api = () => {}
