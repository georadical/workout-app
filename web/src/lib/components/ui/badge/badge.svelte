<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';
  export const badgeVariants = tv({
    base: 'inline-flex w-fit shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.08em]',
    variants: {
      variant: {
        default: 'bg-primary/15 text-primary',
        warning: 'bg-warning/15 text-warning',
        success: 'bg-success/15 text-success',
        destructive: 'bg-destructive/15 text-destructive',
        outline: 'border text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  });
  export type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
</script>
<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn, type WithElementRef } from '$lib/utils';
  let { ref = $bindable(null), class: className, variant = 'default', children, ...restProps }: WithElementRef<HTMLAttributes<HTMLSpanElement>> & { variant?: BadgeVariant } = $props();
</script>
<span bind:this={ref} data-slot="badge" class={cn(badgeVariants({ variant }), className)} {...restProps}>
  {@render children?.()}
</span>
