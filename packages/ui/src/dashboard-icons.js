const sym = {
  shop:'M4 11v10h16V11M3 9l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM9 21v-6h6v6',
  card:'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M7 15h3',
  gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3Z',
  members:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4a4 4 0 0 1 0 8m2 2a5 5 0 0 1 4 5v1',
  spark:'M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v6m-3-3h6M19 17v4m-2-2h4',
  key:'M14 12a5.5 5.5 0 1 0-2-2l-9 9v3h4v-3h3v-3Z M17 7h.01',
  logout:'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5',
  panel:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3M9 3v18',
  plus:'M12 5v14M5 12h14',
  dash:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m5 0h1M8 17h1',
  idea:'M9 18h6M10 21h4M9 15C9 13 5 12 5 8a7 7 0 0114 0c0 4-4 5-4 7z',
  photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 4 4 4-5 5 5M10 8a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0',
  link:'M10 13a5 5 0 0 0 7 .2l3-3A5 5 0 0 0 13 3l-2 2M14 11a5 5 0 0 0-7-.2l-3 3A5 5 0 0 0 11 21l2-2',
  mail:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M3 6l9 7 9-7',
  feed:'M4 4h16v6H4zM4 14h16v6H4z',
  chart:'M4 20V10M11 20V4M18 20V7M2 20h20',
  gear:'M9 4l1-2h4l1 2 2 1 2-.3 2 3.5-1.5 2v3.6l1.5 2-2 3.5-2-.3-2 1-1 2h-4l-1-2-2-1-2 .3-2-3.5 1.5-2v-3.6L3 8.2l2-3.5L7 5zM16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
  coffee:'M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 9h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
  down:'M6 9l6 6 6-6',
  left:'M15 6l-6 6 6 6',
  right:'M9 6l6 6-6 6',
  search:'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0M16 16l5 5',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 12l3 3 5-6',
  edit:'M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z',
  alert:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 7v6m0 3v.2',
  filter:'M3 6h3m4 0h11M3 18h11m4 0h3M8 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  more:'M4 12h.5M12 12h.5M20 12h.5',
  x:'M6 6l12 12M18 6 6 18',
  user:'M16 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0M4 21a8 7 0 0 1 16 0'
};
export const icon = k => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?3.2:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+sym[k]+'"/></svg>';

const platform = n => '<svg aria-hidden="true" viewBox="0 0 24 24">'+['<rect width="24" height="24" rx="7" fill="#12141a"/><path d="M13 5v10a3 3 0 1 1-3-3M13 5q1 5 6 5" fill="none" stroke="#2ee7ea" stroke-width="3.5"/><path d="M14 5v10a3 3 0 1 1-3-3M14 5q1 5 6 5" fill="none" stroke="#fff" stroke-width="2.7"/>',
  '<rect width="24" height="24" rx="7" fill="#ec3878"/><path d="M0 17Q6 12 19 24H7Q0 24 0 17" fill="#ff9339"/><g stroke="white" stroke-width="1.9" fill="none"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="4"/></g><circle fill="white" cx="17" cy="7" r="1.2"/>',
  '<circle cx="12" cy="12" r="12" fill="#2479f2"/><path fill="white" d="M14 24v-9h3l.6-3.6H14V9q0-2 2-2h2V4h-3q-5 0-5 5v2.4H7V15h3v9"/>',
  '<rect width="24" height="24" rx="8" fill="#12141a"/><path d="M19 9Q18 4 12 4Q5 4 5 12Q5 20 12 20Q19 20 19 15Q19 11 12 11Q8 11 9 15Q10 17 13 16Q16 15 15 10Q14 6 9 9" stroke="#fff" stroke-width="1.7" fill="none"/>'][n]+'</svg>';


const channelPaths = {
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.12.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 21.773.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z',
};

export function platformIcon(key) {
  key = String(key || '').toLowerCase();
  if (Object.hasOwn(channelPaths, key)) {
    const fill = key === 'linkedin' ? '#0A66C2' : '#FF0033';
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${fill}"><path d="${channelPaths[key]}"/></svg>`;
  }
  const i = ['tiktok', 'instagram', 'facebook', 'threads'].indexOf(key);
  return i < 0 ? icon('link') : platform(i);
}
