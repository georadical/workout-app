<script lang="ts">
  import { P } from '$lib/catalog';
  import { app } from '$lib/state.svelte';
  import { todayStr } from '$lib/logic';
  import ExerciseCard from './ExerciseCard.svelte';
  import AddExercisePanel from './AddExercisePanel.svelte';
  const s = $derived(app.sessionId ? P.sessions[app.sessionId] : undefined);
</script>

<div id="content" class="flex-1 px-[18px] pt-0.5 pb-6">
  {#if !s}
    <div id="pickSession" class="mt-6 rounded-xl border border-dashed px-5 py-8 text-center">
      <p class="text-base font-bold">Pick a session</p>
      <p class="mt-1 text-[13px] text-muted-foreground">Choose A, B, C or D above to log {app.date === todayStr() ? 'today’s' : 'this day’s'} work.</p>
    </div>
  {:else}
  {#key `${app.date}:${app.phaseId}:${app.sessionId}:${app.cycle}`}
    <div class="px-0.5 pt-1.5 pb-3">
      <h1 class="text-[22px] font-extrabold tracking-tight">{s.title}</h1>
      <p class="mt-0.5 text-[13px] text-muted-foreground">{s.focus}</p>
    </div>
    {#each app.baseWork as it, i (i)}
      {@const effId = app.effEx(i, it)}
      <ExerciseCard it={{ ...it, exerciseId: effId }} num={i + 1} index={i} swapped={effId !== it.exerciseId} />
    {/each}
    {#each app.todayAdds as a, ai (ai + a.exerciseId)}
      <ExerciseCard it={a} num="＋" index={-1} addIdx={ai} />
    {/each}
    <AddExercisePanel />
  {/key}
  {/if}
</div>
