import { cn } from "@/shared/lib/cn";

/** Аватар-круг; без картинки — градиент-плейсхолдер и первая буква. */
export function Avatar({ src, name, size = 36, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-placeholder font-semibold text-text", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
