export const turns = [
  ['会员定级想从总资产改成净资产，帮我分析一下影响', 'discuss', 'none', []],
  ['存量不变，新客户按净资产定级，帮我画个原型', 'create', 'business', ['bind', 'prototype'], '存量会员不变，新客户按净资产定级'],
  ['去掉适用范围单选，默认新增客户，加规则试算。合成样例：10 万黄金、50 万白金', 'revise', 'business', ['bind', 'prototype'], '新增客户示例：10 万黄金、50 万白金'],
  ['试算改成抽屉', 'revise', 'visual', ['prototype']],
  ['就按这版生成需求规格说明书', 'revise', 'document', ['document']],
  ['负净资产按最低等级，原型文档一起改', 'revise', 'business', ['bind', 'prototype', 'document'], '负净资产按最低等级'],
  ['定稿，准备评审', 'review_request', 'none', ['propose']],
]
export const discussion = '需核对存量会员、定级口径和相关下游系统的影响。'
