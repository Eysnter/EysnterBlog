// Narrow local declaration for the unchanged official standard dist module.
export type Metric = { name: "CLS" | "INP" | "LCP" | "FCP" | "TTFB"; value: number };
type Reporter = (metric: Metric) => void;
type Options = { reportAllChanges?: boolean };
export function onCLS(callback: Reporter, options?: Options): void;
export function onINP(callback: Reporter, options?: Options): void;
export function onLCP(callback: Reporter, options?: Options): void;
export function onFCP(callback: Reporter, options?: Options): void;
export function onTTFB(callback: Reporter, options?: Options): void;
