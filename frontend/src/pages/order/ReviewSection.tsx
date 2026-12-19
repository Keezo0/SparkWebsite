// Отзыв по завершённому заказу (FR-REV-01): победитель ставит оценку 1–5 и пишет комментарий до 1000
// символов — один отзыв на заказ. После отправки он появляется в профиле Автора, рейтинг пересчитывается.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { artistKeys, Stars } from "@/entities/artist";
import { orderKeys } from "@/entities/order";
import { api, unwrap } from "@/shared/api/client";
import type { OrderDetail, Review } from "@/shared/api/types";
import { cn } from "@/shared/lib/cn";
import { applyServerErrors } from "@/shared/lib/forms";
import { formatDate } from "@/shared/lib/format";
import { Button, Panel, StarIcon, Textarea, useToast } from "@/shared/ui";

export function ReviewSection({ order }: { order: OrderDetail }) {
  if (order.status !== "COMPLETED") return null;
  if (order.review) return <ReviewCard review={order.review} mine={order.my_role === "buyer"} />;
  if (order.my_role !== "buyer") return null;
  return <ReviewForm order={order} />;
}

function ReviewCard({ review, mine }: { review: Review; mine: boolean }) {
  return (
    <Panel id="review" className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-text">{mine ? "Ваш отзыв" : "Отзыв Клиента"}</h2>
      <p className="flex flex-wrap items-center gap-2 text-base">
        <Stars rating={review.rating} />
        <span className="text-text-muted">· {formatDate(review.created_at)}</span>
      </p>
      {review.comment && <p className="whitespace-pre-line text-base text-text">{review.comment}</p>}
    </Panel>
  );
}

const reviewSchema = z.object({
  rating: z.number({ error: "Поставьте оценку" }).int().min(1, "Поставьте оценку").max(5),
  comment: z.string().trim().max(1000, "Не больше 1000 символов"),
});
type ReviewValues = z.infer<typeof reviewSchema>;

function ReviewForm({ order }: { order: OrderDetail }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 0, comment: "" },
  });
  const comment = useWatch({ control: form.control, name: "comment" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      const review = await unwrap(
        api.POST("/orders/{orderId}/review", {
          params: { path: { orderId: order.id } },
          body: { rating: values.rating, comment: values.comment || undefined },
        }),
      );
      queryClient.setQueryData<OrderDetail>(orderKeys.detail(order.id), (prev) =>
        prev ? { ...prev, review, has_review: true } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
      void queryClient.invalidateQueries({ queryKey: artistKeys.profile(order.artist.username) });
      void queryClient.invalidateQueries({ queryKey: artistKeys.reviews(order.artist.username) });
      toast({ title: "Отзыв опубликован", tone: "success" });
    } catch (e) {
      setFailure(applyServerErrors(e, form.setError, { fields: ["rating", "comment"] }));
    }
  });

  return (
    <Panel id="review" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-text">Оставьте отзыв</h2>
        <p className="text-base text-text-muted">Отзыв появится в профиле Автора вместе с названием лота.</p>
      </div>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <Controller
          control={form.control}
          name="rating"
          render={({ field, fieldState }) => (
            <RatingInput value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
          )}
        />
        <Textarea
          label="Комментарий"
          placeholder="Как прошла работа с Автором (до 1000 символов)"
          rows={4}
          maxLength={1000}
          showCount
          value={comment}
          error={form.formState.errors.comment?.message}
          {...form.register("comment")}
        />
        {failure && (
          <p role="alert" className="text-base text-danger">
            {failure}
          </p>
        )}
        <Button type="submit" className="self-start" loading={form.formState.isSubmitting}>
          Оставить отзыв
        </Button>
      </form>
    </Panel>
  );
}

/** Оценка звёздами: радиогруппа из пяти вариантов, стрелки меняют оценку. */
function RatingInput({ value, onChange, error }: { value: number; onChange: (v: number) => void; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={error ? true : undefined} aria-describedby={error ? "rating-error" : undefined}>
      <legend className="mb-2 text-caption font-medium text-text">Оценка</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className={cn(
              "flex size-10 cursor-pointer items-center justify-center rounded-input has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
              n <= value ? "text-accent" : "text-border",
            )}
          >
            <input
              type="radio"
              name="rating"
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
              aria-label={`${n} из 5`}
            />
            <StarIcon size={28} aria-hidden />
          </label>
        ))}
      </div>
      {error && (
        <p id="rating-error" className="text-caption text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
