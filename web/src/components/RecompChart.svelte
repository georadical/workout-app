<script lang="ts">
  // Weekly average bodyweight (cyan) and waist (amber), each on its own scale.
  import { round1 } from '$lib/logic';
  import type { WeekPoint } from '$lib/recomp';
  import * as Card from '$lib/components/ui/card';
  let { weeks, unit }: { weeks: WeekPoint[]; unit: string } = $props();
  const W = 320, H = 140, pad = 26;
  const geo = $derived.by(() => {
    if (weeks.length < 2) return null;
    const xs = weeks.map((w) => +new Date(w.week)); const x0 = xs[0], x1 = xs[xs.length - 1];
    const X = (t: number) => pad + (W - 2 * pad) * ((t - x0) / (x1 - x0));
    const line = (k: 'bw' | 'waist') => {
      const p = weeks.map((w, i) => ({ t: xs[i], v: w[k] })).filter((p) => p.v != null) as { t: number; v: number }[];
      if (!p.length) return null;
      let mn = Math.min(...p.map((q) => q.v)), mx = Math.max(...p.map((q) => q.v)); if (mn === mx) { mn -= 1; mx += 1; }
      const Y = (v: number) => H - pad - (H - 2 * pad) * ((v - mn) / (mx - mn));
      return { pts: p.map((q) => ({ x: X(q.t), y: Y(q.v) })), mn, mx };
    };
    return { bw: line('bw'), waist: line('waist') };
  });
  const poly = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
</script>
<Card.Root id="recompChart" class="mb-4 p-3">
  {#if !geo}
    <div class="px-0.5 py-2 text-[13px] text-dim">Log weight and waist for 2 weeks to see the trend.</div>
  {:else}
    <svg viewBox="0 0 {W} {H}" class="block h-auto w-full" preserveAspectRatio="none">
      {#if geo.bw}
        <polyline points={poly(geo.bw.pts)} fill="none" stroke="var(--primary)" stroke-width="2" />
        {#each geo.bw.pts as p}<circle cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="2.6" fill="var(--primary)" />{/each}
        <text x="2" y="12" class="text-[9px] font-semibold" fill="var(--primary)">{round1(geo.bw.mx)}{unit}</text>
        <text x="2" y={H - 6} class="text-[9px] font-semibold" fill="var(--primary)">{round1(geo.bw.mn)}{unit}</text>
      {/if}
      {#if geo.waist}
        <polyline points={poly(geo.waist.pts)} fill="none" stroke="var(--warning)" stroke-width="2" stroke-dasharray="5 3" />
        {#each geo.waist.pts as p}<circle cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="2.6" fill="var(--warning)" />{/each}
        <text x={W - 2} y="12" text-anchor="end" class="text-[9px] font-semibold" fill="var(--warning)">{round1(geo.waist.mx)}cm</text>
        <text x={W - 2} y={H - 6} text-anchor="end" class="text-[9px] font-semibold" fill="var(--warning)">{round1(geo.waist.mn)}cm</text>
      {/if}
    </svg>
  {/if}
  <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
    <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 bg-primary"></span>Weight · weekly avg</span>
    <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 bg-warning"></span>Waist · weekly</span>
  </div>
</Card.Root>
