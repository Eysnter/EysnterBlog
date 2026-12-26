<script lang="ts">
import Icon from "@iconify/svelte";
import { onMount } from "svelte";

let {
 value = $bindable(""), expanded = $bindable(false), id = "search-input", name = "search",
 placeholder = "", panelId = "", onfocus = () => {}, oncollapse = () => {},
}: {
 value?: string; expanded?: boolean; id?: string; name?: string; placeholder?: string;
 panelId?: string; onfocus?: () => void; oncollapse?: () => void;
} = $props();
let shell: HTMLElement;
let trigger: HTMLButtonElement;
let input: HTMLInputElement;
let blurTimer: ReturnType<typeof setTimeout>;
const panel = () => panelId ? document.getElementById(panelId) : null;
const inside = (target: EventTarget | null) => target instanceof Node && Boolean(shell?.contains(target) || panel()?.contains(target));
const expand = () => { clearTimeout(blurTimer); expanded = true; setTimeout(() => input?.focus(), 0); };
const collapse = (restoreFocus = false) => { clearTimeout(blurTimer); if (!expanded) return; expanded = false; oncollapse(); if (restoreFocus) trigger?.focus(); };
// React to focus leaving either the capsule or its results, not just the input.
const handleBlur = () => { blurTimer = setTimeout(() => { if (!inside(document.activeElement)) collapse(); }, 200); };
const handleFocus = () => { clearTimeout(blurTimer); onfocus(); };
const inputKey = (event: KeyboardEvent) => {
 if (event.key !== "ArrowDown") return;
 const result = panel();
 if (!result || result.classList.contains("float-panel-closed")) return;
 const first = result.querySelector<HTMLElement>("a[href]");
 if (first) { event.preventDefault(); first.focus(); }
};
onMount(() => {
 const leaving = (event: FocusEvent) => { if (expanded && !inside(event.target)) collapse(); };
 const escape = (event: KeyboardEvent) => { if (expanded && event.key === "Escape" && inside(event.target)) { event.preventDefault(); collapse(true); } };
 document.addEventListener("focusin", leaving);
 document.addEventListener("keydown", escape);
 return () => { clearTimeout(blurTimer); document.removeEventListener("focusin", leaving); document.removeEventListener("keydown", escape); };
});
</script>

<div class="hidden lg:block relative w-10 h-10 shrink-0">
 <div bind:this={shell}
  class="m3-state-layer absolute right-0 top-0 flex items-center overflow-hidden rounded-full h-10 top-app-bar__search-shell
         {expanded ? 'top-app-bar__search-shell--expanded w-48 bg-(--surface-container-high)' : 'w-10 bg-transparent'}"
  style="transition: width var(--m3e-duration-medium) var(--m3e-easing-emphasized-decelerate), background-color var(--m3e-duration-short) var(--m3e-easing-standard);">
  <button type="button" bind:this={trigger} class="search-trigger" class:expanded aria-label={placeholder || "Search"} aria-expanded={expanded} aria-controls={panelId ? `${id} ${panelId}` : id} onclick={expand}>
   <Icon icon="material-symbols:search" class="pointer-events-none shrink-0 text-[1.25rem] transition-colors duration-[var(--m3e-duration-short)] {expanded ? 'text-[var(--on-surface-variant)]' : 'text-[var(--on-surface)]'}" />
  </button>
  <input bind:this={input} {id} {name} {placeholder} aria-label={placeholder || "Search"} bind:value tabindex={expanded ? 0 : -1} onfocus={handleFocus} onblur={handleBlur} onkeydown={inputKey}
   class="h-full bg-transparent outline-0 text-(--on-surface) caret-(--primary) transition-opacity duration-[var(--m3e-duration-short)] {expanded ? 'w-32 pl-2 opacity-100' : 'w-0 opacity-0'}" />
 </div>
</div>

<style>
.search-trigger{display:grid;place-items:center;flex:0 0 40px;width:40px;height:40px;padding:0;margin:0;border:0;border-radius:50%;background:transparent;color:inherit;cursor:pointer;box-sizing:border-box}
.search-trigger.expanded{flex-basis:32px;width:32px;padding-left:12px;border-radius:0}
.search-trigger:focus-visible{outline:2px solid var(--primary);outline-offset:-3px}
</style>