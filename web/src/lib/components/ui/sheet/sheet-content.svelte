<script lang="ts" module>
  import { tv, type VariantProps } from 'tailwind-variants';
  export const sheetVariants = tv({
    base: 'bg-background fixed z-50 flex flex-col gap-3 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:duration-300 outline-none',
    variants: {
      side: {
        bottom: 'bg-card inset-x-0 bottom-0 mx-auto max-w-[560px] rounded-t-2xl border-t p-[18px] pb-[calc(18px+env(safe-area-inset-bottom,0px))] data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
        full: 'inset-0 safe-t data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      },
    },
    defaultVariants: { side: 'bottom' },
  });
  export type Side = VariantProps<typeof sheetVariants>['side'];
</script>
<script lang="ts">
  import { Dialog as SheetPrimitive } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import { cn, type WithoutChildrenOrChild } from '$lib/utils';
  let {
    ref = $bindable(null),
    class: className,
    side = 'bottom',
    children,
    ...restProps
  }: WithoutChildrenOrChild<SheetPrimitive.ContentProps> & { side?: Side; children: Snippet } = $props();
</script>
<SheetPrimitive.Portal>
  <SheetPrimitive.Overlay class="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50" />
  <SheetPrimitive.Content bind:ref data-slot="sheet-content" class={cn(sheetVariants({ side }), className)} {...restProps}>
    {@render children?.()}
  </SheetPrimitive.Content>
</SheetPrimitive.Portal>
