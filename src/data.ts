export const formatMoney = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

export const formatCompactMoney = (amount: number) => `₹${(amount / 100000).toFixed(amount >= 10000000 ? 2 : 1)} L`
