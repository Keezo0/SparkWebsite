// Загрузка файла (POST /files, SPEC 6.6). Тип и размер окончательно проверяет сервер — по содержимому;
// здесь — быстрая проверка, чтобы не гонять заведомо неподходящий файл.
import { api, unwrap } from "./client";
import type { components } from "./schema";

type FilePurpose = components["schemas"]["FilePurpose"];
export type FileRef = components["schemas"]["FileRef"];

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
const MB = 1024 * 1024;

/** Публичные изображения: аватар, баннер, портфолио, превью лота — JPG/PNG/WebP до 20 МБ (FR-PROF-02). */
export function checkImage(file: File, maxMb = 20): string | null {
  if (!IMAGE_ACCEPT.split(",").includes(file.type)) return "Подходят только изображения JPG, PNG или WebP";
  if (file.size > maxMb * MB) return `Файл больше ${maxMb} МБ — уменьшите его и загрузите снова`;
  return null;
}

export function uploadFile(file: File, purpose: FilePurpose, extra: { order_id?: string; stage_id?: string } = {}) {
  return unwrap(
    api.POST("/files", {
      // Тело уходит как multipart/form-data: openapi-fetch не трогает FormData, браузер сам ставит boundary.
      body: { file: file as unknown as string, purpose, ...extra },
      bodySerializer(body) {
        const form = new FormData();
        form.append("file", file);
        form.append("purpose", body.purpose);
        if (body.order_id) form.append("order_id", body.order_id);
        if (body.stage_id) form.append("stage_id", body.stage_id);
        return form;
      },
    }),
  );
}
