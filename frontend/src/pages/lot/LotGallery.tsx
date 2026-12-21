import { useState } from "react";
import { NsfwGate } from "@/features/nsfw/NsfwGate";
import { cn } from "@/shared/lib/cn";

/** Галерея лота: главное превью и до 6 миниатюр (FR-LOT-01, FR-LOT-04). NSFW — под размытием. */
export function LotGallery({ title, previews, nsfw }: { title: string; previews: string[]; nsfw: boolean }) {
  const [selected, setSelected] = useState(0);
  // Автор мог убрать превью, пока страница открыта (лот перечитан по real-time) — не выходим за край.
  const active = Math.min(selected, Math.max(0, previews.length - 1));
  const current = previews[active];

  return (
    <NsfwGate nsfw={nsfw} subject={title} className="rounded-card">
      <div className="flex flex-col gap-3">
        <div className="relative flex aspect-[43/26] items-center justify-center overflow-hidden rounded-card bg-placeholder">
          {current ? (
            <img src={current} alt={`${title} — превью ${active + 1} из ${previews.length}`} className="size-full object-contain" />
          ) : (
            <span className="text-sm text-text-muted">Автор не добавил превью</span>
          )}
        </div>
        {previews.length > 1 && (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6" aria-label="Миниатюры">
            {previews.map((src, i) => (
              <li key={src}>
                <button
                  type="button"
                  onClick={() => setSelected(i)}
                  aria-label={`Превью ${i + 1} из ${previews.length}`}
                  aria-current={i === active ? "true" : undefined}
                  className={cn(
                    "block aspect-[4/3] w-full overflow-hidden rounded-button border-2 bg-placeholder",
                    i === active ? "border-accent" : "border-transparent hover:border-border-strong",
                  )}
                >
                  <img src={src} alt="" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </NsfwGate>
  );
}
