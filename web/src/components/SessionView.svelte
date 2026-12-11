<script lang="ts">
  import { P } from '$lib/catalog';
  import { app } from '$lib/state.svelte';
  import CardioCard from './CardioCard.svelte';
  import ExerciseCard from './ExerciseCard.svelte';
  import AddExercisePanel from './AddExercisePanel.svelte';
  const s = $derived(P.sessions[app.sessionId]);
</script>

<div id="content" class="flex-1 px-[18px] pt-0.5 pb-[calc(90px+env(safe-area-inset-bottom,0px))]">
  {#key `${app.phaseId}:${app.sessionId}:${app.cycle}`}
    <div class="px-0.5 pt-1.5 pb-3">
      <h1 class="text-[22px] font-extrabold tracking-tight">{s.title}</h1>
      <p class="mt-0.5 text-[13px] text-muted-foreground">{s.focus}</p>
    </div>
    {#if s.cardio}<CardioCard cardio={s.cardio} />{/if}
    {#each app.baseWork as it, i (i)}
      {@const effId = app.effEx(i, it)}
      <ExerciseCard it={{ ...it, exerciseId: effId }} num={i + 1} index={i} swapped={effId !== it.exerciseId} />
    {/each}
    {#each app.todayAdds as a, ai (ai + a.exerciseId)}
      <ExerciseCard it={a} num="＋" index={-1} addIdx={ai} />
    {/each}
    <AddExercisePanel />
  {/key}
</div>
