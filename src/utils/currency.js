const currency = (process.env.REACT_APP_CURRENCY || "USD").toUpperCase();
const formatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatCurrency = (amount) => formatter.format(Number(amount) || 0);
