import React from 'react';

const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  plus: 'M12 5v14M5 12h14',
  pin: 'M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.500 7 12 7 12zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  camera: 'M4 8h4l1.500-3h5L16 8h4v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  filter: 'M4 7h16M7 12h10M10 17h4',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6zM8.500 12l2.500 2.500 4.500-5',
  up: 'M12 20V5M6 11l6-6 6 6',
  phone: 'M7 3h10v18H7zM11 18h2',
  flag: 'M6 21V4h12l-2.500 4L18 12H6', share: 'M12 15V4M8 7.500L12 4l4 3.500M5 12v8h14v-8',
  list: 'M4 5h16v14H4zM8 9h8M8 13h5', file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  car: 'M3 16v-4l2.500-5h13L21 12v4zM3 12h18M7 16.500V19M17 16.500V19M6.500 14h1M16.500 14h1',
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  sofa: 'M5 11V6h14v5M3 11h3v4h12v-4h3v7H3zM6 18v2M18 18v2',
  shirt: 'M8 4l4 2 4-2 5 4-3 3-1-1v10H7V10l-1 1-3-3z',
  case: 'M3 8h18v11H3zM9 8V5h6v3M3 13h18',
  tool: 'M14 7a4 4 0 0 1 5-3l-2.500 3 1 2 2.500.500A4 4 0 0 1 15 12l-8 8-3-3 8-8a4 4 0 0 1 2-2z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
};

const Icon = ({ name, size = 22, fill }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
export default Icon;
