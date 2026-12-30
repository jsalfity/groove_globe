// The landmarks' icons, drawn on a 20 by 20 grid. A shape inside another is a hole.
const draw = (outline) => new Path2D(outline);

export const ICONS = {
  // sights
  tower: draw('M9.3 1h1.4l1 6h1.3v2h-1l3.5 10h-3L11 14.5H9L7.5 19h-3L8 9H7V7h1.3z'),
  skyscraper: draw('M9.3 0h1.4v3H13v3h2v13H5V6h2V3h2.3zM8 8v2h1.5V8zM10.5 8v2H12V8zM8 12v2h1.5v-2zM10.5 12v2H12v-2z'),
  bridge: draw('M4 4h2v2.5q4 5 8 0V4h2v3l3.5 4v2H16v4h-2v-4H6v4H4v-4H.5v-2L4 7zM6 9v2h1.8zM14 9l-1.8 2H14z'),
  statue: draw('M14 1h2v5l-3.5 3 1.5 6H6l1.5-7H6V6.5h2.2a2.5 2.5 0 1 1 3.6 0L14 5zM5 16h10v3H5z'),
  sign: draw('M1 5h18v8H1zM3 7v4h2V7zM7 7v4h2V7zM11 7v4h2V7zM15 7v4h2V7zM4 13h2v5H4zM14 13h2v5h-2z'),
  church: draw('M9.2 0h1.6v1.5H12V3h-1.2v2L14 9v2h4v8h-6v-4a2 2 0 0 0-4 0v4H2v-8h4V9l3.2-4V3H8V1.5h1.2z'),
  bell: draw('M9 1h2v2q4 .8 4 6 0 4 2 6v1H3v-1q2-2 2-6 0-5.2 4-6zM8 17h4a2 2 0 0 1-4 0z'),
  rocket: draw(
    'M10 0q4 4 4 9v3l3 3v3l-4-2H7l-4 2v-3l3-3V9q0-5 4-9zM10 6a1.7 1.7 0 1 0 0 3.4A1.7 1.7 0 0 0 10 6zM8.5 17h3L10 20z',
  ),
  mountain: draw('M7 4l4 6 2-2.5L19.5 17H.5zM7 7.5L5.3 10.5 7 10l1.3 1z'),
  gate: draw('M2 2h16v4h-1v12h-4v-6a3 3 0 0 0-6 0v6H3V6H2z'),
  castle: draw('M2 4h3v2h2V4h2v2h2V4h2v2h2V4h3v14h-6v-3a2 2 0 0 0-4 0v3H2z'),
  dome: draw(
    'M9.3 0h1.4v3q5 .8 5.3 6H4q.3-5.2 5.3-6zM3 10h14v2H3zM4 13h2v4H4zM9 13h2v4H9zM14 13h2v4h-2zM2 17.5h16V19H2z',
  ),
  temple: draw(
    'M1 5q5-.5 9-4 4 3.5 9 4l-1 2H2zM4 8h12v2h3l-1.5 2h-15L1 10h3zM4 13h3v5H4zM13 13h3v5h-3zM8.5 13h3v5h-3z',
  ),
  pyramid: draw('M9.5 3L.5 17h9zM10.5 3l3.5 14h5.5z'),
  // music
  studio: draw(
    'M10 1a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V4a3 3 0 0 1 3-3zM4 8h1.7v1a4.3 4.3 0 0 0 8.6 0V8H16v1a6 6 0 0 1-5.1 5.9V17H14v2H6v-2h3.1v-2.1A6 6 0 0 1 4 9z',
  ),
  stage: draw(
    'M17 1l2 2-1.5 1.5-.7-.2-4.3 4.3q1.3 1.7-.5 3-1 .6-1 2 0 2.5-2.7 4.2Q5 19.5 2.5 17.5T2.2 11.7Q3.9 9 6.4 9q1.4 0 2-1 1.3-1.8 3-.5l4.3-4.3-.2-.7zM7 11.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
  ),
  hall: draw('M10 1l9 5v2H1V6zM2.5 9h2.5v7H2.5zM6.8 9h2.5v7H6.8zM10.8 9h2.5v7h-2.5zM15 9h2.5v7H15zM1 17h18v2H1z'),
  turntable: draw(
    'M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 6.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM10 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  ),
  house: draw('M10 1l9 8h-2v10h-5v-6H8v6H3V9H1z'),
  drum: draw('M2 6q0-3 8-3t8 3v8q0 3-8 3t-8-3zM4 6q0 1.5 6 1.5T16 6t-6-1.5T4 6z'),
};
