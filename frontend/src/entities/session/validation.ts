// Правила полей аккаунта (FR-AUTH-01, FR-PROF-01). Сервер проверяет то же самое; здесь — чтобы
// показать ошибку сразу, не дожидаясь ответа.
import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Введите email")
  .max(254, "Слишком длинный адрес")
  .regex(EMAIL_RE, "Проверьте email: например, you@mail.ru");

export const usernameSchema = z
  .string()
  .trim()
  .min(1, "Введите username")
  .regex(/^[a-z0-9_]{3,30}$/, "3–30 символов: строчные латинские буквы, цифры и _");

export const passwordSchema = z
  .string()
  .min(8, "Пароль — не менее 8 символов")
  .max(128, "Пароль — не больше 128 символов");

export const displayNameSchema = z.string().trim().min(1, "Введите имя").max(50, "Не больше 50 символов");
export const bioSchema = z.string().max(500, "Не больше 500 символов");
