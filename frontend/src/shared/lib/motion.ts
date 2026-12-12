// Viteza globală a animațiilor din hero: 1 = normal, sub 1 = mai lent (0.7 ≈ cu 43% mai lent).
export const HERO_SPEED = 0.7;

// Apariția laterală comună (fade + revelare de la stânga la dreapta).
// Marginile verticale negative lasă literele să iasă din cutia rândului (altfel s-ar tăia).
export const REVEAL_HIDDEN = { clipPath: "inset(-20% 100% -20% 0)", opacity: 0, x: -20 };
export const REVEAL_SHOWN = { clipPath: "inset(-20% 0% -20% 0)", opacity: 1, x: 0 };
