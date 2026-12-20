/** Neutral chrome up to 60 % of a goal, then fading into mint until it is reached. */
const mix = (a: string, b: string, t: number) => {
  const pa = a.match(/\w\w/g)!.map((x) => parseInt(x, 16))
  const pb = b.match(/\w\w/g)!.map((x) => parseInt(x, 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const greenness = (frac: number) => Math.max(0, Math.min(1, (frac - 0.6) / 0.4))
export const progressColors = (frac: number) => {
  const t = greenness(frac)
  // light mode: the bright end would vanish on white, so it runs from grey to graphite there
  const light = document.documentElement.dataset.theme === 'light'
  return { from: mix('#8e8e93', '#5fae73', t), to: mix(light ? '#2c2c2e' : '#f2f2f7', light ? '#2f9e57' : '#a6e0b2', t) }
}
