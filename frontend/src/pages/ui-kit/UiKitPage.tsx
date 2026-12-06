// Витрина компонентов дизайн-системы (только в разработке): удобно проверять обе темы и 360 px.
import { useState, type ReactNode } from "react";
import { LotCard, LotCardSkeleton } from "@/entities/lot";
import { useTheme } from "@/features/theme/ThemeProvider";
import type { LotCard as LotCardData } from "@/shared/api/types";
import { formatRub } from "@/shared/lib/format";
import {
  Button,
  CategoryBadge,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  Modal,
  PageTitle,
  Panel,
  RadioGroup,
  Skeleton,
  StatusBadge,
  Table,
  Tabs,
  TabsContent,
  TabsList,
  Textarea,
  useToast,
} from "@/shared/ui";

const demoLot = (now: number, over: Partial<LotCardData>): LotCardData => ({
  id: "demo",
  title: "YCH: котик в шляпе",
  category: "YCH",
  status: "ACTIVE",
  preview_url: null,
  artist: { id: "a", username: "author", display_name: "Автор", avatar_url: null },
  is_nsfw: false,
  starting_bid: 50000,
  current_bid: 120000,
  buyout_price: 300000,
  bids_count: 3,
  starts_at: new Date(now - 3600_000).toISOString(),
  ends_at: new Date(now + 2 * 3600_000 + 14 * 60_000).toISOString(),
  ...over,
});

const rows = [
  { id: "1", user: "@user42", amount: 120000, time: "сегодня 14:02" },
  { id: "2", user: "@mira", amount: 110000, time: "сегодня 13:40" },
  { id: "3", user: "@user42", amount: 100000, time: "вчера 22:15" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}

export function UiKitPage() {
  const { theme, toggle } = useTheme();
  const { toast } = useToast();
  const [checked, setChecked] = useState(false);
  const [decision, setDecision] = useState("REFUND");
  const [text, setText] = useState("");
  const [demoLots] = useState(() => {
    const now = Date.now();
    return [
      demoLot(now, {}),
      demoLot(now, { id: "demo-2", category: "ADOPT", title: "Лесной дух", ends_at: new Date(now + 100_000).toISOString() }),
      demoLot(now, { id: "demo-3", category: "COMMISSION", title: "Портрет по пояс", current_bid: null, buyout_price: null, is_nsfw: true }),
    ];
  });

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>Компоненты Spark</PageTitle>
        <Button variant="secondary" onClick={toggle}>
          Тема: {theme === "dark" ? "тёмная" : "светлая"}
        </Button>
      </div>

      <Section title="Кнопки">
        <div className="flex flex-wrap items-start gap-3">
          <Button>Сделать ставку</Button>
          <Button variant="secondary">Выкупить за {formatRub(300000)}</Button>
          <Button variant="ghost">Отмена</Button>
          <Button size="sm" variant="secondary">
            Открыть
          </Button>
          <Button loading>Сохраняем</Button>
          <Button disabled disabledReason="Заполните ToS и способ выплат">
            Отправить на модерацию
          </Button>
        </div>
      </Section>

      <Section title="Бейджи">
        <div className="flex flex-wrap gap-2">
          <CategoryBadge category="ADOPT" />
          <CategoryBadge category="YCH" />
          <CategoryBadge category="COMMISSION" />
          <StatusBadge>В работе</StatusBadge>
          <StatusBadge>Ждёт оплаты</StatusBadge>
          <StatusBadge>Спор открыт</StatusBadge>
          <StatusBadge>NSFW</StatusBadge>
        </div>
      </Section>

      <Section title="Поля">
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Ваша ставка" placeholder="от 1 300 ₽" inputMode="decimal" hint="Шаг 100 ₽" />
          <Field label="Email" placeholder="you@mail.ru" error="Введите email в формате name@mail.ru" />
          <Textarea
            label="Комментарий"
            placeholder="Что исправить (до 2000 символов)"
            maxLength={2000}
            showCount
            value={text}
            onChange={(e) => setText(e.target.value)}
            containerClassName="md:col-span-2"
          />
        </div>
        <Checkbox
          label="Принимаю ToS автора (версия 3)"
          checked={checked}
          onCheckedChange={(v) => setChecked(v === true)}
        />
        <RadioGroup
          aria-label="Решение по спору"
          value={decision}
          onValueChange={setDecision}
          options={[
            { value: "REFUND", label: "Вернуть деньги Клиенту", description: "REFUND, заказ отменяется" },
            { value: "CONTINUE", label: "Продолжить и продлить срок" },
          ]}
        />
      </Section>

      <Section title="Вкладки">
        <Tabs defaultValue="buyer">
          <TabsList items={[{ value: "buyer", label: "Я покупаю" }, { value: "artist", label: "Я продаю" }]} />
          <TabsContent value="buyer" className="pt-4 text-base text-text-muted">
            Заказы, где вы Клиент.
          </TabsContent>
          <TabsContent value="artist" className="pt-4 text-base text-text-muted">
            Заказы, где вы Автор.
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Карточки лотов">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6">
          {demoLots.map((lot) => (
            <LotCard key={lot.id} lot={lot} />
          ))}
          <LotCardSkeleton />
        </div>
      </Section>

      <Section title="Таблица (на мобильном — карточки)">
        <Table
          caption="История ставок"
          rows={rows}
          rowKey={(r) => r.id}
          columns={[
            { key: "user", header: "Участник", cell: (r) => r.user },
            { key: "amount", header: "Сумма", cell: (r) => <span className="tabular">{formatRub(r.amount)}</span> },
            { key: "time", header: "Время", cell: (r) => r.time },
          ]}
        />
      </Section>

      <Section title="Панель, модалка, тост">
        <Panel className="flex flex-col gap-4">
          <p className="text-base text-text">Панель: белая, обводка, радиус 20, отступ 24.</p>
          <div className="flex flex-wrap gap-3">
            <Modal
              title="Условия автора (ToS v3)"
              description="Срок 30 дней · 2 правки на этап · личное использование"
              trigger={<Button variant="secondary">Открыть модалку</Button>}
              footer={<Button onClick={() => toast({ title: "ToS принята", tone: "success" })}>Принять</Button>}
            >
              Полный текст условий автора…
            </Modal>
            <Button variant="secondary" onClick={() => toast({ title: "Этап утверждён", tone: "success" })}>
              Тост «успех»
            </Button>
            <Button
              variant="secondary"
              onClick={() => toast({ title: "Ставка не принята", description: "Цена изменилась: от 1 400 ₽", tone: "error" })}
            >
              Тост «ошибка»
            </Button>
          </div>
        </Panel>
      </Section>

      <Section title="Состояния">
        <div className="grid gap-6 md:grid-cols-2">
          <EmptyState title="Ставок пока нет" description="Сделайте первую — торги идут ещё 2 часа." />
          <ErrorState title="Не удалось загрузить" description="Проверьте соединение и обновите страницу." />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-1/3" />
        </div>
      </Section>
    </div>
  );
}
