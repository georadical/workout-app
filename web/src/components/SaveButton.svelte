<script lang="ts">
  // Big full-width save button with the classic feedback ("Saved ✓" / "Nothing to save").
  import { Button } from '$lib/components/ui/button';
  import { cn } from '$lib/utils';
  let { label, onsave, id, class: className = '' }: { label: string; onsave: () => Promise<boolean>; id?: string; class?: string } = $props();
  let text = $state<string | null>(null);
  let saved = $state(false);
  let t: ReturnType<typeof setTimeout>;
  async function click() {
    const ok = await onsave();
    clearTimeout(t);
    text = ok ? 'Saved ✓' : 'Nothing to save';
    saved = ok;
    t = setTimeout(() => { text = null; saved = false; }, ok ? 1500 : 1300);
  }
</script>
<Button {id} variant={saved ? 'success' : 'default'} class={cn('save mt-1 h-12 w-full text-sm font-extrabold uppercase tracking-[.06em]', saved && 'saved', className)} onclick={click}>
  {text ?? label}
</Button>
