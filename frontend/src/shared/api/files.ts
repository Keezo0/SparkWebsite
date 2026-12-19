// Загрузка файла (POST /files, SPEC 6.6). Тип и размер окончательно проверяет сервер — по содержимому;
// здесь — быстрая проверка, чтобы не гонять заведомо неподходящий файл.
import { api, unwrap } from "./client";
import type { FilePurpose, FileRef } from "./types";

export type { FileRef };

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
/** Файл финального этапа и «Передачи»: ещё ZIP и PSD (FR-ORD-05). */
export const FINAL_STAGE_ACCEPT = `${IMAGE_ACCEPT},.zip,.psd,application/zip`;
const MB = 1024 * 1024;

const isImage = (file: File) => IMAGE_ACCEPT.split(",").includes(file.type);
const extension = (file: File) => file.name.split(".").pop()?.toLowerCase() ?? "";

/** Изображения: аватар, баннер, портфолио, превью лота — до 20 МБ (FR-PROF-02); референсы и вложения — до 10 МБ. */
export function checkImage(file: File, maxMb = 20): string | null {
  if (!isImage(file)) return "Подходят только изображения JPG, PNG или WebP";
  if (file.size > maxMb * MB) return `Файл больше ${maxMb} МБ — уменьшите его и загрузите снова`;
  return null;
}

/**
 * Файл этапа (FR-ORD-05): JPG, PNG, WebP до 20 МБ; для финального этапа и «Передачи» ещё ZIP и PSD до 100 МБ.
 * ZIP и PSD браузеры подписывают по-разному (часто application/octet-stream), поэтому для них смотрим на расширение.
 */
export function checkStageFile(file: File, isFinal: boolean): string | null {
  if (isImage(file)) return file.size > 20 * MB ? "Изображение больше 20 МБ — уменьшите его и загрузите снова" : null;
  if (isFinal && ["zip", "psd"].includes(extension(file))) {
    return file.size > 100 * MB ? "Архив или PSD больше 100 МБ — разделите его и загрузите снова" : null;
  }
  return isFinal
    ? "Подходят JPG, PNG, WebP до 20 МБ или ZIP и PSD до 100 МБ"
    : "Подходят только изображения JPG, PNG или WebP";
}

export function isImageRef(ref: Pick<FileRef, "content_type">): boolean {
  return ref.content_type.startsWith("image/");
}

/** «2,4 МБ», «830 КБ». */
export function formatFileSize(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} МБ`;
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

export function uploadFile(file: File, purpose: FilePurpose, extra: { order_id?: string; stage_id?: string } = {}) {
  return unwrap(
    api.POST("/files", {
      // Тело уходит как multipart/form-data: openapi-fetch не трогает FormData, браузер сам ставит boundary.
      body: { file: file as unknown as string, purpose, ...extra },
      bodySerializer(body) {
        const form = new FormData();
        form.append("file", file, file.name);
        form.append("purpose", body.purpose);
        if (body.order_id) form.append("order_id", body.order_id);
        if (body.stage_id) form.append("stage_id", body.stage_id);
        return form;
      },
    }),
  );
}
