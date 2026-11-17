<script setup lang="ts">
defineProps<{ name: string; size?: number }>();
const paths: Record<string, string> = {
  leaf: "M5 17C0 6 10 1 21 3c0 12-4 19-12 16M4 22 16 8",
  home: "m3 11 9-8 9 8M5 10v11h5v-7h4v7h5V10",
  send: "m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13",
  inbox: "M4 4h16l2 12v4H2v-4L4 4Zm-2 12h6l2 3h4l2-3h6",
  chat: "M21 11a9 9 0 0 1-9 9H5l-4 2 2-7a9 9 0 1 1 18-4ZM7 10h10M7 14h6",
  board: "M4 3h16v18H4V3Zm4 5h8M8 12h8M8 16h5",
  user: "M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-9 4h2m14 0h2M12 3v2m0 14v2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  chevron: "m9 5 7 7-7 7",
  close: "m6 6 12 12M6 18 18 6",
  check: "m5 12 4 4L20 5",
  heart:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
  sun: "M12 3V1m0 22v-2M3 12H1m22 0h-2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
  cloud: "M6 19h12a5 5 0 0 0 0-10 7 7 0 0 0-13-1 5.5 5.5 0 0 0 1 11Z",
  rain: "M7 16H5a4 4 0 0 1-1-8 6 6 0 0 1 12-1 4.5 4.5 0 1 1 2 9M8 19l-1 3m6-3-1 3m6-3-1 3",
  smile:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 9h.01M16 9h.01M8 14c2 3 6 3 8 0",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 12h4",
  search: "M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  plus: "M12 4v16M4 12h16",
  edit: "m16 3 5 5-12 12-6 1 1-6L16 3ZM13 6l5 5",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  shield: "M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6l-9-4Zm-4 10 3 3 5-6",
  flag: "M5 22V3c6-4 9 4 15 0v11c-6 4-9-4-15 0",
  logout: "M9 3H3v18h6m6-14 5 5-5 5m-7-5h12",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  archive: "M3 3h18v4H3V3Zm2 4v14h14V7M10 12h4",
  refresh: "M21 9A9 9 0 0 0 5 5L2 8m0-6v6h6M3 15a9 9 0 0 0 16 4l3-3m0 6v-6h-6",
  crown: "m2 6 5 5 5-7 5 7 5-5-3 13H5L2 6ZM6 22h12",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  lock: "M5 10h14v11H5V10Zm3 0V6a4 4 0 0 1 8 0v4m-4 5v2",
};
</script>
<template>
  <svg
    :width="size || 20"
    :height="size || 20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
  >
    <path :d="paths[name] || paths.heart" />
  </svg>
</template>
