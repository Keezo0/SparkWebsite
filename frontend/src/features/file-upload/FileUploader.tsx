// Загрузка файлов в формах: превью лота, референсы брифа, файл этапа, вложение правок, файлы спора, работа
// портфолио. Файл уходит на POST /files сразу после выбора; форма хранит уже загруженные FileRef и
// отправляет их id. Тип и размер окончательно проверяет сервер (SPEC 6.6) — здесь быстрая проверка.
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { formatFileSize, isImageRef, uploadFile } from "@/shared/api/files";
import type { FilePurpose, FileRef } from "@/shared/api/types";
import { cn } from "@/shared/lib/cn";
import { CloseIcon, FileIcon, Spinner, UploadIcon } from "@/shared/ui";

export interface FileUploaderProps {
  /** Видимая подпись группы («Превью (1–6 изображений)»). */
  label: ReactNode;
  /** Текст в зоне перетаскивания: что и сколько можно загрузить. */
  hint: ReactNode;
  purpose: FilePurpose;
  /** Для приватных файлов — заказ и этап (openapi.yaml, POST /files). */
  extra?: { order_id?: string; stage_id?: string };
  max: number;
  accept: string;
  /** Проверка до отправки: текст ошибки или null. */
  check: (file: File) => string | null;
  value: FileRef[];
  onChange: (files: FileRef[]) => void;
  /** Ошибка формы («Добавьте хотя бы одно превью»). */
  error?: ReactNode;
  disabled?: boolean;
  /** Плитки-миниатюры (превью, референсы) или строки с именем файла (этап, архив). */
  layout?: "tiles" | "list";
  /** Идёт загрузка: форма блокирует отправку, пока файл не на сервере (иначе уйдёт без него). */
  onBusyChange?: (busy: boolean) => void;
}

interface Pending {
  key: number;
  name: string;
}

let nextKey = 1;

