import { AmaniTheme } from "./types";

export const PRESET_THEMES: AmaniTheme[] = [
  {
    id: "midnight",
    name: "Midnight Cobalt",
    displayName: "Mitternachts-Kobalt",
    class: "theme-midnight",
    bgClass: "bg-slate-900 text-slate-100",
    sidebarClass: "bg-slate-950 border-slate-800 text-slate-300",
    cardClass: "bg-slate-800/50 border-slate-700/50 hover:border-slate-600/50 text-slate-100",
    inputClass: "bg-slate-950/80 border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500",
    accentColor: "bg-indigo-600 hover:bg-indigo-500 focus:ring-indigo-500",
    accentText: "text-indigo-400",
    glowClass: "from-indigo-500/10 to-purple-500/10"
  },
  {
    id: "forest",
    name: "Emerald Aurora",
    displayName: "Smaragd-Aurora",
    class: "theme-forest",
    bgClass: "bg-zinc-900 text-zinc-100",
    sidebarClass: "bg-black/90 border-zinc-800 text-zinc-300",
    cardClass: "bg-zinc-800/40 border-zinc-700/40 hover:border-emerald-700/50 text-zinc-100",
    inputClass: "bg-zinc-950/80 border-zinc-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500",
    accentColor: "bg-emerald-600 hover:bg-emerald-500 focus:ring-emerald-500",
    accentText: "text-emerald-400",
    glowClass: "from-emerald-500/10 to-teal-500/10"
  },
  {
    id: "cyber",
    name: "Obsidian Cyberpunk",
    displayName: "Neon Obsidian",
    class: "theme-cyber",
    bgClass: "bg-neutral-950 text-stone-200",
    sidebarClass: "bg-black border-neutral-900 text-stone-400",
    cardClass: "bg-neutral-900/60 border-neutral-800 hover:border-rose-500/30 text-stone-200",
    inputClass: "bg-black border-neutral-800 focus:border-rose-500 focus:ring-1 focus:ring-rose-500",
    accentColor: "bg-rose-600 hover:bg-rose-500 focus:ring-rose-500",
    accentText: "text-rose-400",
    glowClass: "from-rose-500/10 to-amber-500/10"
  },
  {
    id: "editorial",
    name: "Amber Editorial",
    displayName: "Warmes Elfenbein",
    class: "theme-editorial",
    bgClass: "bg-stone-50 text-stone-900",
    sidebarClass: "bg-stone-100 border-stone-200 text-stone-700",
    cardClass: "bg-white border-stone-200 hover:border-stone-300 text-stone-900 shadow-xs",
    inputClass: "bg-stone-100 border-stone-200 focus:border-amber-600 focus:ring-1 focus:ring-amber-600 text-stone-900",
    accentColor: "bg-stone-900 hover:bg-stone-800 focus:ring-stone-950",
    accentText: "text-stone-900 font-medium",
    glowClass: "from-amber-100/30 to-orange-100/20"
  }
];
