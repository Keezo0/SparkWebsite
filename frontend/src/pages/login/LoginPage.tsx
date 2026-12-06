// Временный экран входа для этапа Ф1: даёт проверить защиту маршрутов и шапку в разных ролях.
// Полноценная форма с валидацией (экран 04_login, FR-AUTH-02) делается на этапе Ф2.
import { useState } from "react";
import { useSession } from "@/entities/session";
import { isApiError } from "@/shared/api/errors";
import { Button, Panel, SparkIcon, useToast } from "@/shared/ui";

const mocksEnabled = import.meta.env.DEV && import.meta.env.VITE_API_MOCKS !== "false";

export function LoginPage() {
  const { login } = useSession();
  const { toast } = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const signIn = async (email: string) => {
    setPending(email);
    try {
      await login(email, "password");
      // RequireGuest сам вернёт на ?next= или в каталог.
    } catch (e) {
      toast({ title: "Не удалось войти", description: isApiError(e) ? e.message : undefined, tone: "error" });
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex justify-center pt-8 sm:pt-16">
      <Panel className="flex w-full max-w-105 flex-col gap-6 p-8">
        <div className="flex items-center gap-3">
          <SparkIcon size={24} className="text-accent" />
          <h1 className="font-display text-display-md text-text">Вход</h1>
        </div>
        <p className="text-base text-text-muted">Форма входа появится на этапе Ф2 (экран 04_login).</p>
        {mocksEnabled && (
          <div className="flex flex-col gap-3">
            <p className="text-caption text-text-muted">Демо-вход на моках:</p>
            <Button fullWidth loading={pending === "user@spark.test"} onClick={() => signIn("user@spark.test")}>
              Войти как Клиент
            </Button>
            <Button
              variant="secondary"
              fullWidth
              loading={pending === "mod@spark.test"}
              onClick={() => signIn("mod@spark.test")}
            >
              Войти как Модератор
            </Button>
          </div>
        )}
      </Panel>
    </div>
  );
}
