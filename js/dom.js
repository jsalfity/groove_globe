// Small helpers shared by the other modules.

export const $ = (id) => document.getElementById(id);

export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
