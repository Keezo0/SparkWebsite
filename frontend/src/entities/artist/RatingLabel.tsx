import { formatRating, plural } from "@/shared/lib/format";

/** «★ 4,8 (12 отзывов)»; без отзывов — «Нет отзывов» (FR-REV-02: рейтинг — среднее по отзывам). */
export function RatingLabel({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null || count === 0) return <span>Нет отзывов</span>;
  return (
    <span>
      <span aria-hidden="true">★ </span>
      <span className="sr-only">Рейтинг </span>
      {formatRating(rating)} ({count} {plural(count, ["отзыв", "отзыва", "отзывов"])})
    </span>
  );
}

/** Звёзды отзыва: ★★★★☆ с текстом для скринридера. */
export function Stars({ rating }: { rating: number }) {
  return (
    <span className="text-text">
      <span aria-hidden="true">{"★".repeat(rating) + "☆".repeat(5 - rating)}</span>
      <span className="sr-only">Оценка {rating} из 5</span>
    </span>
  );
}
