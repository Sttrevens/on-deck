// All marks in these two classroom views are drawn here, in 840 × 600 paper coordinates.
const paper = '#f5f2e8';
const graphite = '#373831';
const soft = '#79796c';
const faint = '#a9a79a';

function stroke(d, width = 2, color = graphite) {
  return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '"/>';
}
function shape(d, fill, width = 0, color = graphite) {
  return '<path d="' + d + '" fill="' + fill + '" stroke="' + (width ? color : 'none') + '" stroke-width="' + width + '"/>';
}
function hatching(outline, count, x, y, length, spacing, slope = -1.5) {
  const id = 'h' + x + 'y' + y;
  const marks = [];
  for (let i = 0; i < count; i++) {
    const at = x + i * spacing + 1.2 * Math.sin(i * 2.7);
    const dy = length * (0.96 + 0.04 * Math.sin(i * 1.5));
    const bend = Math.sin(i * 0.87) * 1.8;
    marks.push('M' + at + ' ' + y + 'q' + (dy / slope / 2 + bend) + ' ' + (dy / 2) + ' ' + (dy / slope) + ' ' + dy);
  }
  return '<defs><clipPath id="' + id + '"><path d="' + outline + '"/></clipPath></defs><g clip-path="url(#' + id + ')">' + stroke(marks.join(' '), 1.15, soft) + '</g>';
}

