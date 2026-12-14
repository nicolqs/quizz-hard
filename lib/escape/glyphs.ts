// Hand-drawn symbol set on a 24x24 grid. Egyptian hieroglyphs exist in Unicode
// but almost no phone ships a font for them, so every symbol is a path that
// both the DOM (svg) and the wall textures (Path2D on canvas) can draw.
export const GLYPHS: Record<string, string> = {
  ankh: 'M12 11 C7.5 11 7 3 12 3 C17 3 16.5 11 12 11 Z M12 11 V21 M7 14 H17',
  eye: 'M2 11 Q12 3 22 11 Q12 17 2 11 Z M12 10.5 m-2.4 0 a2.4 2.4 0 1 0 4.8 0 a2.4 2.4 0 1 0 -4.8 0 M11 16 V21 M14 15.5 Q17 21 21 17',
  ibis: 'M2 11 Q4 6 8 7 Q11 7 11 10 L19 12 Q22 13 21 16 H13 Q9 16 8.5 11 M13 16 V21 M17 16 V21 M11 21 H19',
  cobra: 'M5 21 H19 M9 21 Q5 17 11 14 Q17 11 12 8 Q9 6 11 3 Q17 2 17 7 Q17 10 13 9',
  sun: 'M12 12 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M12 12 m-1.5 0 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0',
  feather: 'M11 21 V8 Q11 2 15 3 Q19 5 17 11 Q15 15 11 17 M11 9 L15 7 M11 12 L16 10 M11 15 L14 13',
  scarab: 'M12 7 m-3 0 a3 2.2 0 1 0 6 0 a3 2.2 0 1 0 -6 0 M7 14 a5 6 0 1 0 10 0 a5 6 0 1 0 -10 0 M12 9 V20 M7.5 12 L3 8 M16.5 12 L21 8 M7.5 16 L3 20 M16.5 16 L21 20',
  water: 'M2 8 L5 5 L8 8 L11 5 L14 8 L17 5 L20 8 L22 6 M2 14 L5 11 L8 14 L11 11 L14 14 L17 11 L20 14 L22 12 M2 20 L5 17 L8 20 L11 17 L14 20 L17 17 L20 20 L22 18',
  reed: 'M11 21 V5 M11 5 Q16 5 16 10 Q14 13 11 12 M8 21 H14',
  hand: 'M3 15 H14 Q19 15 21 10 M14 15 Q17 19 21 17 M3 15 V11 M7 15 V10 M11 15 V10',
  star: 'M12 2 L14.5 9 H22 L16 13.5 L18.5 21 L12 16.5 L5.5 21 L8 13.5 L2 9 H9.5 Z',
  moon: 'M16 3 A9.5 9.5 0 1 0 21 15 A7.5 7.5 0 0 1 16 3 Z',
  jar: 'M9 3 H15 V6 Q19 9 18 15 Q17 21 12 21 Q7 21 6 15 Q5 9 9 6 Z M9 6 H15',
  falcon: 'M7 21 V10 Q7 3 13 3 Q17 3 17 8 L21 9.5 L17 11 Q17 17 12 21 Z M12.5 7.5 h1 M10 11 Q12 14 10 17',
  jackal: 'M8 21 V11 L6 2 L11 8 H14 L21 12 L15 13.5 V21 M12 10.5 h1',
  lotus: 'M12 21 V13 M12 13 Q8 11 8 4 Q11 6 12 9 Q13 6 16 4 Q16 11 12 13 M12 13 Q5 14 3 8 M12 13 Q19 14 21 8',
  scroll: 'M6 4 H18 V18 Q18 21 15 21 H7 Q4 21 4 18 H14 V6 M8 9 H12 M8 13 H12',
  disc: 'M12 11 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M12 18 V22 M8 22 H16',
  tiles: 'M3 3 H11 V11 H3 Z M13 3 H21 V11 H13 Z M3 13 H11 V21 H3 Z M13 13 H21 V21 H13 Z',
  tablet: 'M6 21 V8 Q6 3 12 3 Q18 3 18 8 V21 Z M9 9 H15 M9 13 H15 M9 17 H13',
}
