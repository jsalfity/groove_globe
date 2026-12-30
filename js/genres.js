// One record sleeve per genre: its colours for the page and its original cover art.
// To add a genre, add it to both COLOURS and COVERS. The sleeves appear in the order of COLOURS.
// The empty name is the "Everything" sleeve.

const K = '#17130f',
  P = '#fff8d6',
  rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// genre: [accent, land, pin]
export const COLOURS = {
  '': ['#f5f2e9', '#4c6285', '#ff2f7d'],
  Punk: ['#ff6a55', '#8a3527', '#ffe01b'],
  Rock: ['#d8d2ca', '#6b6157', '#ff6a3c'],
  'Hip hop': ['#93a5ff', '#414d96', '#ffe01b'],
  'Soul and funk': ['#cf96ff', '#653f91', '#ffb000'],
  'Jazz and blues': ['#74b8ff', '#2f5b92', '#ffd23f'],
  House: ['#43e0d0', '#1f736b', '#ff6fae'],
  Electronic: ['#b9fb45', '#557323', '#ff74d6'],
  Pop: ['#ffb0d8', '#8c4570', '#fff04a'],
  Country: ['#f4b880', '#85592f', '#86e4ff'],
  Reggae: ['#5fdc7e', '#2c7244', '#ffd91a'],
  Latin: ['#ff9645', '#8a4e1e', '#ffe75a'],
  'African pop': ['#ffa59c', '#8c443d', '#ffe14a'],
  Soundtracks: ['#f3e3b3', '#7d2c3a', '#ffcf4a'],
};

