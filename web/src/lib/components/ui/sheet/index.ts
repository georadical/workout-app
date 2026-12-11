import { Dialog as SheetPrimitive } from 'bits-ui';
import Content from './sheet-content.svelte';
import Title from './sheet-title.svelte';
import Description from './sheet-description.svelte';
const Root = SheetPrimitive.Root;
const Close = SheetPrimitive.Close;
export { Root, Content, Title, Description, Close, Root as Sheet, Content as SheetContent, Title as SheetTitle, Description as SheetDescription, Close as SheetClose };