export function FileUploader({
  label,
  hint,
  purpose,
  extra,
  max,
  accept,
  check,
  value,
  onChange,
  error,
  disabled,
  layout = "tiles",
  onBusyChange,
}: FileUploaderProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  // Загрузки идут после await — берём актуальный список, а не тот, что был при выборе файлов.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  const busy = pending.length > 0;
  const onBusyRef = useRef(onBusyChange);
  useEffect(() => {
    onBusyRef.current = onBusyChange;
  });
  useEffect(() => {
    onBusyRef.current?.(busy);
  }, [busy]);

  // Миниатюры только что загруженных изображений — из самого файла (blob:), а не по ссылке сервера:
  // приватная ссылка живёт 15 минут, и пока человек заполняет форму, превью успело бы сломаться.
  const [localPreviews, setLocalPreviews] = useState<ReadonlyMap<string, string>>(() => new Map());
  // Все созданные blob-ссылки — чтобы освободить их при размонтировании (объект один на всю жизнь компонента).
  const [blobUrls] = useState(() => new Set<string>());
  useEffect(() => () => blobUrls.forEach((url) => URL.revokeObjectURL(url)), [blobUrls]);

  function rememberPreview(fileId: string, file: File) {
    if (!file.type.startsWith("image/") || typeof URL.createObjectURL !== "function") return; // jsdom не умеет blob:
    const url = URL.createObjectURL(file);
    blobUrls.add(url);
    setLocalPreviews((prev) => new Map(prev).set(fileId, url));
  }

  const free = max - value.length - pending.length;
  const canAdd = !disabled && free > 0;

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    const errors: string[] = [];
    const accepted: File[] = [];
    for (const file of files) {
      if (accepted.length >= free) {
        errors.push(`«${file.name}»: можно загрузить не больше ${max}`);
        continue;
      }
      const problem = check(file);
      if (problem) errors.push(`«${file.name}»: ${problem}`);
      else accepted.push(file);
    }
    setProblems(errors);

    const jobs = accepted.map((file) => ({ key: nextKey++, name: file.name, file }));
    setPending((p) => [...p, ...jobs.map(({ key, name }) => ({ key, name }))]);
    for (const job of jobs) {
      try {
        const ref = await uploadFile(job.file, purpose, extra);
        rememberPreview(ref.id, job.file);
        onChange([...valueRef.current, ref]);
        valueRef.current = [...valueRef.current, ref];
      } catch (e) {
        setProblems((p) => [...p, `«${job.name}»: ${e instanceof Error ? e.message : "файл не загрузился"}`]);
      } finally {
        setPending((p) => p.filter((x) => x.key !== job.key));
      }
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (canAdd && e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
  };

  const remove = (fileId: string) => {
    const url = localPreviews.get(fileId);
    if (url) {
      URL.revokeObjectURL(url);
      blobUrls.delete(url);
      setLocalPreviews((prev) => {
        const next = new Map(prev);
        next.delete(fileId);
        return next;
      });
    }
    onChange(value.filter((f) => f.id !== fileId));
  };
  const errorId = `${id}-error`;

  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? errorId : undefined} className="flex flex-col gap-2">
      <span id={`${id}-label`} className="text-caption font-medium text-text">
        {label}
      </span>

      <ul className={cn(layout === "tiles" ? "grid grid-cols-3 gap-3 sm:grid-cols-6" : "flex flex-col gap-2")}>
        {value.map((ref) => (
          <li key={ref.id} className="relative">
            {layout === "tiles" ? <Tile file={ref} src={localPreviews.get(ref.id)} /> : <Row file={ref} />}
            <button
              type="button"
              onClick={() => remove(ref.id)}
              disabled={disabled}
              aria-label={`Удалить ${ref.original_name}`}
              className={cn(
                "inline-flex size-7 items-center justify-center rounded-full bg-surface text-text-muted shadow-popover hover:text-text",
                layout === "tiles" ? "absolute right-1 top-1" : "absolute right-2 top-1/2 -translate-y-1/2",
              )}
            >
              <CloseIcon size={14} />
            </button>
          </li>
        ))}
        {pending.map((p) => (
          <li
            key={p.key}
            className={cn(
              "flex items-center gap-2 rounded-button bg-surface-muted p-2 text-caption text-text-muted",
              layout === "tiles" && "aspect-square flex-col justify-center text-center",
            )}
          >
            <Spinner size={16} />
            <span className="max-w-full truncate">{p.name}</span>
            <span className="sr-only">загружается</span>
          </li>
        ))}
      </ul>

      {canAdd && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-button border border-dashed px-4 py-5 text-center",
            dragOver ? "border-accent bg-surface-muted" : "border-border-strong bg-surface",
            error && "border-danger",
          )}
        >
          <UploadIcon className="text-accent" />
          <p className="text-sm text-text-muted">{hint}</p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="rounded-button px-3 py-1 text-base font-semibold text-primary hover:bg-surface-muted"
          >
            {value.length ? "Добавить ещё" : max > 1 ? "Выбрать файлы" : "Выбрать файл"}
          </button>
          <input
            ref={input}
            type="file"
            accept={accept}
            multiple={max > 1}
            aria-label={typeof label === "string" ? label : "Файлы"}
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
              e.target.value = ""; // тот же файл можно выбрать снова
            }}
          />
        </div>
      )}

      {problems.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-caption text-danger">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** src — локальное превью только что загруженного файла; иначе ссылка сервера. */
function Tile({ file, src }: { file: FileRef; src?: string }) {
  return (
    <div className="flex aspect-square items-center justify-center overflow-hidden rounded-button bg-placeholder">
      {isImageRef(file) ? (
        <img src={src ?? file.url} alt={file.original_name} className="size-full object-cover" />
      ) : (
        <FileIcon className="text-text-muted" />
      )}
    </div>
  );
}

function Row({ file }: { file: FileRef }) {
  return (
    <div className="relative flex items-center gap-3 rounded-button border border-border bg-surface py-2 pl-3 pr-12">
      <FileIcon className="shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1 truncate text-base text-text">{file.original_name}</span>
      <span className="tabular shrink-0 text-caption text-text-muted">{formatFileSize(file.size)}</span>
    </div>
  );
}

/** Ссылка на загруженный файл (бриф, этап, правки). Приватная ссылка живёт 15 минут — открывать сразу. */
export function FileLink({
  file,
  className,
  tone = "primary",
}: {
  file: FileRef;
  className?: string;
  /** text — на цветном фоне (блок спора, правки): primary там не дотягивает до AA в тёмной теме. */
  tone?: "primary" | "text";
}) {
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex min-w-0 items-center gap-2 text-base",
        tone === "primary" ? "text-primary hover:underline" : "text-text underline underline-offset-2",
        className,
      )}
    >
      <FileIcon size={18} className="shrink-0" />
      <span className="truncate">{file.original_name}</span>
      <span className="tabular shrink-0 text-caption text-text-muted">{formatFileSize(file.size)}</span>
    </a>
  );
}
