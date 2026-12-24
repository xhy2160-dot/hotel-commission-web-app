import { inDayRange } from '@/utils/range.js'
import { buildDashboardSeries } from '@/utils/dashboardSeries.js'
import { buildFirstOrderRates } from '@/utils/firstOrderRates.js'
import { buildReturningOrderStats } from '@/utils/returningOrderStats.js'
import { buildBusinessStats } from '@/utils/businessStats.js'
import { buildPromoMetrics, campaignWindow, formatBeijing, parseBeijing } from '@/utils/promoMetrics.js'

// Preview stand-ins only. Live admin reads site2_app_vip_level.

const vipLevels = [
  { id: 1, vip_name: '普通会员', rebate_rate: 0.05 },
  { id: 2, vip_name: '银卡', rebate_rate: 0.08 },
  { id: 3, vip_name: '金卡', rebate_rate: 0.1 },
]

const users = [
  { id: 8, legal_name: '林可', nickname: 'kiki', registered_at: '2026-03-11 14:02:00', vip_id: 3, status: 'active', inviter_id: null },
  { id: 12, legal_name: '陈晓', nickname: '晓晓', registered_at: '2026-04-02 09:12:00', vip_id: 2, status: 'active', inviter_id: 8 },
  { id: 19, legal_name: '王磊', nickname: '磊磊', registered_at: '2026-06-18 16:40:00', vip_id: 1, status: 'active', inviter_id: 12 },
  { id: 27, legal_name: '赵敏', nickname: '敏敏', registered_at: '2026-08-09 11:05:00', vip_id: 1, status: 'inactive', inviter_id: null },
  { id: 31, legal_name: '周宁', nickname: '宁宁', registered_at: '2026-08-20 10:00:00', vip_id: 1, status: 'active', inviter_id: null },
  { id: 32, legal_name: '吴凡', nickname: '凡凡', registered_at: '2026-07-01 09:30:00', vip_id: 1, status: 'active', inviter_id: 8 },
]

function commissionSnapshot(lines, rebateRate) {
  const calc_lines = lines.map((line) => {
    const cny = Math.round((Number(line.amount) / Number(line.fx_rate)) * 100) / 100
    return { ...line, cny: cny.toFixed(2) }
  })
  const commission = calc_lines.reduce((sum, line) => sum + Number(line.cny), 0)
  const amount = Math.round(commission * rebateRate * 100) / 100
  return {
    calc_lines,
    commission_cny: commission.toFixed(2),
    amount: amount.toFixed(2),
    rebate_rate: rebateRate,
    has_snapshot: true,
  }
}

const orders = [
  {
    id: 101,
    order_no: 'FZ20260906001',
    user_id: 12,
    confirmation_num: '3374032874',
    hotel_name_cn: '上海静安香格里拉',
    check_in_date: '2026-09-02',
    check_out_date: '2026-09-05',
    status: 2,
    remark: '',
    appeal_id: null,
    createdAt: '2026-09-06T02:18:00.000Z',
    submitted_at: '2026-09-06 10:18:00',
    source: '小程序',
    cashback_date: '2026-09-12',
    calculated_at: '2026-09-06 10:20:11',
    ...commissionSnapshot([
      { source: 'ONYX', amount: '14.00', currency: 'USD', fx_rate: '0.14' },
      { source: 'TACS', amount: '7.00', currency: 'USD', fx_rate: '0.14' },
    ], 0.08),
  },
  {
    id: 102,
    order_no: 'FZ20260912008',
    user_id: 12,
    confirmation_num: '8841209931',
    hotel_name_cn: '东京帝国酒店',
    check_in_date: '2026-09-10',
    check_out_date: '2026-09-12',
    status: 1,
    remark: '已匹配 ONYX',
    manual_bind: 'ONYX-BIND-102',
    appeal_id: null,
    createdAt: '2026-09-12T06:02:00.000Z',
    submitted_at: '2026-09-12 14:02:00',
    source: '小程序',
    cashback_date: '2026-09-19',
    calculated_at: '2026-09-12 14:06:40',
    ...commissionSnapshot([
      { source: 'ONYX', amount: '2000', currency: 'JPY', fx_rate: '20' },
    ], 0.08),
  },
  {
    id: 88,
    order_no: 'FZ20260502014',
    user_id: 8,
    confirmation_num: '220198334',
    hotel_name_cn: '香港丽思卡尔顿',
    check_in_date: '2026-05-01',
    check_out_date: '2026-05-03',
    status: 2,
    commission_status: 'no-comm',
    remark: '快照上线前入账',
    appeal_id: 3,
    createdAt: '2026-05-04T01:11:00.000Z',
    submitted_at: '2026-05-04 09:11:00',
    source: '小程序',
    amount: '120.00',
    commission_cny: null,
    rebate_rate: null,
    calc_lines: [],
    cashback_date: null,
    calculated_at: null,
    has_snapshot: false,
  },
  {
    id: 130,
    order_no: 'FZ20260918003',
    user_id: 19,
    confirmation_num: '5519027760',
    hotel_name_cn: '新加坡滨海湾金沙',
    check_in_date: '2026-09-16',
    check_out_date: '2026-09-18',
    status: 0,
    remark: '',
    appeal_id: null,
    createdAt: '2026-09-18T08:40:00.000Z',
    submitted_at: '2026-09-18 16:40:00',
    source: '小程序',
    cashback_date: '2026-09-25',
    calculated_at: '2026-09-18 16:41:02',
    ...commissionSnapshot([
      { source: 'TACS', amount: '9.00', currency: 'SGD', fx_rate: '0.18' },
    ], 0.05),
  },
  {
    id: 141,
    order_no: 'FZ20260822001',
    user_id: 31,
    confirmation_num: '6612001100',
    hotel_name_cn: '杭州西溪喜来登',
    check_in_date: '2026-08-21',
    check_out_date: '2026-08-22',
    status: 1,
    remark: '',
    appeal_id: null,
    createdAt: '2026-08-22T02:10:00.000Z',
    submitted_at: '2026-08-22 10:10:00',
    source: '小程序',
    cashback_date: '2026-08-29',
    calculated_at: '2026-08-22 10:12:00',
    ...commissionSnapshot([
      { source: 'ONYX', amount: '8.00', currency: 'USD', fx_rate: '0.14' },
    ], 0.05),
  },
  {
    id: 142,
    order_no: 'FZ20260720001',
    user_id: 32,
    confirmation_num: '7712002200',
    hotel_name_cn: '成都太古里博舍',
    check_in_date: '2026-07-18',
    check_out_date: '2026-07-20',
    status: 2,
    remark: '',
    appeal_id: null,
    createdAt: '2026-07-20T03:00:00.000Z',
    submitted_at: '2026-07-20 11:00:00',
    source: '小程序',
    cashback_date: '2026-07-27',
    calculated_at: '2026-07-20 11:03:00',
    ...commissionSnapshot([
      { source: 'TACS', amount: '6.00', currency: 'USD', fx_rate: '0.14' },
    ], 0.05),
  },
]

