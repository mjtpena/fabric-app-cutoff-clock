/**
 * Spec constants for Cutoff Clock (Day 1.6).
 */
export const PICK_LEAD_H = 2; // hours before carrier cutoff required for DC pick/pack
export const FULL_AT = 0.95; // 95% booked = day is full, move last ship day earlier
export const WARN_AT = 0.85; // 85% booked = amber capacity warning
export const EXTEND_LIMIT_H = 24; // tightening by more than 24h requires manager approval
export const DRIFT_THRESHOLD_MIN = 60; // >1 hour difference flags published banner as drifted
export const CLOSING_SOON_H = 48; // services closing within 48h appear in Today