// genre: the inside of a 100 by 100 SVG. The bottom 20 or so is covered by the label.
export const COVERS = {
  '': `<path d="M0 0h100v100H0z" fill="#04050a"/>${rep(26, (i) => `<circle cx="${(i * 37) % 100}" cy="${(i * 53) % 82}" r="${0.6 + (i % 3) * 0.5}" fill="${P}"/>`)}<circle cx="50" cy="42" r="28" fill="#4c6285"/><g fill="none" stroke="${P}" stroke-width="1.8"><path d="M22 42h56M50 14v56M27 27h46M27 57h46"/><ellipse cx="50" cy="42" rx="13" ry="28"/><circle cx="50" cy="42" r="28"/></g><circle cx="60" cy="29" r="5" fill="#ff2f7d"/>`,
  Soundtracks: `<path d="M0 0h100v100H0z" fill="#7d1f2c"/><path d="M66 -4 100 60V84H6L54 -4z" fill="#f3e3b3" opacity=".9"/><path d="M0 0h16c4 30 0 60-8 84H0zM100 0H84c-4 30 0 60 8 84h8z" fill="#a82a3a"/><circle cx="38" cy="34" r="15" fill="${K}"/><circle cx="64" cy="37" r="11" fill="${K}"/><circle cx="38" cy="34" r="5" fill="#f3e3b3"/><circle cx="64" cy="37" r="4" fill="#f3e3b3"/><path d="M26 48h42v24H26zM68 56l14-8v24l-14-8z" fill="${K}"/>`,
  Punk: `<path d="M0 0h100v26L82 18 70 34 52 20 38 38 20 24 0 40z" fill="${K}"/><path d="M8 66 88 40l4 13L12 79z" fill="${P}"/><path d="M14 71l72-23M16 76l40-13" stroke="${K}" stroke-width="3"/><path d="M62 6 48 34l13-2-9 24 24-32-13 2 9-20z" fill="#ffe01b"/>`,
  Rock: `<path d="M12 8h76v76H12z" fill="${K}"/>${rep(4, (i) => `<circle cx="${31 + (i % 2) * 38}" cy="${27 + (i >> 1) * 34}" r="15" fill="#4d453c"/><circle cx="${31 + (i % 2) * 38}" cy="${27 + (i >> 1) * 34}" r="6" fill="#ff6a3c"/>`)}`,
  'Hip hop': `<path d="M8 8h84v72H8z" fill="#2c3566"/><circle cx="42" cy="44" r="30" fill="${K}"/><circle cx="42" cy="44" r="21" fill="none" stroke="#93a5ff" stroke-width="1.5"/><circle cx="42" cy="44" r="10" fill="#ffe01b"/><path d="M82 16v34L62 62" fill="none" stroke="${P}" stroke-width="5"/><circle cx="82" cy="17" r="6" fill="${P}"/>`,
  'Soul and funk': ['#432c5e', '#ff5e3a', '#ffb000', P]
    .map(
      (c, i) =>
        `<path d="M${-6 + i * 13} 100V${58}c0-${34 - i * 6} ${50 - i * 9}-${10 + i * 2} ${50 - i * 9}-58" fill="none" stroke="${c}" stroke-width="13.5"/>`,
    )
    .join(''),
  'Jazz and blues': `<circle cx="66" cy="32" r="22" fill="#ffd23f"/>${rep(6, (i) => `<path d="M${8 + i * 14} ${[52, 34, 60, 22, 46, 58][i]}h9v${[34, 46, 24, 60, 38, 26][i]}h-9z" fill="${i % 2 ? P : '#203d60'}"/>`)}`,
  House: `${rep(12, (i) => `<path d="M50 46 L${50 + 90 * Math.cos((i * Math.PI) / 6)} ${46 + 90 * Math.sin((i * Math.PI) / 6)} L${50 + 90 * Math.cos((i * Math.PI) / 6 + 0.26)} ${46 + 90 * Math.sin((i * Math.PI) / 6 + 0.26)}z" fill="#17a89a"/>`)}<path d="M50 12 84 42h-8v40H24V42h-8z" fill="${K}"/>${rep(4, (i) => `<path d="M${31 + i * 10} ${[62, 50, 56, 46][i]}h7v32h-7z" fill="${i % 2 ? '#ff6fae' : P}"/>`)}`,
  Electronic: `${rep(5, (i) => `<path d="M-4 ${14 + i * 15}${rep(7, (j) => `l0 ${-9 + i} 9 ${0} 0 ${9 - i} 8 0`)}" fill="none" stroke="${['#17130f', '#3c5218', '#ff74d6', '#3c5218', '#17130f'][i]}" stroke-width="4.5"/>`)}`,
  Pop: `<circle cx="30" cy="30" r="24" fill="#ff4f9e"/><circle cx="72" cy="52" r="26" fill="#fff04a"/><circle cx="28" cy="68" r="13" fill="#59c8ff"/><path d="M72 32l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="${K}"/><circle cx="22" cy="22" r="6" fill="${P}"/>`,
  Country: `<circle cx="62" cy="38" r="21" fill="#ff6a3c"/><path d="M0 60c20-16 38-8 54 0s32 4 46-6v46H0z" fill="#a8602c"/><path d="M0 74c26-12 60 6 100-6v32H0z" fill="#5a3c20"/><path d="M22 74V34M22 58H11V44M22 52h11V38" fill="none" stroke="${K}" stroke-width="7" stroke-linecap="round"/>`,
  Reggae: `<circle cx="50" cy="50" r="28" fill="#ffd91a"/>${rep(3, (i) => `<path d="M0 ${58 + i * 9}q12.500-8 25 0t25 0 25 0 25 0v50H0z" fill="${['#1f5030', '#e8432e', '#17130f'][i]}"/>`)}<path d="M24 66c2-18 2-26-2-38" stroke="${K}" stroke-width="4" fill="none"/><path d="M22 28C12 18 5 24 2 32c8-6 14-6 20-4 0-12 8-18 18-14-8 2-14 6-18 14 10-4 18 0 22 10-8-8-14-10-22-10-8 4-12 10-12 18 2-8 6-14 12-18z" fill="${K}"/>`,
  Latin: `${rep(9, (i) => `<path d="M50 82 L${50 + 78 * Math.cos(Math.PI + (i * Math.PI) / 9)} ${82 + 74 * Math.sin(Math.PI + (i * Math.PI) / 9)} L${50 + 78 * Math.cos(Math.PI + ((i + 1) * Math.PI) / 9)} ${82 + 74 * Math.sin(Math.PI + ((i + 1) * Math.PI) / 9)}z" fill="${['#e0243f', '#ffe75a', '#17130f'][i % 3]}"/>`)}<circle cx="50" cy="82" r="24" fill="${P}"/><circle cx="50" cy="82" r="14" fill="#e0243f"/>`,
  'African pop': rep(4, (y) =>
    rep(
      4,
      (x) =>
        `<path d="M${x * 25} ${y * 21}h25l-12.500 21z" fill="${['#17130f', '#ffe14a', '#1f8f6a', '#e0243f'][(x + y) % 4]}"/><path d="M${x * 25 + 12.5} ${y * 21 + 3}l5 0-5 9-5-9z" fill="${P}"/>`,
    ),
  ),
};

export const GENRES = Object.keys(COLOURS).filter(Boolean);
