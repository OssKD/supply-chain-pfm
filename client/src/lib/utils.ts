import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Trimmed digits-only base-10 value, must be a safe positive integer (product ids, quantities). */
export function parsePositiveInt(raw: string): number | null {
  const t = raw.trim()
  if (!/^\d+$/.test(t)) return null
  const n = Number.parseInt(t, 10)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
