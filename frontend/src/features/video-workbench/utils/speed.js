// Use the rates advertised by this recording. The embed rounds unsupported
// values toward 1, so an arbitrary continuous slider would give false readings.
export function playbackRates(values) {
  return [...new Set([1, ...(values || []).filter(value => Number.isFinite(value) && value > 0)])].sort((a, b) => a - b);
}

export function speedPresets(rates) {
  if (rates.length <= 5) return rates;
  const preferred = [1, 1.25, 1.5, 2, 3, 0.5, ...rates];
  return [...new Set(preferred.filter(value => rates.includes(value)))].slice(0, 5).sort((a, b) => a - b);
}

export function nextRate(rates, rate, direction) {
  return direction > 0 ? rates.find(value => value > rate) : rates.findLast(value => value < rate);
}
