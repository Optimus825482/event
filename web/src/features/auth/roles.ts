// Yetki departman üyeliklerinden gelir; rol Sistem Yöneticisini ve salt-okunur Sahibi (OMS) ayırır.
export const ROLES = ["admin", "user", "owner"] as const;

export type Role = (typeof ROLES)[number];
