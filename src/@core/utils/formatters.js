// TODO: Try to implement this: https://twitter.com/fireship_dev/status/1565424801216311297

// 千分位分组：逐字符插入逗号，替代原来的 `/\B(?=(\d{3})+(?!\d))/g`
// （该正则被 sonarjs/super-linear-regex 判为回溯风险；这里只处理纯数字串，行为等价）
const groupThousands = digits => {
  let result = ''

  for (let index = 0; index < digits.length; index++) {
    if (index > 0 && (digits.length - index) % 3 === 0) {
      result += ','
    }

    result += digits[index]
  }

  return result
}

export const kFormatter = num => {
  return Math.abs(num) > 9999
    ? `${Math.sign(num) * +((Math.abs(num) / 1000).toFixed(1))}k`
    : groupThousands(Math.abs(num).toFixed(0))
}
