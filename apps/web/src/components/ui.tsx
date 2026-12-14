import {
  type ReactNode,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type ButtonHTMLAttributes,
  forwardRef,
  useEffect,
} from "react";
import { cn } from "../lib/cn.ts";

// ---- Icon (single consistent outline family) ----
const ICONS: Record<string, string> = {
  mail: "M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z M22 6l-10 7L2 6",
  graduationCap: "M22 10v6M2 10l10-5 10 5-10 5z M6 12v5c3 3 9 3 12 0v-5",
  layout: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
  grid: "M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z",
  users: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2",
  user: "M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2",
  school: "M3 10v18a2 2 0 002 2h14a2 2 0 002-2V10M7 20h4v-2H7zM13 20h4v-2h-4z",
  briefcase: "M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v2M12 18h.01M12 18h.01M16 16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6M16 16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6",
  calendar: "M8 7V3m4 17V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  check: "M5 13l4 4L19 7",
  clock: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
  trending: "M13 10V3L4 14h7v7l9-11h-7z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  lock: "M5 12H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M5 12V7a2 2 0 012-2h10a2 2 0 012 2v5",
  key: "M21 2l-2 2m-7.61 7.61a5 5 0 11-7.071-7.071m9.9 9.9 2 2m-7.586-7.586L21 21",
  target: "M20 21V19c0-2.76-2.242-5-5-5H9c-2.76 0-5 2.24-5 5v2a2 2 0 01-2 2H3a2 2 0 012-2v-2c0-5 5-5 5 5h5c2.76 0 5-2.24 5-5v-2a2 2 0 012-2h2a2 2 0 012 2v2c0 2.76-2.24 5-5 5z",
  pie: "M4 12a8 8 0 018-8V4a8 8 0 018 8h4a8 8 0 01-8 8h-4a8 8 0 01-8-8z",
  droplets: "M19 14l-7 4-7-4M5 18l2-6 2 6M12 18l2-6 2 6",
  send: "M21 15l-4 4m0 0l-4-4m4 4V4",
  more: "M12 5v.01M12 12v.01M12 19v.01",
  arrowRight: "M14 5l4 4-4 4",
  arrowLeft: "M10 19l-6-6 6-6",
  arrowUpRight: "M21 12.79A9 9 0 0111.21 3 7 7 0 005 3v11c0 4.71 3.84 8.54 7.79 8.31M21 3l-7 7",
  copy: "M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2h-2m0 0H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2h-2",
  download: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3",
  upload: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-10 0V3",
  external: "M13 2H6a2 2 0 00-2 2v11m0 0l5 5m5-5H9m5 0V9",
  print: "M17 17h2a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2h2m3 4H7a2 2 0 01-2-2V5a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2z",
  save: "M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  x: "M18 6L6 18M6 6l12 12",
  refresh: "M4 4v5h5M4 4c0 3.308 2.49 6 6 6M12 12v5h5M12 12c0-3.308-2.49-6-6-6",
  logOut: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5m0 0l-5-5m5 5H9",
  logIn: "M15 3h6v6M10 14l5-5m0 5l-5-5m3 12H6a2 2 0 01-2-2V6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2z",
  menu: "M4 6h16M4 12h16M4 18h16",
  moon: "M21 12.79A9 9 0 0111.21 3 7 7 0 005 3v11c0 4.71 3.84 8.54 7.79 8.31M21 3l-7 7",
  sun: "M12 3v1m0 16v-1m9-9h-1M4 19H3m15.364 1.736l-.707-.707m6.586-6.586l-.707-.707m0 0L19.5 9.5m-7 7L9.5 9.5m0 0l.707.707M12 21a9 9 0 100-18 9 9 0 000 18z",
  star: "M11.048 2.497l-1.521 4.682a1 1 0 001.446 0l1.521-4.682a1 1 0 011.446 0l1.521 4.682a1 1 0 001.446 0L21 7.235a1 1 0 01-.416 1.923l-3.662 2.674a1 1 0 00-.416 1.923L14.497 17l-.707 2.172a1 1 0 01-.446 1.447l-2.027-.713a1 1 0 00-1.073 0l-2.027.713a1 1 0 01-.446-1.447L9.503 17l-3.662-2.674a1 1 0 00-.416-1.923L3 7.235a1 1 0 011.446-1.947L5.546 5.18a1 1 0 011.446 0l1.521 4.682a1 1 0 001.446 0z",
  heart: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z",
  tag: "M13.483 2.483a2 2 0 012.828 0L20 8.306a2 2 0 010 2.828l-4.687 4.687a2 2 0 01-2.828 0L13.483 5.31a2 2 0 010-2.828zM5 3a2 2 0 114 0v2.586A2 2 0 016.586 8.5H5a2 2 0 010-4V3z",
  link: "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.73",
  warning: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
  alertCircle: "M13 16h-1v-4h-1v1a2 2 0 00-2 2H7a2 2 0 00-2-2V5a2 2 0 012-2h6a2 2 0 012 2v1a2 2 0 00-2 2h-1v4z",
  alertTriangle: "M7.05 4.05l7.43 12.86a1 1 0 001.52 0l7.43-12.86A1 1 0 0018.32 4H7.05z",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z",
  eyeOff: "M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.87m-6.72-1.07a3 3 0 11-4.24-4.24",
  pencil: "M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7",
  edit: "M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7",
  trash: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862A2 2 0 017 19.142L5 7M7 7h10l2-2H5z",
  banknote: "M13 9V3m6 6V3m-6 6V3m6 6V3m0 6V3m-6 6V3M3 12h18M3 12h18m-18 0v6m18 0v6",
  receipt: "M9 2H4a2 2 0 00-2 2v12a2 2 0 002 2h5M9 2H15a2 2 0 012 2v12a2 2 0 01-2 2h-5",
  chartLine: "M13 10V3L4 14h7v7l9-11",
  chartBar: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  chartPie: "M4 12a8 8 0 018-8V4a8 8 0 018 8h4a8 8 0 01-8 8h-4a8 8 0 01-8-8z",
  home: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3",
  mobile: "M4 7v10a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2z",
  tablet: "M4 7v10a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2z",
  monitor: "M13 10V3L4 14h7v7l9-11",
  network: "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h12a2 2 0 012 2z",
  battery: "M13 13H7V7h6z",
  plug: "M14.297 12.725C15.19 13.62 16 14.982 16 16.5A4.5 4.5 0 0111.5 21H3a4.5 4.5 0 01-4.5-4.5c0-1.518.81-2.88 1.703-3.776m5.894.274c.396-.605.595-1.332.595-2.102a4.5 4.5 0 00-4.5-4.5V3a.5.5 0 01.5-.5h7a.5.5 0 01.5.5v1.726c0 .77.199 1.497.595 2.102M19 20.5c0 .81-.649 1.5-1.453 1.499L16.5 21H7.5c-2.602 0-4.725-2.128-4.725-4.725S4.898 11.55 7.5 11.55H16.5c.787 0 1.453.69 1.453 1.499v6.951z",
  printer: "M17 17h2a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2h2m3 4H7a2 2 0 01-2-2V5a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2z",
  creditCard: "M12 10H7a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V12a2 2 0 00-2-2z",
  piggyBank: "M3 12v2m0 2v2m0 2a2 2 0 002 2h12a2 2 0 002-2v-2m0-2v-2m0-2a2 2 0 002-2H9a2 2 0 00-2-2v-2m0-2a2 2 0 012-2h4a2 2 0 012 2v2m0 0a2 2 0 012 2h2a2 2 0 012-2v-2m0-2a2 2 0 00-2-2H5a2 2 0 00-2 2z",
  percent: "M20 12a8 8 0 01-8 8H4a8 8 0 018-8h8a8 8 0 018 8zM20 4H4a4 4 0 00-4 4v8a4 4 0 004 4h8a4 4 0 004-4V8a4 4 0 00-4-4z",
  arrowRightCircle: "M13 7l4 4m0 0l-4 4m4-4H3",
  arrowLeftCircle: "M11 17l-4-4m0 0l4-4m-4 4h16",
  arrowDown: "M5 15l7 7 7-7",
  arrowUp: "M19 9l-7-7-7 7",
  arrowsHorizontal: "M13 19l7-7-7-7M7 5l7 7-7 7",
  arrowsVertical: "M19 19l-7-7 7-7M19 5l-7 7 7 7",
  maximize: "M8 3H5a2 2 0 00-2 2v3M21 3h-3a2 2 0 00-2 2v3M3 21h3a2 2 0 002-2v-3M17 21v-3a2 2 0 012-2h3",
  minimize: "M8 3H5a2 2 0 00-2 2v3M21 3h-3a2 2 0 00-2 2v3M3 21h3a2 2 0 002-2v-3M17 21v-3a2 2 0 012-2h3",
  layoutList: "M3 5H3a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V5z",
  layoutGrid: "M3 5H3a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V5zM3 15H3a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2v-10z",
  square: "M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  circle: "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12 4.477 22 12 22",
  triangle: "M9.748 16.664a0.6 0.6 0 00-0.596 0.836l1.44 3.84a0.6 0.6 0 000.794 0.545l3.5-.786a0.6 0.6 0 000.485-0.922l-1.2-2.684a0.6 0.6 0 010.302-0.62l2.322-1.858a0.6 0.6 0 000.082-0.776l-2.322-1.858a0.6 0.6 0 01-0.787-0.302l-1.2 2.684a0.6 0.6 0 00-0.794 0.545l3.5 0.786a0.6 0.6 0 010.794 0.545l1.44 3.84a0.6 0.6 0 000 0.836l-1.44-3.84a0.6 0.6 0 01-0.204-0.572l-3.5-0.786a0.6 0.6 0 00-0.794 0.545l-1.44 3.84a0.6 0.6 0 00-0.596 0.836z",
  diamond: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z",
  hexagon: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4a2 2 0 00-1 1.73V16a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4a2 2 0 001-1.73z",
  octagon: "M15.182 1.641a3 3 0 00-4.364 0L8.691 4.632A3 3 0 004 8.318v3.364a3 3 0 001.691 2.683l3.027 2.992a3 3 0 004.364 0L16.309 14.365A3 3 0 0020 15.318V11.68a3 3 0 00-1.691-2.683l-3.027-2.992a3 3 0 00-4.364 0L13.491 7.632A3 3 0 0015.182 1.641z",
  linkExternal: "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.73",
  externalLink: "M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  linkBreak: "M12 18h.01M8 21h8a4 4 0 004-4v-5",
  unlink: "M12 18h.01M8 21h8a4 4 0 004-4v-5M5 7h10l4 4m0 0-4 4m4-4-4-4",
  clipboard: "M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-2M8 3a2 2 0 00-2 2v2h4V5a2 2 0 00-2-2z",
  clipboardList: "M8 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2H8",
  clipboardText: "M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H8",
  history: "M12 2v3m0 16v-3M4 9h3M17 9h3M5 12H3m14 0h-2M5 16h3M17 16h3",
  undo: "M3 4v16c0 2.8 2.2 5 5 5h11",
  redo: "M21 4v16c0 2.8-2.2 5-5 5H5",
  rotateCcw: "M14.752 11.169l-3.847 2.56a0.5 0.5 0 01-0.707-0.707l3.847-2.56a0.5 0.5 0 010.707 0z",
  rotateCw: "M16.236 11.557c0.493-0.739 0.493-1.794 0-2.534a5.002 5.002 0 00-9.394-2.243l-1.293 1.293a1 1 0 01-1.414-1.414l3.394-3.394a1 1 0 011.414 0l3.394 3.394a1 1 0 01-1.414 1.414l-1.293-1.293a5.002 5.002 0 002.243-9.394c0.74-0.493 1.795-0.493 2.534 0",
  fullscreen: "M8 3H5a2 2 0 00-2 2v3M21 3h-3a2 2 0 00-2 2v3M3 21h3a2 2 0 002-2v-3M17 21v-3a2 2 0 012-2h3",
  screenFull: "M8 3H5a2 2 0 00-2 2v3M21 3h-3a2 2 0 00-2 2v3M3 21h3a2 2 0 002-2v-3M17 21v-3a2 2 0 012-2h3",
  image: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20H12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
  images: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20H12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
  file: "M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9z",
  fileText: "M9 12h6m-6 4h6m-6-4h6m-6-10h6a2 2 0 012 2v12a2 2 0 01-2 2H9a2 2 0 01-2-2V4a2 2 0 012-2z",
  wallet: "M19 4a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
};

