<script lang="ts">
  // Minimal SVG line chart (same rendering as the classic app's svgLine).
  import { round1 } from '$lib/logic';
  import * as Card from '$lib/components/ui/card';
  let { series, unit = '' }: { series: { date: string; y: number }[]; unit?: string } = $props();
  const W = 320, H = 140, pad = 26;
  const geo = $derived.by(() => {
    if (series.length < 2) return null;
    const ys = series.map((s) => s.y); let mn = Math.min(...ys), mx = Math.max(...ys); if (mn === mx) { mn -= 1; mx += 1; }
    const xs = series.map((s) => +new Date(s.date)); const x0 = Math.min(...xs); let x1 = Math.max(...xs); if (x0 === x1) x1 = x0 + 1;
    const X = (t: number) => pad + (W - 2 * pad) * ((t - x0) / (x1 - x0));
    const Y = (v: number) => H - pad - (H - 2 * pad) * ((v - mn) / (mx - mn));
    const pts = series.map((s) => ({ x: X(+new Date(s.date)), y: Y(s.y) }));
    const first = series[0], last = series[series.length - 1];
    return { pts, mn, mx, first, last, delta: last.y - first.y };
  });
</script>
<Card.Root class="mb-4 p-3">
  {#if !series.length}
    <div class="px-0.5 py-2 text-[13px] text-dim">No data yet — log a few sessions.</div>
  {:else if !geo}
    <div class="px-0.5 py-2 text-[13px] text-dim">One point so far: {round1(series[0].y)}{unit} on {series[0].date}. Log again to see a trend.</div>
  {:else}
    <svg viewBox="0 0 {W} {H}" class="block h-auto w-full" preserveAspectRatio="none">
      <polyline points={geo.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none" stroke="var(--primary)" stroke-width="2" />
      {#each geo.pts as p}<circle cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="2.6" fill="var(--primary)" />{/each}
      <text x="2" y="12" class="fill-dim text-[9px] font-semibold">{round1(geo.mx)}{unit}</text>
      <text x="2" y={H - 6} class="fill-dim text-[9px] font-semibold">{round1(geo.mn)}{unit}</text>
    </svg>
    <div class="tabular mt-2 text-[11px] text-muted-foreground">{series.length} points · {geo.first.date} → {geo.last.date} · Δ {geo.delta >= 0 ? '+' : ''}{round1(geo.delta)}{unit}</div>
  {/if}
</Card.Root>
