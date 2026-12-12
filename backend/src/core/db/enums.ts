/** Valori comune folosite în mai multe colecții. */
/**
 * ADMIN = echipa BrandScope. Nu se poate crea prin sign-up (doar din linia de comandă sau de alt admin);
 * adminii creează conturile de festival.
 */
export const ORGANIZATION_TYPES = ["FESTIVAL", "BRAND", "CREATOR", "ADMIN"] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const MEMBERSHIP_ROLES = ["OWNER", "MEMBER"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const PLATFORMS = ["TIKTOK", "INSTAGRAM", "YOUTUBE"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Proveniența oricărei cifre. Interfața scrie „date de exemplu” la tot ce nu e REAL. */
export const DATA_SOURCES = ["REAL", "MOCK", "MANUAL"] as const;
export type DataSource = (typeof DATA_SOURCES)[number];

export const SENSOR_SOURCES = ["ESP32", "SIMULATOR"] as const;
export type SensorSource = (typeof SENSOR_SOURCES)[number];
