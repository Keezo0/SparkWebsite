// Ручки моков из src/mocks/devtools.ts (в браузере на моках MSW). Повторены здесь, чтобы e2e не тянул код приложения.
export {};

declare global {
  interface Window {
    __sparkMocks?: {
      finishAuction: (lotId: string) => string | null;
      setSimulations: (enabled: boolean) => void;
    };
  }
}