const withdrawals = {
  wechat: [
    {
      id: 2,
      out_bill_no: 'WX20260902007',
      user_id: 8,
      real_name: 'Lin Ke',
      amount: '120.00',
      status: 2,
      reviewer_staff_id: '管理员',
      paid_at: '2026-09-03T03:20:00.000Z',
      created_at: '2026-09-02T08:00:00.000Z',
    },
    {
      id: 9,
      out_bill_no: 'WX20260915002',
      user_id: 19,
      real_name: '王磊',
      amount: '80.00',
      status: 0,
      reviewer_staff_id: '',
      paid_at: '',
      created_at: '2026-09-15T04:00:00.000Z',
    },
    {
      id: 10,
      out_bill_no: 'WX20260828011',
      user_id: 12,
      real_name: '陈晓',
      amount: '330.24',
      status: 2,
      reviewer_staff_id: '管理员',
      paid_at: '2026-08-29T02:10:00.000Z',
      created_at: '2026-08-28T09:12:00.000Z',
    },
  ],
  alipay: [
    {
      id: 21,
      out_biz_no: 'ALI20260916001',
      user_id: 12,
      real_name: '陈晓',
      payee_account: 'chen@example.com',
      amount: '50.00',
      status: 0,
      created_at: '2026-09-16T04:00:00.000Z',
    },
  ],
}

const appeals = [
  {
    id: 3,
    user_id: 8,
    hotel_order_id: 88,
    confirmation_num: '220198334',
    amount: '120.00',
    status: 1,
    content: '离店后佣金未到账，申请复核',
    reply_content: '已核对，维持原返现',
    create_time: '2026-05-20 11:00:00',
    update_time: '2026-05-21 09:00:00',
    staff: '管理员',
  },
]

