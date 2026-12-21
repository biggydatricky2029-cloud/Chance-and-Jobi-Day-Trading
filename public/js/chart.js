import { createChart, CandlestickSeries, HistogramSeries, LineSeries, LineStyle, CrosshairMode } from '/vendor/charts.js';
import { price, big, clock, signedR } from './format.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const dark = matchMedia('(prefers-color-scheme: dark)');

// The chart library draws times as UTC, so shift each one to the reader's clock.
const toLocal = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 60_000) / 1000);
const toReal = (s) => s * 1000 + new Date(s * 1000).getTimezoneOffset() * 60_000;

const look = () => ({
  layout: { background: { color: css('--paper') }, textColor: css('--ink-2'), fontFamily: "'IBM Plex Sans Condensed', sans-serif", fontSize: 12 },
  grid: { vertLines: { visible: false }, horzLines: { color: css('--hair') } },
  rightPriceScale: { borderVisible: false },
  timeScale: { borderColor: css('--line'), timeVisible: true, secondsVisible: false },
  crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: css('--ink-2'), labelBackgroundColor: css('--ink') }, horzLine: { color: css('--ink-2'), labelBackgroundColor: css('--ink') } },
});
const decimals = (p) => (p >= 1 ? 2 : Math.min(12, 3 - Math.floor(Math.log10(p))));

function base(el, signal, restyle) {
  const chart = createChart(el, { autoSize: true, handleScale: { mouseWheel: false }, handleScroll: { mouseWheel: false, vertTouchDrag: false }, ...look() });
  dark.addEventListener('change', () => { chart.applyOptions(look()); restyle(); }, { signal });
  signal.addEventListener('abort', () => chart.remove());
  return chart;
}

/** Candles with volume. Up bars are hollow and down bars solid, so colour isn't the only cue. */
export function candles(el, readout, signal) {
  let lines = [];
  let wanted = [];
  let bars = [];
  const candleLook = () => ({ upColor: css('--paper'), borderUpColor: css('--up'), wickUpColor: css('--up'), downColor: css('--down'), borderDownColor: css('--down'), wickDownColor: css('--down') });
  const chart = base(el, signal, () => { series.applyOptions(candleLook()); volume.applyOptions({ color: css('--line') }); drawLines(); });
  const series = chart.addSeries(CandlestickSeries, { ...candleLook(), priceLineVisible: false });
  const volume = chart.addSeries(HistogramSeries, { color: css('--line'), priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
  series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });

  const drawLines = () => {
    lines.forEach((l) => series.removePriceLine(l));
    lines = wanted.map((w) => series.createPriceLine({ price: w.price, color: css(w.color), title: w.title, lineWidth: w.strong ? 2 : 1, lineStyle: w.strong ? LineStyle.Solid : LineStyle.Dashed, axisLabelVisible: true }));
  };
  const say = (b) => { readout.textContent = b ? `${clock(b[0])}  open ${price(b[1])}  high ${price(b[2])}  low ${price(b[3])}  close ${price(b[4])}  volume ${big(b[5] * b[4])}` : ''; };
  chart.subscribeCrosshairMove((p) => say(p.time ? bars.find((b) => toLocal(b[0]) === p.time) : bars.at(-1)));

  return {
    update(next, levels) {
      const first = !bars.length;
      bars = next;
      if (!bars.length) return;
      const d = decimals(bars.at(-1)[4]);
      series.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: 10 ** -d } });
      series.setData(bars.map(([t, open, high, low, close]) => ({ time: toLocal(t), open, high, low, close })));
      volume.setData(bars.map(([t, , , , , v]) => ({ time: toLocal(t), value: v })));
      wanted = levels;
      drawLines();
      say(bars.at(-1));
      if (first) chart.timeScale().setVisibleLogicalRange({ from: bars.length - Math.min(120, Math.floor(el.clientWidth / 7)), to: bars.length + 4 });
    },
  };
}

/** Running total of results, in R. */
export function runningTotal(el, readout, points, signal) {
  const chart = base(el, signal, () => line.applyOptions({ color: css('--accent') }));
  const line = chart.addSeries(LineSeries, { color: css('--accent'), lineWidth: 2, priceLineVisible: false, priceFormat: { type: 'custom', formatter: signedR, minMove: 0.01 } });
  line.createPriceLine({ price: 0, color: css('--ink-2'), lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'break even', axisLabelVisible: false });
  // Several ideas can finish in the same hour; keep the last total for each moment.
  const byTime = new Map(points.map((p) => [toLocal(p.t), p.total]));
  line.setData([...byTime].map(([time, value]) => ({ time, value })));
  const last = points.at(-1);
  const say = (t, v) => { readout.textContent = `${clock(t)}: running total ${signedR(v)}`; };
  say(last.t, last.total);
  chart.subscribeCrosshairMove((p) => { const v = p.time && p.seriesData.get(line)?.value; v === undefined || !p.time ? say(last.t, last.total) : say(toReal(p.time), v); });
  chart.timeScale().fitContent();
}
