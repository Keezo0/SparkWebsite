import { clsx, type ClassValue } from "clsx";

/** Склеивает классы Tailwind с условиями. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