interface IconProps {
  name?: keyof typeof ICONS;
  path?: string;
  size?: number;
  className?: string;
  title?: string;
  style?: React.CSSProperties;
}
export function Icon({ name, path, size = 18, className = "", title, style }: IconProps) {
  const d = path ?? (name ? ICONS[name] : undefined);
  if (!d) return null;
  return (
    <svg
      className={cn("shrink-0", className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      style={style}
    >
      {title ? <title>{title}</title> : null}
      <path d={d} />
    </svg>
  );
}

// ---- Button ----
type ButtonVariant = "primary" | "secondary" | "outline" | "danger" | "ghost" | "success";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", className = "", disabled, children, ...props }, ref) => {
    const base = "inline-flex items-center justify-center rounded-lg font-medium transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.97]";
    const variants: Record<string, string> = {
      primary:   "bg-[#165F4A] text-white hover:bg-[#1a7a5e] active:bg-[#0d4535] focus-visible:ring-[#2EC897] shadow-sm",
      secondary: "bg-surface-100 text-text-secondary hover:bg-surface-200 active:bg-surface-300 focus-visible:ring-[#2EC897] border border-border-light",
      outline:   "border border-border-medium text-text-secondary bg-surface hover:bg-surface-50 active:bg-surface-100 focus-visible:ring-[#2EC897]",
      danger:    "bg-danger-600 text-white hover:bg-danger-500 active:bg-danger-700 focus-visible:ring-danger-400 shadow-sm",
      ghost:     "text-text-muted hover:text-text-primary hover:bg-surface-100 active:bg-surface-200 focus-visible:ring-[#2EC897]",
      success:   "bg-success-600 text-white hover:bg-success-500 active:bg-success-700 focus-visible:ring-success-400 shadow-sm",
    };
    const sizes: Record<string, string> = {
      sm: "px-3 py-1.5 text-xs gap-1.5 h-8",
      md: "px-4 py-2 text-sm gap-2 h-10",
      lg: "px-6 py-3 text-base gap-2 h-12",
    };
    return (
      <button ref={ref} disabled={disabled} className={cn(base, variants[variant], sizes[size], className)} {...props}>
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

// ---- Input ----
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export function Input({ label, error, helper, className = "", ...props }: InputProps) {
  return (
    <div className="w-full">
      {label && <label className="block text-[11px] font-medium uppercase tracking-wider text-text-muted mb-1.5">{label}</label>}
      <input
        className={cn(
          "w-full rounded-lg border px-3 text-sm outline-none transition-all duration-150",
          "bg-surface text-text-primary placeholder:text-text-muted h-10",
          error
            ? "border-danger-400 focus-visible:ring-2 focus-visible:ring-danger-200 focus-visible:border-danger-500"
            : "border-border-medium focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:border-brand-500",
          className,
        )}
        {...props}
      />
      {error && <p className="mt-1 text-[11px] text-danger-600">{error}</p>}
      {helper && !error && <p className="mt-1 text-[11px] text-text-muted">{helper}</p>}
    </div>
  );
}

// ---- Textarea ----
interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export function Textarea({ label, error, helper, className = "", ...props }: TextareaProps) {
  return (
    <div className="w-full">
      {label && <label className="block text-[11px] font-medium uppercase tracking-wider text-text-muted mb-1.5">{label}</label>}
      <textarea
        className={cn(
          "w-full rounded-lg border px-3 py-2 text-sm outline-none transition-all duration-150",
          "bg-surface text-text-primary placeholder:text-text-muted resize-y min-h-[80px]",
          error
            ? "border-danger-400 focus-visible:ring-2 focus-visible:ring-danger-200 focus-visible:border-danger-500"
            : "border-border-medium focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:border-brand-500",
          className,
        )}
        {...props}
      />
      {error && <p className="mt-1 text-[11px] text-danger-600">{error}</p>}
      {helper && !error && <p className="mt-1 text-[11px] text-text-muted">{helper}</p>}
    </div>
  );
}

// ---- Select ----
interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export function Select({ label, error, helper, className = "", children, ...props }: SelectProps) {
  return (
    <div className="w-full">
      {label && <label className="block text-[11px] font-medium uppercase tracking-wider text-text-muted mb-1.5">{label}</label>}
      <select
        className={cn(
          "w-full rounded-lg border px-3 text-sm outline-none transition-all duration-150",
          "bg-surface text-text-primary appearance-none h-10",
          error
            ? "border-danger-400 focus-visible:ring-2 focus-visible:ring-danger-200 focus-visible:border-danger-500"
            : "border-border-medium focus-visible:ring-2 focus-visible:ring-brand-200 focus-visible:border-brand-500",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1 text-[11px] text-danger-600">{error}</p>}
      {helper && !error && <p className="mt-1 text-[11px] text-text-muted">{helper}</p>}
    </div>
  );
}

// ---- Checkbox ----
interface CheckboxProps {
  label?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  className?: string;
}

export function Checkbox({ label, checked, onChange, error, className = "" }: CheckboxProps) {
  return (
    <div className={cn("flex items-center gap-2 text-sm", className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-border-medium text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:border-brand-500"
      />
      {label && <span className={cn("text-text-secondary", error && "text-danger-600")}>{label}</span>}
      {error && <p className="ml-20 mt-0.5 text-[11px] text-danger-600">{error}</p>}
    </div>
  );
}

// ---- Card ----
type CardVariant = "default" | "elevated" | "outlined" | "glass";

interface CardProps {
  children: ReactNode;
  className?: string;
  variant?: CardVariant;
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({ children, className = "", variant = "default", padding = "md" }: CardProps) {
  const variants: Record<string, string> = {
    default:  "rounded-xl border border-border-light bg-surface shadow-xs",
    elevated: "rounded-xl border border-border-light bg-surface shadow-sm",
    outlined: "rounded-xl border-2 border-border-medium bg-surface",
    glass:    "rounded-xl border border-border-light bg-surface/80 backdrop-blur-sm shadow-xs",
  };
  const paddings: Record<string, string> = {
    none: "",
    sm: "p-3",
    md: "p-4 md:p-5",
    lg: "p-5 md:p-6",
  };
  return (
    <div className={cn(variants[variant], paddings[padding], className)}>
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className = "" }: CardHeaderProps) {
  return (
    <div className={cn("flex items-start justify-between border-b border-border-light/60 px-4 py-3.5", className)}>
      <div>
        {title && <h3 className="text-card-heading">{title}</h3>}
        {description && <p className="mt-0.5 text-secondary">{description}</p>}
      </div>
      {action}
    </div>
  );
}

// ---- Badge ----
type BadgeColor = "slate" | "green" | "red" | "yellow" | "brand" | "accent" | "sky" | "success" | "danger" | "warning" | "blue";
type BadgeVariant = "default" | "outline" | "dot";

interface BadgeProps {
  children: ReactNode;
  color?: BadgeColor;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, color = "slate", variant = "default", className = "" }: BadgeProps) {
  const colors: Record<string, { default: string; outline: string; dot: string }> = {
    slate: { default: "bg-surface-100 text-surface-700", outline: "border-surface-300 text-surface-700 bg-transparent", dot: "bg-surface-400" },
    green: { default: "bg-success-50 text-success-700", outline: "border-success-200 text-success-700 bg-transparent", dot: "bg-success-600" },
    red: { default: "bg-danger-50 text-danger-700", outline: "border-danger-200 text-danger-700 bg-transparent", dot: "bg-danger-600" },
    yellow: { default: "bg-warning-50 text-warning-700", outline: "border-warning-200 text-warning-700 bg-transparent", dot: "bg-warning-600" },
    brand: { default: "bg-brand-50 text-brand-700", outline: "border-brand-200 text-brand-700 bg-transparent", dot: "bg-brand-600" },
    accent: { default: "bg-accent-50 text-accent-700", outline: "border-accent-200 text-accent-700 bg-transparent", dot: "bg-accent-600" },
    sky: { default: "bg-sky-50 text-sky-700", outline: "border-sky-200 text-sky-700 bg-transparent", dot: "bg-sky-600" },
    success: { default: "bg-success-50 text-success-700", outline: "border-success-200 text-success-700 bg-transparent", dot: "bg-success-600" },
    danger: { default: "bg-danger-50 text-danger-700", outline: "border-danger-200 text-danger-700 bg-transparent", dot: "bg-danger-600" },
    warning: { default: "bg-warning-50 text-warning-700", outline: "border-warning-200 text-warning-700 bg-transparent", dot: "bg-warning-600" },
    blue: { default: "bg-sky-50 text-sky-700", outline: "border-sky-200 text-sky-700 bg-transparent", dot: "bg-sky-600" },
  };

  if (variant === "dot") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-medium text-text-secondary", className)}>
        <span className={`h-1.5 w-1.5 rounded-full ${colors[color].dot}`} />
        {children}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium border",
        variant === "outline" ? "border" : "",
        colors[color][variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

// ---- Table ----
type TableDensity = "compact" | "comfortable";

interface TableProps {
  children: ReactNode;
  className?: string;
  density?: TableDensity;
  fullWidth?: boolean;
}

export function Table({ children, className = "", fullWidth = true }: TableProps) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className={cn("w-full text-table border-collapse", fullWidth && "w-full")}>
        <thead className="bg-surface-50">{}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Thead({ children }: { children: ReactNode }) {
  return <thead className="bg-surface-50">{children}</thead>;
}

export function Tbody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

interface ThProps {
  children: ReactNode;
  className?: string;
  align?: "left" | "center" | "right";
}

export function Th({ children, className = "", align = "left" }: ThProps) {
  return (
    <th
      className={cn(
        "border-b border-border-light px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-text-muted",
        align === "center" && "text-center",
        align === "right" && "text-right",
        className,
      )}
    >
      {children}
    </th>
  );
}

interface TdProps {
  children: ReactNode;
  className?: string;
  align?: "left" | "center" | "right";
}

export function Td({ children, className = "", align = "left" }: TdProps) {
  return (
    <td
      className={cn(
        "border-b border-border-light px-3 py-3 text-table",
        align === "center" && "text-center",
        align === "right" && "text-right",
        className,
      )}
    >
      {children}
    </td>
  );
}

interface TrProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}

export function Tr({ children, className = "", hover = false }: TrProps) {
  return (
    <tr className={cn(hover && "hover:bg-surface-50 transition-colors", className)}>
      {children}
    </tr>
  );
}

// ---- StatCard ----
interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  color?: string;
  trend?: { value: string; positive: boolean };
  size?: "default" | "compact";
  className?: string;
}

export function StatCard({ label, value, icon, color, trend, size = "default", className = "" }: StatCardProps) {
  return (
    <Card variant="default" className={cn(className)}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">{label}</p>
          <p className={`mt-1 ${color || ""} ${size === "compact" ? "text-metric-sm" : "text-metric"} truncate`}>{value}</p>
          {trend && (
            <p className={`mt-1.5 text-[11px] font-medium flex items-center gap-1.5 ${trend.positive ? "text-success-600" : "text-danger-600"}`}>
              {trend.positive ? (
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10l7-7m0 0l7 7m-7-7v18" /></svg>
              ) : (
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V5" /></svg>
              )}
              {trend.value}
            </p>
          )}
        </div>
        {icon && (
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-100 text-text-muted shrink-0">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

// ---- EmptyState ----
type EmptySize = "compact" | "default";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  size?: EmptySize;
  className?: string;
}

export function EmptyState({ title, description, action, icon, size = "default", className = "" }: EmptyStateProps) {
  const padding = size === "compact" ? "py-6" : "py-10";
  return (
    <div className={cn("flex flex-col items-center justify-center text-center px-4", padding, className)}>
      <div className="rounded-full bg-surface-100 p-3 mb-3">
        {icon || (
          <svg className="h-6 w-6 text-surface-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0H4" />
          </svg>
        )}
      </div>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      {description && <p className="mt-1 text-sm text-text-muted max-w-xs">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

// ---- Toast ----
interface ToastProps {
  message: string;
  type?: "success" | "error" | "warning";
  onClose: () => void;
}

export function Toast({ message, type = "success", onClose }: ToastProps) {
  const types: Record<string, string> = {
    success: "bg-success-600 text-white",
    error: "bg-danger-600 text-white",
    warning: "bg-warning-600 text-white",
  };
  return (
    <div
      className={cn("fixed bottom-4 right-4 z-50 rounded-lg px-4 py-3 text-sm font-medium shadow-lg", types[type])}
      onClick={onClose}
      role="alert"
    >
      {message}
    </div>
  );
}

// ---- ErrorBanner ----
interface ErrorBannerProps {
  message: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorBanner({ message, action, className = "" }: ErrorBannerProps) {
  return (
    <div className={cn("rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700 flex items-center justify-between gap-4", className)}>
      <span>{message}</span>
      {action}
    </div>
  );
}

// ---- AlertBanner ----
type AlertVariant = "info" | "success" | "warning" | "danger";

interface AlertBannerProps {
  variant?: AlertVariant;
  title?: string;
  message: string;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export function AlertBanner({ variant = "info", title, message, action, onDismiss, className = "" }: AlertBannerProps) {
  const styles: Record<AlertVariant, { wrap: string; icon: string; iconPath: string }> = {
    info:    { wrap: "bg-sky-50 border-sky-200 text-sky-800",             icon: "text-sky-500",     iconPath: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" },
    success: { wrap: "bg-success-50 border-success-200 text-success-800", icon: "text-success-500", iconPath: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
    warning: { wrap: "bg-warning-50 border-warning-200 text-warning-800", icon: "text-warning-500", iconPath: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" },
    danger:  { wrap: "bg-danger-50 border-danger-200 text-danger-800",    icon: "text-danger-500",  iconPath: "M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" },
  };
  const s = styles[variant];
  return (
    <div className={cn("rounded-lg border px-4 py-3 flex items-start gap-3", s.wrap, className)} role="alert">
      <svg className={cn("h-4 w-4 shrink-0 mt-0.5", s.icon)} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={s.iconPath} />
      </svg>
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold text-sm mb-0.5">{title}</p>}
        <p className="text-sm">{message}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
      {onDismiss && (
        <button onClick={onDismiss} className="shrink-0 opacity-60 hover:opacity-100 transition-opacity" aria-label="Dismiss">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

// ---- Modal ----
interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function Modal({ open, onClose, title, description, children, className = "", size = "md" }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sizes = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className={cn("relative w-full rounded-xl bg-surface border border-border-light shadow-lg", sizes[size], className)}>
        {(title || description) && (
          <div className="flex items-start justify-between border-b border-border-light px-5 py-4">
            <div>
              {title && <h2 className="text-base font-semibold text-text-primary">{title}</h2>}
              {description && <p className="mt-0.5 text-sm text-text-muted">{description}</p>}
            </div>
            <button
              onClick={onClose}
              className="ml-4 shrink-0 p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-surface-100 transition-colors focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:outline-none"
              aria-label="Close"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ---- Tabs ----
interface TabsProps {
  tabs: { key: string; label: string; icon?: string }[];
  active: string;
  onChange: (key: string) => void;
  className?: string;
}

export function Tabs({ tabs, active, onChange, className = "" }: TabsProps) {
  return (
    <div className={cn("flex overflow-x-auto border-b border-border-light", className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            "flex items-center gap-1.5 px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px",
            active === tab.key
              ? "border-brand-600 text-brand-600"
              : "border-transparent text-text-muted hover:text-text-primary hover:border-border-medium"
          )}
        >
          {tab.icon && <Icon path={tab.icon} size={14} />}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// ---- Skeleton ----
interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={cn("rounded-md animate-shimmer", className)}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border-light bg-surface p-5 space-y-3", className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

// ---- PageHeader ----
interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  breadcrumb?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, action, breadcrumb, className = "" }: PageHeaderProps) {
  return (
    <div className={cn("mb-6", className)}>
      {breadcrumb && <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-text-muted">{breadcrumb}</div>}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-page-title">{title}</h1>
          {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
        </div>
        <div className="flex items-center gap-2 sm:ml-auto">{action}</div>
      </div>
    </div>
  );
}

// ---- Section ----
interface SectionProps {
  title?: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Section({ title, description, children, action, className = "" }: SectionProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {(title || description || action) && (
        <div className="flex items-center justify-between">
          <div>
            {title && <h2 className="text-section-heading">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-text-muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}

// ---- Divider ----
interface DividerProps {
  className?: string;
  vertical?: boolean;
}

export function Divider({ className = "", vertical = false }: DividerProps) {
  return (
    <hr className={cn("border-border-light", vertical ? "h-5 w-px" : "w-full", className)} />
  );
}

// ---- Separator ----
interface SeparatorProps {
  className?: string;
  orientation?: "horizontal" | "vertical";
}

export function Separator({ className = "", orientation = "horizontal" }: SeparatorProps) {
  return (
    <div
      className={cn(
        "relative flex items-center",
        orientation === "vertical" ? "h-5 w-px" : "w-full h-px",
        className,
      )}
    >
      <span className="absolute left-1/2 -translate-x-1/2 -top-px h-[1px] w-full bg-surface-200" />
    </div>
  );
}

// ---- Avatar ----
interface AvatarProps {
  src?: string;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const sizes = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-[12px]", lg: "h-11 w-11 text-[14px]", xl: "h-14 w-14 text-[16px]" };
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  if (src) {
    return <img src={src} alt={name} className={cn("rounded-full", sizes[size], "object-cover", className)} />;
  }

  return (
    <div className={cn("rounded-full", sizes[size], "flex items-center justify-center font-semibold text-text-inverse bg-brand-100 text-brand-700", className)}>
      {initials}
    </div>
  );
}

// ---- Tooltip ----
interface TooltipProps {
  children: ReactNode;
  content: string;
}

export function Tooltip({ children, content }: TooltipProps) {
  return (
    <div className="relative inline-block" tabIndex={0}>
      {children}
      <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 text-[11px] font-medium text-white bg-surface-800 rounded-lg shadow-lg opacity-0 invisible transition-all pointer-events-none whitespace-nowrap group-hover:opacity-100 group-hover:visible focus-within:opacity-100 focus-within:visible">
        {content}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-surface-800" />
      </div>
    </div>
  );
}

// ---- Spinner ----
interface SpinnerProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function Spinner({ className = "", size = "md" }: SpinnerProps) {
  const sizes = { sm: "h-5 w-5 border-2", md: "h-8 w-8 border-3", lg: "h-10 w-10 border-3" };
  return (
    <div className={cn("flex items-center justify-center", className)}>
      <div className={`${sizes[size]} animate-spin rounded-full border-surface-200 border-t-[#165F4A]`} />
    </div>
  );
}