// Desk-height view. Hair breaks into small locks near the friend's ear. The long descending
// lead joins the listener's phone. Its second branch either leaves the frame or lies in their lap.
function underDesk(listening) {
  const far = stroke('M5 259l97-13 88-10m27-4 133-15 M64 257l-13 107m7-3 16-103 M202 241l-4 47m4-15 1-32 M231 274l81-8m29-3 52-6 M274 272l-15 70 M329 265l2 61 M162 317l54-6 51-4 M202 313l-2 41m44-46 3 30 M345 215l2-42m2-13 1-22', 1.35, faint)
    + stroke('M96 349l17-35q2-4 4 0l2 29m-5 0 4-6 M167 321q20-9 41-10', 1.1, faint);
  const top = 'M-18 68Q172 81 326 78q144-3 252-14l68-12 10 26q-124 42-268 58-175 21-390 28z';
  const shelf = shape(top, '#e2e0d4') + hatching(top, 131, -45, 52, 153, 6.9, -1.7)
    + stroke('M-8 70q152 11 296 9m16 0q183-2 332-28 M-7 164c124-3 206-13 319-21m18-2q164-14 291-50 M-3 170l174-13m22-1 65-6', 2.7)
    + stroke('M32 76q83 7 161 6m314-13 73-8m-155 67 99-14', 1.15, soft);
  const tableLeg = 'M55 162l36-2-26 283-10 79-16 9 8-157z';
  const furniture = shape(tableLeg, paper, 2.0, soft) + stroke('M65 165q-8 144-20 285m-2 15-4 57 M79 183l-11 103', 1.1, soft)
    + stroke('M30 470l54-8m5-1 50-7m155-11 46-4 M546 341l-17 116m13-44 1-27', 1.3, faint);
  const shirt = 'M631 287q13 14 31 19 40 10 86 8l72 22 37 116-8 162-286-3-32-101q-4-26 3-45l28-52 9-65q3-23 24-38z';
  const shirtMarks = shape(shirt, paper) + stroke('M626 293q-46 10-58 46-3 23-7 57l-21 48q-16 35-8 65l21 75 M709 320q49-1 78 10 19 7 39 24 M570 355q14 15 19 37m4 17q7 24 27 39 M559 409q-5 25-22 54m3 1 22-17 M716 383q12 40 50 68m-44-29 21 31 M746 521q40 26 87 29', 2.35)
    + stroke('M571 351q12 9 20 29m-6 13 10 19m24 46 18 8 M644 367q34 11 46 10m-25 8 17 4 M777 469q7 13 28 21m-41-3 14 15', 1.25, soft);
  const face = 'M593 137q22-30 78-31 68 1 103 46 24 38 7 85l-26 42q-5 17-4 32l-13 19-64 2-20-20 2-25q-17 11-33 6-21-10-33-35l-5-12q-12-1-15-4-3-3 3-10l13-21-4-20q-7-15 11-54z';
  const hair = 'M574 186q-9-21-1-39l-11 7q8-22 28-31l-13 2q16-17 40-24-12-3-20-2 25-14 55-11 22-8 54-2 56 8 78 45 19 31 8 67l-6 27 1-21-9 32-3-13-9 22-3-15-14 10 1-18q14-23 0-34-11-7-21 8l-4 16-7-5-5-30-8 6 1-21-10 8 1-21-13 17-1-15-16 14 5-17q-12 13-26 19l6-16-16 12 0-9q-14 13-32 17z';
  const friend = shape(face, paper) + shape(hair, '#626356') + hatching(hair, 72, 523, 73, 180, 5, -1.7)
    + stroke('M579 168q-6 7-5 17m6-9 10-6 M581 190q3 13 8 21l-14 23q-5 6 2 8l9 2m4 11q8 24 28 35 9 5 18 3m7-2 15-8 M609 252q9 3 17-1m-12 5 8-1 M599 199q11-4 24 2m-22 2q7 8 14 6m-6-3 1 4 M628 220q4 5 8 5', 2.1)
    + stroke('M719 207q3-20 17-23 15-2 15 11 1 15-13 26m-7 2-6 2 M730 208q-4-7 3-14 6-5 10-1m-5 9-3 6 M655 290q0 14-6 19m7-7q11-3 23-11 M622 294q-15 16-26 26 9 16 23 23l33-34m-36 35-4 11 M653 311l25 34q31-5 70-25l3-13 M669 315l12 15', 2.15)
    + stroke('M586 144q13-18 30-25m-12 36q16-22 34-36m8 12q15-18 27-19m29 15q18 9 30 25m10-13q20 16 26 39 M634 280l11-1', 1.15, faint);
  const lap = 'M-18 638l9-157q21-67 68-85 29-12 55 7 31 23 53 72l77 149z';
  const sleeve = shape(lap, '#eeece0') + stroke('M-5 480q29-65 67-81 25-10 47 4m6 6q35 33 49 70 M17 461q20-31 34-37m66 19q10 27 21 41', 2.35, soft);
  const palm = 'M113 606q35-46 57-82l39-57 22-33q8-11 20-11l24 5 49 8 41 2 17 11-20 19q-19 16-43 27l-19 35-75 76z';
  const hand = shape(palm, paper, 2.4) + stroke('M220 465q15-11 25-15m-8-14q12-3 21-2 M244 498q14-6 27-18m-15 37q20-8 33-22 M176 528q19 18 43 23l-18 28m8-30 14 2', 1.45, soft);
  const phoneShape = 'M247 421l26-95q2-9 12-8l98 11q9 1 7 11l-27 105q-2 9-13 8l-93-14q-13-2-10-18z';
  const handset = shape(phoneShape, '#dadbd1', 2.8) + stroke('M255 420l25-89q1-6 7-5l89 11q6 1 4 8l-24 90q-1 7-8 6l-85-12 M310 327l20 2 M288 427l16 3', 1.55)
    + stroke('M268 385l11 1 5-4 3 7 6-13 3 17 7-25 0 30 7-17 3 9 5-11 2 7 9 1 M335 408l16 2', 1.3, soft);
  const fingers = shape('M212 466q10-23 23-48l15-24q4-6 10-4 6 3 3 10l-11 30 8-10q8-10 15-8 7 3 3 10l-10 14-8 23-21 21z', paper)
    + stroke('M211 468q10-24 24-50l15-24q5-7 10-4 6 3 3 10l-11 30m2-3 11-12q7-7 12-2 4 3 0 10l-9 12-8 24m-17 20 9-8 M149 560q21 21 49 25', 2.45);
  const lead = stroke('M325 450c-1 38 19 59 51 55 38-5 35-53 71-62 17-5 32-3 48-13 33-19 40-49 65-67s86-29 123-61q43-37 47-83', 2.65)
    + (listening ? stroke('M446 444c-28 36 8 76-27 103-31 24-44 15-68 61', 2.5) : stroke('M447 445c-15 23-7 44 17 54 29 12 63-19 86-4l6 6', 2.5) + shape('M551 499q-2-6 4-7l11 5q6 4 2 10-5 4-10-1z', paper, 2))
    + shape('M722 207q7-11 16-5 6 5 0 13l-8 5-2 12-5 0 1-16q-7-3-2-9z', paper, 2.9) + stroke('M723 208q5-6 12-3m-9 11 3-2', 2.1);
  return far + shelf + furniture + shirtMarks + friend + sleeve + hand + handset + fingers + lead;
}

