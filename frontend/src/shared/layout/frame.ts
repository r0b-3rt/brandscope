// Înălțimea cadrului (bara din stânga + conținutul), aceeași pentru dashboard și pentru Campanii:
// cât fereastra (fără marginile de 20px de sus și de jos), dar niciodată mai puțin decât are nevoie dashboard-ul.
// Dashboard-ul se umple singur până jos (ultimul chenar se întinde), iar la Campanii lista derulează înăuntru.
// Valorile minime (px) sunt înălțimile naturale ale dashboard-ului: sub 1280px de lățime (graficul și calendarul unul sub altul) și peste.
export const FRAME_MIN = "lg:min-h-[max(calc(100svh_-_2.5rem),1526px)] xl:min-h-[max(calc(100svh_-_2.5rem),1010px)]";
export const FRAME_H = "lg:h-[max(calc(100svh_-_2.5rem),1526px)] xl:h-[max(calc(100svh_-_2.5rem),1010px)]";
