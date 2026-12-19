// Боковая панель заказа (экран 08): участники, сумма и где сейчас деньги, срок выполнения, условия ToS,
// бриф Клиента и журнал событий order_events (FR-ORD-10).
import type { ReactNode } from "react";
import { Link } from "react-router";
import { moneyStateLabel, needsBrief } from "@/entities/order";
import { FileLink } from "@/features/file-upload/FileUploader";
import { isImageRef } from "@/shared/api/files";
import type { OrderDetail } from "@/shared/api/types";
import { TOS_RIGHTS_LABEL } from "@/shared/config/labels";
import { routes } from "@/shared/config/routes";
import { formatDateTime, formatRub, plural } from "@/shared/lib/format";
import { Panel } from "@/shared/ui";

export function OrderSidebar({ order, children }: { order: OrderDetail; children?: ReactNode }) {
  const events = [...order.events].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const paid = order.my_role === "buyer" ? order.total : order.amount;

  return (
    <aside className="flex flex-col gap-4" aria-label="Детали заказа">
      <Panel className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-base">
          <dt className="text-text-muted">Клиент</dt>
          <dd className="text-text">@{order.buyer.username}</dd>
          <dt className="text-text-muted">Автор</dt>
          <dd>
            <Link to={routes.artist(order.artist.username)} className="text-primary hover:underline">
              @{order.artist.username}
            </Link>
          </dd>
          <dt className="text-text-muted">Сумма</dt>
          <dd className="text-text">
            <span className="tabular font-semibold">{formatRub(paid)}</span> · {moneyStateLabel(order)}
          </dd>
          {order.work_deadline && (
            <>
              <dt className="text-text-muted">Срок</dt>
              <dd className="tabular text-text">до {formatDateTime(order.work_deadline)}</dd>
            </>
          )}
          <dt className="text-text-muted">ToS</dt>
          <dd className="text-text">
            версия {order.tos.version}: {order.tos.turnaround_days}{" "}
            {plural(order.tos.turnaround_days, ["день", "дня", "дней"])}, правок на этап — {order.tos.revisions_per_stage},{" "}
            {TOS_RIGHTS_LABEL[order.tos.rights].toLowerCase()}
          </dd>
        </dl>
        {children}
      </Panel>

      {needsBrief(order) && (
        <Panel className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-text">Бриф</h2>
          {order.brief ? (
            <>
              <p className="whitespace-pre-line text-base text-text">{order.brief.text}</p>
              {order.brief.deadline_wish && (
                <p className="text-base text-text">
                  <span className="text-text-muted">Пожелания по срокам: </span>
                  {order.brief.deadline_wish}
                </p>
              )}
              {order.brief.references.length > 0 && (
                <ul className="flex flex-col gap-2" aria-label="Референсы">
                  {order.brief.references.map((f) => (
                    <li key={f.id} className="flex items-center gap-3">
                      {isImageRef(f) && (
                        <img src={f.url} alt="" className="size-12 shrink-0 rounded-input border border-border object-cover" />
                      )}
                      <FileLink file={f} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-base text-text-muted">Клиент заполнит бриф перед оплатой.</p>
          )}
        </Panel>
      )}

      <Panel className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-text">Журнал событий</h2>
        {events.length === 0 ? (
          <p className="text-base text-text-muted">Событий пока нет.</p>
        ) : (
          <ol className="flex flex-col gap-2 text-base">
            {events.map((e) => (
              <li key={e.id} className="text-text">
                <time dateTime={e.created_at} className="tabular text-text-muted">
                  {formatDateTime(e.created_at)}
                </time>{" "}
                — {e.title}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </aside>
  );
}