// A student seen over their shoulder. Keep distant heads light and leave most backs unshaded.
function seatedStudent(x, y, size, turned = false, ponytail = false) {
  const hair = 'M-38-2q-8-20 1-39l-8 3q8-17 20-23l-5-2q19-17 36-15 25-3 39 15 12 15 7 39l-4 21-4-10-5 19-5-11-7 13-1-12-8 7-4-9-6 5-4-9-6 8-2-7-7 2-6-9z';
  const coat = 'M-18 12l-4 13-26 12q-13 6-20 29l-12 53 158-3-12-63q-5-18-20-23L19 19l-1-12z';
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + (turned ? -size : size) + ' ' + size + ')">'
    + shape(coat, paper) + stroke('M-18 12l-4 13-26 12q-13 6-20 29l-12 53 M77 115l-11-62q-5-18-20-23L19 19l-1-12', 1.8) + shape('M-29-24q-6 23-2 36l14 11 18 2 19-14 8-37z', paper)
    + shape(hair, '#7f7d71')
    + (ponytail ? shape('M30-25q9-12 20-6 13 7 12 27-2 16 10 26-16 4-26-8-8-10-5-21l-6-4z', '#66675a', 1.7) + stroke('M35-21q6-1 10 3m-9 1 6 5',2.5) : '')
    + stroke('M-29-19q-10-9-12 0 0 8 10 14m-1-6q0 17 10 25l16 9 14-2 M-18 16l-5 12q19 14 41 0l-1-12 M-49 45q16 2 32 11m-17-2 10 5 M32 46q15 9 20 29m-103 2-8 24 M-30-37q5-12 16-18m34 4q11 7 13 17', 1.8)
    + (size > 1.4 ? shape('M-77 99q59-9 145-5 9 1 9 7l-1 9q-77-3-155 8l-3-7z', '#e3e1d5', 1.65) + stroke('M-65 114l-6 41m131-45 7 46 M-60 103q31-4 55-4',1.7,soft) : '')
    + '</g>';
}
function atBoard(called) {
  const perspective = stroke('M-12 85l170-43 112-30m-193 56-1 122m3 11-2 93 M11 144l125-29m-35-41 1 113m-57 33 85-15 M6 315l103-40 37-13 M736 45l112 25m-42 15-3 119', 1.35, faint)
    + stroke('M147 67q157 0 293 3m18 0 160 3 65 2-1 167m-3 12-126-1m-26 0-188-3-123-1m-21 0-52-1V70 M154 76q195 0 344 2m21 0 158 3 M164 241l202 1m29 0 142 1m9 0 99 1', 1.85, soft)
    + stroke('M151 255l123 1m58 0 124 1m174 4-65-1 M180 273l111 1m79 0 56 1 M181 99q-6 11-1 17m10-14 5 9 6-9m3 11 8-12m6 2 2 10 10-11 M177 123q23-5 51-3 M247 112l16 0m5-2 7 2m-38 19 57 0m-53 14 19-2 9 2 17-1 M192 161l-1 35m-8-5 53 0m-41-5q7-3 16-12t20-14 M522 99l20-1m6 0 12 1m14-1 17 0 M523 110l30 1m15-1 13 0 M634 196l13 4 8-5', 1.2, faint)
    + stroke('M631 249l19 .2m8 0 12 .1 M427 250q8-4 23 0l1 3-25-.4z', 1.8, soft);
  const torso = 'M352 177q14-6 24-15l17-5 19 7q21 4 33 18 10 14 13 31l5 53-1 33-43 4-80-1-4-24 5-37-18 23-13-9 18-52q4-14 25-26z';
  const body = shape(torso, paper, 2.15)
    + stroke('M371 166l-9 17 18 19 13-30m0 1 9 27 13-21-4-13 M392 190l-4 56 2 30m9 10 40 4m-96-4 24 3 M343 229q4-14 12-21m-8 33 9-17 M434 187q-5 14-5 30m2 7 6 35m-4-8 7 11 M376 214l-1 11m22-3 0 4', 1.5)
    + shape('M345 300q19 5 47 3l47-2-1 62-8 78-18-1-11-69-5-42-6 39-16 73-20-2 2-66z', '#e3e1d5', 1.9)
    + stroke('M391 312q-3 26-10 47m23-24 7 26m16-53-4 36m-63-32 2 26', 1.15, soft)
    + shape('M353 436q10 3 21 1l-2 9-4 4-32 2q-4-2 1-6l10-4z M412 439l17 0 13 6 7 5-1 3-31-2-5-4z', '#b1afa2', 1.55)
    + stroke('M439 206q10 19 13 38l4 35-11 3-9-38m5 19 4 15 M445 282l1 11 4 15q3 3 4-2l-2-12 4 8q3 1 4-4l-2-17', 1.65);
  const head = '<g transform="rotate(' + (called ? -5 : 9) + ' 387 148)">'
    + shape('M363 117q-5-25 13-37 24-15 43 2 10 8 10 23l-1 16 4 12-6 4q-3 16-16 22l-1 11q-14 10-30-3l-3-15q-9-4-10-12-8-1-9-10t6-9z', paper, 2)
    + shape('M359 118q-5-12-2-22-4-16 9-20 10-16 32-16 29-1 35 22l4 9-8-7 0 12q-12-6-16-10l1 6-13-6-11 6-11 3-4 17-3 12-5-5-5 1-2 5z', '#535449')
    + stroke('M365 120q-5-3-5 4m6-4 5 8 M382 112q7-4 14 0m7-1 12-2 M377 115l4 8q7 3 13-1l2-8q-10-2-19 1m20 0 6-1 2 7q4 3 12-2l1-6-12-1 M404 121l3 11-5 2m-10 9q8 3 15-2 M373 141q4 8 13 13m6 4 10 1 M368 90q3-9 14-15m17-4 11 2', 1.3) + '</g>';
  const arm = called
    ? shape('M329 202q-8 7-13 26l-6 23q-2 12 10 15 10 2 18-9l21-37-10-7-17 20z', paper, 2.1)
      + shape('M350 217q7-14 15-20l19-13q5-3 7 0 1 3-4 7l-10 10 10-4q5-2 6 1l-4 6-13 5-15 16z', paper, 1.8)
      + stroke('M318 247q7-8 13-10m-1 14 6-9 M358 213l7 4', 1.25)
    : shape('M330 198q-8 10-13 33l-3 21q-1 10 8 11 9 0 12-7l11-34z', paper, 2)
      + shape('M320 250q-8-8-13-19l-18-37-3-5q-4-8 0-12 2-2 5 1l6 8 3-9q2-4 5-1l1 8-2 10 25 46z', paper, 1.8)
      + stroke('M286 180l-7-11m18 23-5-4m16 41 9 12', 1.55);
  const backgroundPupils = seatedStudent(218, 269, .62, false, true) + seatedStudent(574, 278, .67, true);
  const row = stroke('M51 319q122-10 230-8m15 0 79 1m125 4 210 8m14 2 80 4 M91 322l-6 86m7-57 2-23 M134 356l140-8m7-1 32-2 M556 363l151 16', 1.5, soft);
  const nearDesk = 'M-18 506q153-54 300-64l83 12 76 29 65 21 48 25-145 27-165 28-145 30-117-2z';
  const book = 'M179 501q65-22 106-17 22 3 38 6 37-15 65-12l50 16q-60-4-104 13l-65-3-86 11z';
  return perspective + body + head + arm + backgroundPupils + row
    + seatedStudent(97, 374, 1.28, false) + seatedStudent(653, 385, 1.53, false, true)
    + shape(nearDesk, paper) + stroke('M-10 507q161-55 292-64 42 5 81 12m18 8 112 35m17 6 39 19 M-7 588l228-42m24-4 129-21m22-3 38-7 M6 598l102-20', 2.15, soft)
    + shape(book, paper, 1.65) + stroke('M320 492l14 14m-132-3q53-16 89-12m59-2q22-7 42-5m-195 24 88-11m58 2 38-8 M443 523q29-9 55-11l7 2-5 3-53 10-9-1z', 1.1, soft);
}

export function classroomDrawing(view, active) {
  const artwork = view === 'desk' ? underDesk(active) : atBoard(active);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 600">' + artwork + '</svg>';
}