function shiftDay(offset, hour = 10) {
  const date = new Date()
  date.setHours(hour, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  const pad = (num) => String(num).padStart(2, '0')
  const text = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(hour)}:00:00`
  return { text, ymd: text.slice(0, 10), unix: Math.floor(date.getTime() / 1000) }
}

const todayStamp = shiftDay(0, 9)
const yesterdayStamp = shiftDay(-1, 15)

users.push({
  id: 41,
  legal_name: '周宁',
  nickname: '宁宁',
  registered_at: todayStamp.text,
  vip_id: 1,
  status: 'active',
  inviter_id: 12,
})

orders.push(
  {
    id: 201,
    order_no: 'FZ-TODAY-01',
    user_id: 41,
    confirmation_num: '9900112233',
    hotel_name_cn: '北京国贸大酒店',
    check_in_date: todayStamp.ymd,
    check_out_date: todayStamp.ymd,
    status: 1,
    commission_status: 'no-comm',
    remark: '',
    appeal_id: 9,
    createdAt: new Date(todayStamp.unix * 1000).toISOString(),
    submitted_at: todayStamp.text,
    source: '小程序',
    cashback_date: todayStamp.ymd,
    calculated_at: todayStamp.text,
    ...commissionSnapshot([
      { source: 'ONYX', amount: '10.00', currency: 'CNY', fx_rate: '1' },
    ], 0.05),
  },
  {
    id: 200,
    order_no: 'FZ-YDAY-01',
    user_id: 12,
    confirmation_num: '9900112200',
    hotel_name_cn: '广州四季酒店',
    check_in_date: yesterdayStamp.ymd,
    check_out_date: yesterdayStamp.ymd,
    status: 0,
    remark: '',
    appeal_id: null,
    createdAt: new Date(yesterdayStamp.unix * 1000).toISOString(),
    submitted_at: yesterdayStamp.text,
    source: '小程序',
    cashback_date: yesterdayStamp.ymd,
    calculated_at: yesterdayStamp.text,
    ...commissionSnapshot([
      { source: 'ONYX', amount: '14.00', currency: 'USD', fx_rate: '0.14' },
    ], 0.08),
  },
  {
    id: 210,
    order_no: 'FZ-HILTON-01',
    user_id: 8,
    confirmation_num: 'HILTON-210',
    hotel_name_cn: '北京希尔顿逸林',
    check_in_date: '2026-09-01',
    check_out_date: '2026-09-03',
    status: 1,
    submitted_at: '2026-09-04 10:00:00',
    createdAt: '2026-09-04T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '20.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 211,
    order_no: 'FZ-HYATT-01',
    user_id: 12,
    confirmation_num: 'HYATT-211',
    hotel_name_cn: '北京东方君悦',
    check_in_date: '2026-08-08',
    check_out_date: '2026-08-10',
    status: 2,
    submitted_at: '2026-08-11 10:00:00',
    createdAt: '2026-08-11T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'TACS', amount: '18.00', currency: 'USD', fx_rate: '0.14' }], 0.08),
  },
  {
    id: 212,
    order_no: 'FZ-IHG-01',
    user_id: 19,
    confirmation_num: 'IHG-212',
    hotel_name_cn: '广州天河洲际',
    check_in_date: '2026-07-01',
    check_out_date: '2026-07-04',
    status: 1,
    submitted_at: '2026-07-05 10:00:00',
    createdAt: '2026-07-05T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '22.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 213,
    order_no: 'FZ-ACCOR-01',
    user_id: 31,
    confirmation_num: 'ACCOR-213',
    hotel_name_cn: '成都索菲特泰合',
    check_in_date: '2026-06-10',
    check_out_date: '2026-06-12',
    status: 2,
    submitted_at: '2026-06-13 10:00:00',
    createdAt: '2026-06-13T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'TACS', amount: '16.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 214,
    order_no: 'FZ-COURTYARD-01',
    user_id: 8,
    confirmation_num: 'MAR-214',
    hotel_name_cn: '上海万豪万怡',
    check_in_date: '2026-09-12',
    check_out_date: '2026-09-14',
    status: 1,
    submitted_at: '2026-09-15 10:00:00',
    createdAt: '2026-09-15T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '12.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 215,
    order_no: 'FZ-HILTON-02',
    user_id: 12,
    confirmation_num: 'HILTON-215',
    hotel_name_cn: '深圳希尔顿酒店',
    check_in_date: '2026-09-20',
    check_out_date: '2026-09-22',
    status: 0,
    submitted_at: '2026-09-23 10:00:00',
    createdAt: '2026-09-23T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '15.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 216,
    order_no: 'FZ-SPRINGHILL-01',
    user_id: 8,
    confirmation_num: 'MAR-216',
    hotel_name_cn: 'SpringHill Suites by Marriott Woodbridge',
    check_in_date: '2026-09-18',
    check_out_date: '2026-09-20',
    status: 1,
    submitted_at: '2026-09-21 10:00:00',
    createdAt: '2026-09-21T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '11.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 217,
    order_no: 'FZ-TOWNEPLACE-01',
    user_id: 12,
    confirmation_num: 'MAR-217',
    hotel_name_cn: 'TownePlace Suites by Marriott Milpitas Silicon Valley',
    check_in_date: '2026-09-08',
    check_out_date: '2026-09-10',
    status: 1,
    submitted_at: '2026-09-11 10:00:00',
    createdAt: '2026-09-11T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '10.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 218,
    order_no: 'FZ-JW-01',
    user_id: 19,
    confirmation_num: 'MAR-218',
    hotel_name_cn: '成都茂业 JW 万豪酒店',
    check_in_date: '2026-08-20',
    check_out_date: '2026-08-22',
    status: 2,
    submitted_at: '2026-08-23 10:00:00',
    createdAt: '2026-08-23T02:00:00.000Z',
    source: '小程序',
    ...commissionSnapshot([{ source: 'ONYX', amount: '19.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 401,
    order_no: 'FZ-SEP-INELIGIBLE',
    user_id: 8,
    confirmation_num: 'SEP-401',
    hotel_name_cn: '上海静安香格里拉',
    check_in_date: '2026-09-06',
    check_out_date: '2026-09-08',
    status: 3,
    remark: '无佣金，可申诉',
    submitted_at: '2026-09-09 10:00:00',
    createdAt: '2026-09-09T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 402,
    order_no: 'FZ-SEP-APPEAL',
    user_id: 12,
    confirmation_num: 'SEP-402',
    hotel_name_cn: '北京东方君悦',
    check_in_date: '2026-09-07',
    check_out_date: '2026-09-09',
    status: 4,
    remark: '申诉处理中',
    submitted_at: '2026-09-10 10:00:00',
    createdAt: '2026-09-10T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 403,
    order_no: 'FZ-SEP-CANCEL',
    user_id: 19,
    confirmation_num: 'SEP-403',
    hotel_name_cn: '杭州西溪喜来登',
    check_in_date: '2026-09-08',
    check_out_date: '2026-09-10',
    status: 5,
    remark: '用户取消行程',
    submitted_at: '2026-09-08 10:00:00',
    createdAt: '2026-09-08T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 404,
    order_no: 'FZ-SEP-CLOSED',
    user_id: 31,
    confirmation_num: 'SEP-404',
    hotel_name_cn: '广州天河洲际',
    check_in_date: '2026-09-09',
    check_out_date: '2026-09-11',
    status: 5,
    remark: '申诉超时未操作，系统自动关闭',
    appeal_status: null,
    submitted_at: '2026-09-11 10:00:00',
    createdAt: '2026-09-11T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 407,
    order_no: 'FZ-SEP-CLOSED-DUP',
    user_id: 31,
    confirmation_num: 'SEP-407',
    hotel_name_cn: '广州天河洲际',
    check_in_date: '2026-09-09',
    check_out_date: '2026-09-11',
    status: 5,
    remark: '后台关闭，重复登记',
    submitted_at: '2026-09-11 11:00:00',
    createdAt: '2026-09-11T03:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 405,
    order_no: 'FZ-SEP-DELETED',
    user_id: 32,
    confirmation_num: 'SEP-405',
    hotel_name_cn: '成都索菲特泰合',
    check_in_date: '2026-09-10',
    check_out_date: '2026-09-12',
    status: 6,
    remark: '用户删除',
    submitted_at: '2026-09-12 10:00:00',
    createdAt: '2026-09-12T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
  {
    id: 406,
    order_no: 'FZ-CROSS-MONTH',
    user_id: 8,
    confirmation_num: 'SEP-406',
    hotel_name_cn: '深圳希尔顿酒店',
    check_in_date: '2026-09-16',
    check_out_date: '2026-09-18',
    status: 2,
    remark: '9月退房，11月入账，12月返现',
    submitted_at: '2026-09-19 10:00:00',
    createdAt: '2026-09-19T02:00:00.000Z',
    cashback_date: '2026-12-03',
    calculated_at: '2026-12-03 09:00:00',
    rebate_calculated_at: '2026-12-03 09:00:00',
    commission_received_at: '2026-11-12 15:00:00',
    ...commissionSnapshot([{ source: 'TACS', amount: '21.00', currency: 'USD', fx_rate: '0.14' }], 0.05),
  },
  {
    id: 408,
    order_no: 'FZ-DEC-FUTURE',
    user_id: 12,
    confirmation_num: 'DEC-408',
    hotel_name_cn: '北京希尔顿酒店',
    check_in_date: '2026-12-28',
    check_out_date: '2026-12-30',
    status: 0,
    remark: '',
    submitted_at: '2026-12-20 10:00:00',
    createdAt: '2026-12-20T02:00:00.000Z',
    amount: '0.00',
    commission_cny: null,
  },
)

withdrawals.wechat.push({
  id: 3,
  out_bill_no: 'WX-TODAY-01',
  user_id: 41,
  real_name: 'Zhou Ning',
  amount: '0.50',
  status: 0,
  reviewer_staff_id: '',
  paid_at: '',
  created_at: todayStamp.text,
})

appeals.push({
  id: 9,
  user_id: 41,
  hotel_order_id: 201,
  confirmation_num: '9900112233',
  amount: '0.50',
  status: 0,
  content: '希望尽快审核返现',
  reply_content: '',
  create_time: todayStamp.text,
  update_time: todayStamp.text,
  staff: '',
  images: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveKw6P9AAAAAElFTkSuQmCC',
})

appeals.push({
  id: 12,
  user_id: 12,
  hotel_order_id: 200,
  confirmation_num: '9900112200',
  amount: '1.12',
  status: 2,
  content: '金额与预期不符',
  reply_content: '核对后与佣金明细一致，维持原金额',
  create_time: yesterdayStamp.text,
  update_time: yesterdayStamp.text,
  staff: '客服小周',
})

const staffList = [
  { id: 1, nickname: '管理员', email: 'admin@flyingkite.site', phone: '16800000000', role: 'Manager', status: 1 },
  { id: 2, nickname: '客服小周', email: 'zhou@flyingkite.site', phone: '16800000002', role: 'Staff', status: 1 },
]

const mockUser = { id: 1, nickname: '管理员', email: 'admin@flyingkite.site', role: 'Manager' }

function vipOf(id) {
  return vipLevels.find((item) => item.id === Number(id)) || null
}

function userOf(id) {
  return users.find((item) => item.id === Number(id)) || null
}

function decorateUser(user, extraOrders = []) {
  const vip = vipOf(user.vip_id)
  const ownOrders = [...orders, ...extraOrders].filter((order) => order.user_id === user.id)
  const rebateSum = ownOrders.reduce((sum, order) => sum + Number(order.amount || 0), 0)
  const inviter = user.inviter_id ? userOf(user.inviter_id) : null
  return {
    ...user,
    vip_name: vip?.vip_name || '-',
    rebate_rate: vip?.rebate_rate ?? null,
    order_count: ownOrders.length,
    rebate_sum: rebateSum.toFixed(2),
    status_label: user.status === 'active' ? '正常' : '停用',
    inviter,
  }
}

function readParams(params) {
  if (!params) return {}
  if (typeof params.get === 'function') return Object.fromEntries(params.entries())
  return params
}

export const loginPost = async () => ({ user: mockUser })
export const authMeGet = async () => ({ user: mockUser })
export const logoutPost = async () => ({ data: true })

export const getVipLevels = async () => ({ data: vipLevels })

export const getAdminUsers = async (params = {}) => {
  const query = readParams(params)
  const keyword = String(query.q || '').trim().toLowerCase()
  const page = Number(query.page || 1)
  const limit = Number(query.limit || 10)
  let list = users.map((user) => decorateUser(user))
  if (keyword) {
    list = list.filter((user) => [user.id, user.nickname, user.legal_name].join(' ').toLowerCase().includes(keyword))
  }
  if (query.from || query.to) {
    list = list.filter((user) => inDayRange(user.registered_at, query.from, query.to))
  }
  const start = (page - 1) * limit
  return {
    data: list.slice(start, start + limit).map((user) => ({ ...user, status: user.status_label })),
    pagination: { currentPage: page, totalItems: list.length },
  }
}

export const getAdminUserDetail = async (id) => {
  const user = userOf(id)
  if (!user) throw new Error('用户不存在')
  const ownOrders = orders.filter((order) => order.user_id === user.id)
  const ownAppeals = appeals.filter((item) => item.user_id === user.id)
  const ownWithdrawals = [
    ...withdrawals.zelle.filter((item) => item.user_id === user.id).map((item) => ({ ...item, channel: 'zelle' })),
    ...withdrawals.wechat.filter((item) => item.user_id === user.id).map((item) => ({ ...item, channel: 'wechat' })),
  ]
  return {
    data: {
      user: decorateUser(user),
      vip_levels: vipLevels,
      orders: ownOrders,
      rebates: ownOrders.filter((order) => order.has_snapshot),
      withdrawals: ownWithdrawals,
      appeals: ownAppeals,
    },
  }
}

export const updateAdminUser = async (data) => {
  const user = userOf(data.id)
  if (!user) throw new Error('用户不存在')
  user.vip_id = Number(data.vip_id)
  user.status = data.status
  return { data: decorateUser(user) }
}

export const getUserOrders = async (params) => {
  const query = readParams(params)
  const page = Number(query.page || 1)
  const limit = Number(query.limit || 10)
  let list = orders
  if (query.confirmation) {
    const keyword = String(query.confirmation).trim()
    list = list.filter((order) => {
      const hay = `${order.confirmation_num || ''} ${order.manual_bind || ''} ${order.order_no || ''}`
      return hay.includes(keyword)
    })
  }
  if (query.hotel) {
    const keyword = String(query.hotel).trim().toLowerCase()
    list = list.filter((order) => {
      const hay = `${order.hotel_name_cn || ''} ${order.hotel_name_en || ''} ${order.hotel_name || ''}`.toLowerCase()
      return hay.includes(keyword)
    })
  }
  if (query.check_in) {
    list = list.filter((order) => String(order.check_in_date || '').slice(0, 10) === String(query.check_in))
  }
  if (query.check_out) {
    list = list.filter((order) => String(order.check_out_date || '').slice(0, 10) === String(query.check_out))
  }
  if (query.checkout_from) {
    list = list.filter((order) => String(order.check_out_date || '').slice(0, 10) >= String(query.checkout_from))
  }
  if (query.checkout_to) {
    list = list.filter((order) => String(order.check_out_date || '').slice(0, 10) <= String(query.checkout_to))
  }
  if (query.status && query.status !== 'All') {
    list = list.filter((order) => String(order.status) === String(query.status))
  }
  if (query.cashback === '1') {
    list = list.filter((order) => [1, 2].includes(Number(order.status)))
    if (query.from || query.to) {
      list = list.filter((order) => inDayRange(order.submitted_at, query.from, query.to))
    }
  } else if (query.from || query.to) {
    list = list.filter((order) => inDayRange(order.submitted_at, query.from, query.to))
  }
  const start = (page - 1) * limit
  return {
    data: list.slice(start, start + limit),
    pagination: { currentPage: page, totalItems: list.length },
  }
}

export const getOderByConfirm = async (query) => {
  const keyword = String(query?.confirmation || '').trim()
  return { data: orders.filter((order) => order.confirmation_num.includes(keyword)) }
}

export const getOrderDetail = async (id) => {
  const order = orders.find((item) => item.id === Number(id))
  if (!order) throw new Error('订单不存在')
  const user = decorateUser(userOf(order.user_id))
  const appeal = appeals.find((item) => item.hotel_order_id === order.id) || null
  return { data: { order, user, appeal } }
}

export const getWithdrawals = async (params) => {
  const query = readParams(params)
  const type = query.type === 'alipay' || query.type === 'wechat'
    ? query.type
    : 'wechat'
  let list = withdrawals[type] || []
  if (query.pending === '1') {
    list = list.filter((item) => Number(item.status) === 0)
  }
  if (query.from || query.to) {
    list = list.filter((item) => inDayRange(item.create_time || item.created_at, query.from, query.to))
  }
  return { data: list, pagination: { totalItems: list.length } }
}

function allWithdrawals() {
  return [
    ...withdrawals.wechat.map((item) => ({ ...item, channel: 'wechat', at: item.created_at })),
    ...(withdrawals.alipay || []).map((item) => ({ ...item, channel: 'alipay', at: item.created_at })),
  ]
}

export const getDashboard = async (rangeQuery = {}) => {
  const from = rangeQuery.from
  const to = rangeQuery.to
  const newUsers = users.filter((user) => inDayRange(user.registered_at, from, to))
  const newOrders = orders.filter((order) => inDayRange(order.submitted_at, from, to))
  const cashbackOrders = orders.filter((order) => [1, 2].includes(Number(order.status)) && inDayRange(order.submitted_at, from, to))
  const periodWithdrawals = allWithdrawals().filter((item) => inDayRange(item.at, from, to))
  const pendingWithdrawals = periodWithdrawals.filter((item) => (
    Number(item.status) === 0 && (item.channel === 'wechat' || item.channel === 'alipay')
  ))
  const periodAppeals = appeals.filter((item) => inDayRange(item.create_time, from, to))
  const pendingAppeals = periodAppeals.filter((item) => Number(item.status) === 0)
  const firstOrder = buildFirstOrderRates(users, orders)
  return {
    data: {
      newUsers: newUsers.length,
      newOrders: newOrders.length,
      cashbackOrders: cashbackOrders.length,
      withdrawalApplies: periodWithdrawals.length,
      pendingWithdrawals: pendingWithdrawals.length,
      pendingAppeals: pendingAppeals.length,
      first_order_7d: firstOrder.days7,
      first_order_30d: firstOrder.days30,
    },
  }
}

export const getFirstOrderRates = async (query = {}) => ({
  data: buildFirstOrderRates(users, orders, query),
})

export const getDashboardSeries = async (query = {}) => ({
  data: buildDashboardSeries(users, orders, query),
})

export const getWechatMerchantBalance = async () => ({
  data: {
    mchid: '17****2712',
    queried_at: new Date().toISOString(),
    available: 1280.5,
    pending: 0,
    accounts: [
      { type: 'BASIC', label: '基本户', available: 1280.5, pending: 0 },
      { type: 'OPERATION', label: '运营账户', available: 320, pending: 0 },
      { type: 'FEES', label: '手续费账户', available: 0, pending: 0 },
    ],
  },
})

export const getAlipayMerchantBalance = async () => ({
  data: {
    queried_at: new Date().toISOString(),
    available: 864.2,
    pending: 0,
    source: 'realtime',
    accounts: [
      { type: 'ALIPAY', label: '支付宝账户', available: 864.2, pending: 0 },
    ],
  },
})

function mockScrapers() {
  const rows = []
  let id = 1
  for (const order of orders) {
    const received = order.commission_received_at || order.calculated_at || order.submitted_at
    const lines = Array.isArray(order.calc_lines) ? order.calc_lines : []
    if (lines.length) {
      for (const line of lines) {
        rows.push({
          id: id++,
          confirmation_number: order.confirmation_num,
          departure_date: order.check_out_date,
          property_name: order.hotel_name_cn,
          amount_cny: Number(line.cny || 0),
          received_at: received,
        })
      }
    } else if (Number(order.commission_cny) > 0) {
      rows.push({
        id: id++,
        confirmation_number: order.confirmation_num,
        departure_date: order.check_out_date,
        property_name: order.hotel_name_cn,
        amount_cny: Number(order.commission_cny),
        received_at: received,
      })
    }
  }
  rows.push(
    {
      id: id++,
      confirmation_number: 'UNMATCHED-SEP',
      departure_date: '2026-09-15',
      property_name: '上海外滩华尔道夫',
      amount_cny: 88.5,
      received_at: '2026-11-04 12:00:00',
    },
    {
      id: id++,
      confirmation_number: 'UNASSIGNED-1',
      departure_date: '',
      property_name: 'Unknown Property',
      amount_cny: 36.2,
      received_at: '2026-10-08 12:00:00',
    },
  )
  return rows
}

export const getBusinessStats = async (query = {}) => {
  const from = query.from
  const now = new Date()
  const to = query.to || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const built = buildBusinessStats({
    orders,
    scrapers: mockScrapers(),
    withdrawals: allWithdrawals().map((item) => ({
      ...item,
      paid: (item.channel === 'wechat' || item.channel === 'alipay') && Number(item.status) === 2,
    })),
    users,
    from,
    to,
    group: query.group,
  })
  const firstOrder = buildFirstOrderRates(users, orders, { from, to })
  const firstByMonth = new Map(firstOrder.months.map((row) => [row.month, row]))
  const months = built.cashflow.map((row) => {
    const growth = built.growth.find((item) => item.month === row.month) || { orders: 0, users: 0 }
    return {
      month: row.month,
      commission: row.commission,
      rebate: row.rebate,
      payout: row.payout,
      profit: (Number(row.commission) - Number(row.rebate)).toFixed(2),
      orders: growth.orders,
      users: growth.users,
      first_order_7d: firstByMonth.get(row.month)?.days7 || { converted: 0, cohort: 0, rate: null },
      first_order_30d: firstByMonth.get(row.month)?.days30 || { converted: 0, cohort: 0, rate: null },
    }
  })
  const vipRows = vipLevels.map((vip) => ({
    vip_name: vip.vip_name,
    rebate_rate: vip.rebate_rate,
    count: users.filter((user) => user.vip_id === vip.id).length,
  }))
  return { data: { ...built, months, vips: vipRows } }
}

export const getReturningOrderStats = async (query = {}) => (
  { data: buildReturningOrderStats(orders, query) }
)

export const updateWithdrawalStatus = async () => ({ data: true })

export const getAppeals = async () => ({
  data: appeals.map((item) => {
    const order = orders.find((row) => row.id === item.hotel_order_id)
    return {
      ...item,
      order: order
        ? { ...order, confirmation_num: order.confirmation_num || item.confirmation_num }
        : { confirmation_num: item.confirmation_num, amount: item.amount },
      user: userOf(item.user_id),
    }
  }),
})

export const updateAppealStatus = async (payload) => {
  const appeal = appeals.find((item) => Number(item.id) === Number(payload.id))
  if (appeal) {
    const nextStatus = payload.status === 'approve' ? 1 : payload.status === 'reject' ? 2 : Number(payload.status)
    appeal.status = nextStatus
    appeal.reply_content = payload.reply_content || payload.remark || ''
    appeal.staff = payload.staff || '管理员'
    const now = new Date()
    const pad = (num) => String(num).padStart(2, '0')
    appeal.update_time = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  }
  return { data: true }
}

export const getAllStaff = async () => ({ staffList })

export const getScrapperOrders = async (query = {}) => {
  const tab = Number(query.tab ?? 0)
  const data = tab === 0
    ? [{
        id: 1,
        confirmation_number: '3374032874',
        gnr_num: 'GNR1',
        property_name: 'Courtyard Test',
        guest_last_name: 'LUO',
        arrival_date: '2026-09-02T00:00:00.000Z',
        departure_date: '2026-09-05T00:00:00.000Z',
        commission_amount: '17.85',
        commission_currency: 'USD',
        commission_status: 'Paid',
        createdAt: '2026-09-10 12:00:00',
      }]
    : [{
        tacs_id: 10293,
        payor_name: 'Courtyard Test',
        guest_name: 'LUO, WENWEI',
        confirmation: '3374032874',
        arrival: '2026-09-02T00:00:00.000Z',
        departure: '2026-09-05T00:00:00.000Z',
        txn: 'Paid',
        payment_amt: '17.85',
        payment_curr: 'USD',
        paid_amt: '17.85',
        paid_curr: 'USD',
        createdAt: '2026-09-10 12:00:00',
      }]
  return { data, pagination: { totalItems: data.length } }
}

export const searchScraperOrders = async (query = {}) => {
  const keyword = String(query.query ?? '').trim()
  const id = String(query.id ?? '').trim()
  const rows = [
    {
      id: 1,
      confirmation_number: '3374032874',
      gnr_num: 'GNR1',
      property_name: 'Courtyard Test',
      guest_last_name: 'LUO',
      arrival_date: '2026-09-02',
      departure_date: '2026-09-05',
      commission_amount: '17.85',
      commission_currency: 'USD',
      commission_status: 'Paid',
    },
    {
      tacs_id: 10293,
      payor_name: 'Courtyard Test',
      guest_name: 'LUO, WENWEI',
      confirmation: '3374032874',
      arrival: '2026-09-02',
      departure: '2026-09-05',
      txn: 'Paid',
      payment_amt: '17.85',
      payment_curr: 'USD',
    },
  ]
  const data = rows.filter((row) => {
    const matchQuery = !keyword || [row.confirmation_number, row.confirmation, row.gnr_num].some((value) => String(value || '').includes(keyword))
    const matchId = !id || [row.id, row.tacs_id].some((value) => String(value ?? '') === id)
    return matchQuery && matchId
  })
  return { success: true, data }
}

export const getRecentManualOrders = async () => ({ data: [] })

export const postManualOrder = async () => ({ data: true })

export const addArticlePost = async () => ({ data: true })

const userNotices = [
  { id: 2, user_id: 2, subject: '返现到账提醒', content: '您的返现已到账，请在钱包中查看。', create_time: shiftDay(-1, 11).unix, read_time: null },
  { id: 1, user_id: 1, subject: '欢迎使用飞筝', content: '感谢注册，如有问题请联系客服。', create_time: shiftDay(-3, 9).unix, read_time: shiftDay(-2, 20).unix },
]

export const sendUserNotice = async ({ user_id, subject, content }) => {
  const id = (userNotices[0]?.id || 0) + 1
  userNotices.unshift({ id, user_id: Number(user_id), subject, content, create_time: Math.floor(Date.now() / 1000), read_time: null })
  return { success: true, data: { id } }
}

export const getUserNotices = async ({ page = 1, limit = 20 } = {}) => {
  const start = (page - 1) * limit
  return { success: true, data: { list: userNotices.slice(start, start + limit), total: userNotices.length, page, limit } }
}

export const addStaff = async () => ({ data: true })

export const updateStaffPost = async () => ({ user: staffList[0] })

export const getWithdrawalReviewers = async () => ({ data: staffList })

const promoCampaigns = [
  {
    id: 1,
    platform: '小红书',
    start_at: '2026-09-16 10:00:00',
    duration_days: 7,
    amount: 800,
    baseline_daily: null,
    note: '模拟投放，仅本地预览',
  },
]

function userFlags(user) {
  const own = orders.filter((order) => order.user_id === user.id)
  return {
    at: parseBeijing(user.registered_at),
    orderCount: own.length,
    hasOrder: own.length > 0,
    hasCashback: own.some((order) => [1, 2].includes(Number(order.status))),
  }
}

function countMockUsers(start, end, kind) {
  return users.map(userFlags).filter((user) => {
    if (!user.at || user.at < start || user.at >= end) return false
    if (kind === 'acq') return user.hasOrder
    if (kind === 'cpa') return user.hasCashback
    return true
  }).length
}

function countMockOrders(start, end) {
  return users.map(userFlags).reduce((sum, user) => {
    if (!user.at || user.at < start || user.at >= end) return sum
    return sum + user.orderCount
  }, 0)
}

function decoratePromo(row) {
  const win = campaignWindow(row.start_at, row.duration_days)
  if (!win) return { ...row, score: 0, score_label: '无效' }
  const metrics = buildPromoMetrics({
    durationDays: row.duration_days,
    amount: row.amount,
    baselineDailyOverride: row.baseline_daily,
    preLeads: countMockUsers(win.baselineStart, win.start, 'leads'),
    preAcq: countMockUsers(win.baselineStart, win.start, 'acq'),
    preCpa: countMockUsers(win.baselineStart, win.start, 'cpa'),
    preOrders: countMockOrders(win.baselineStart, win.start),
    actualLeads: countMockUsers(win.start, win.end, 'leads'),
    actualAcq: countMockUsers(win.start, win.end, 'acq'),
    actualCpa: countMockUsers(win.start, win.end, 'cpa'),
    actualOrders: countMockOrders(win.start, win.end),
  })
  return {
    ...row,
    end_at: formatBeijing(win.end) + ':00',
    users_from: row.start_at.slice(0, 10),
    users_to: new Date(win.end.getTime() - 1000).toISOString().slice(0, 10),
    ...metrics,
  }
}

export const getPromotions = async () => ({ data: promoCampaigns.map(decoratePromo) })

export const previewPromotion = async (query = {}) => ({
  data: decoratePromo({
    platform: query.platform || '',
    start_at: query.start_at,
    duration_days: query.duration_days,
    amount: query.amount,
    baseline_daily: query.baseline_daily === '' ? null : query.baseline_daily,
    note: '',
  }),
})

export const getPromotionDetail = async (id) => {
  const row = promoCampaigns.find((item) => Number(item.id) === Number(id))
  if (!row) throw new Error('推广记录不存在')
  return { data: decoratePromo(row) }
}

export const createPromotion = async (data) => {
  const row = {
    id: Date.now(),
    platform: data.platform,
    start_at: String(data.start_at).replace('T', ' '),
    duration_days: Number(data.duration_days),
    amount: Number(data.amount),
    baseline_daily: data.baseline_daily === '' || data.baseline_daily == null ? null : Number(data.baseline_daily),
    note: data.note || '',
  }
  promoCampaigns.unshift(row)
  return { data: decoratePromo(row) }
}

export const updatePromotion = async (data) => {
  const row = promoCampaigns.find((item) => Number(item.id) === Number(data.id))
  if (!row) throw new Error('推广记录不存在')
  Object.assign(row, {
    platform: data.platform,
    start_at: String(data.start_at).replace('T', ' '),
    duration_days: Number(data.duration_days),
    amount: Number(data.amount),
    baseline_daily: data.baseline_daily === '' || data.baseline_daily == null ? null : Number(data.baseline_daily),
    note: data.note || '',
  })
  return { data: decoratePromo(row) }
}

export const getHotelGroupStats = async (query = {}) => {
  const { buildHotelGroupStats } = await import('@/utils/hotelGroups.js')
  let list = orders
  if (query.from || query.to) {
    list = list.filter((order) => inDayRange(order.submitted_at, query.from, query.to))
  }
  return { data: buildHotelGroupStats(list, query) }
}

export const deletePromotion = async (data) => {
  const index = promoCampaigns.findIndex((item) => Number(item.id) === Number(data.id))
  if (index >= 0) promoCampaigns.splice(index, 1)
  return { data: { id: data.id } }
}

// --- Hyatt (Onyx) orders: mirrors Site2OnyxOrderSummary filter chain_code='HY', funding_status='FUNDED', commission_status='COMMISSION' ---
const hyattOrders = [
  { id: 9001, transaction_id: 'HY-TXN-9001', chain_code: 'HY', chain_name: 'Hyatt', brand_name: 'Grand Hyatt', property_name: '北京东方君悦大酒店', guest_last_name: 'ZHANG', confirmation_number: 'HY88412001', arrival_date: '2026-09-10', departure_date: '2026-09-12', nights: 2, rooms: 1, commission_amount: '128.50', commission_currency: 'USD', payment_amount: '128.50', payment_currency: 'USD', payment_date: '2026-09-20', invoice_number: 'INV-HY-001', funding_status: 'FUNDED', commission_status: 'COMMISSION', createdAt: '2026-09-20T02:00:00.000Z' },
  { id: 9002, transaction_id: 'HY-TXN-9002', chain_code: 'HY', chain_name: 'Hyatt', brand_name: 'Park Hyatt', property_name: '上海柏悦酒店', guest_last_name: 'LI', confirmation_number: 'HY88412002', arrival_date: '2026-08-08', departure_date: '2026-08-10', nights: 2, rooms: 1, commission_amount: '210.00', commission_currency: 'USD', payment_amount: '210.00', payment_currency: 'USD', payment_date: '2026-08-18', invoice_number: 'INV-HY-002', funding_status: 'FUNDED', commission_status: 'COMMISSION', createdAt: '2026-08-18T02:00:00.000Z' },
]

export const bindHyattOrder = async (data) => {
  const row = hyattOrders.find((item) => item.id === Number(data?.id))
  if (!row) throw new Error('凯悦订单不存在')
  row.bound_order_no = String(data?.customer_order_no || '').trim()
  return { data: row }
}

export const getHyattOrders = async (params) => {
  const query = readParams(params)
  const page = Number(query.page || 1)
  const limit = Number(query.limit || 10)
  let list = [...hyattOrders]
  const keyword = String(query.confirmation || query.q || '').trim()
  if (keyword) list = list.filter((row) => String(row.confirmation_number || '').includes(keyword))
  if (query.from || query.to) list = list.filter((row) => inDayRange(row.arrival_date, query.from, query.to))
  list.sort((a, b) => b.id - a.id)
  const start = (page - 1) * limit
  return {
    data: list.slice(start, start + limit),
    pagination: { currentPage: page, totalItems: list.length, totalPages: Math.ceil(list.length / limit) || 1, pageSize: limit },
  }
}

// --- Accor (Onyx) orders: mirrors Site2OnyxOrderSummary filter chain_name='ACCOR', funding_status='FUNDED', commission_status='COMMISSION' ---
const accorOrders = [
  { id: 9101, transaction_id: 'AC-TXN-9101', chain_code: 'RT', chain_name: 'ACCOR', brand_name: 'Sofitel', property_name: '上海海仑宾馆索菲特酒店', guest_last_name: 'WANG', confirmation_number: 'AC77412001', arrival_date: '2026-09-15', departure_date: '2026-09-17', nights: 2, rooms: 1, commission_amount: '96.00', commission_currency: 'USD', payment_amount: '96.00', payment_currency: 'USD', payment_date: '2026-09-25', invoice_number: 'INV-AC-001', funding_status: 'FUNDED', commission_status: 'COMMISSION', createdAt: '2026-09-25T02:00:00.000Z' },
  { id: 9102, transaction_id: 'AC-TXN-9102', chain_code: 'RT', chain_name: 'ACCOR', brand_name: 'Novotel', property_name: '北京诺富特和平宾馆', guest_last_name: 'CHEN', confirmation_number: 'AC77412002', arrival_date: '2026-08-20', departure_date: '2026-08-21', nights: 1, rooms: 1, commission_amount: '54.30', commission_currency: 'USD', payment_amount: '54.30', payment_currency: 'USD', payment_date: '2026-08-30', invoice_number: 'INV-AC-002', funding_status: 'FUNDED', commission_status: 'COMMISSION', createdAt: '2026-08-30T02:00:00.000Z' },
]

export const bindAccorOrder = async (data) => {
  const row = accorOrders.find((item) => item.id === Number(data?.id))
  if (!row) throw new Error('雅高订单不存在')
  row.bound_order_no = String(data?.customer_order_no || '').trim()
  return { data: row }
}

export const getAccorOrders = async (params) => {
  const query = readParams(params)
  const page = Number(query.page || 1)
  const limit = Number(query.limit || 10)
  let list = [...accorOrders]
  const keyword = String(query.confirmation || query.q || '').trim()
  if (keyword) list = list.filter((row) => String(row.confirmation_number || '').includes(keyword))
  if (query.from || query.to) list = list.filter((row) => inDayRange(row.arrival_date, query.from, query.to))
  list.sort((a, b) => b.id - a.id)
  const start = (page - 1) * limit
  return {
    data: list.slice(start, start + limit),
    pagination: { currentPage: page, totalItems: list.length, totalPages: Math.ceil(list.length / limit) || 1, pageSize: limit },
  }
}

