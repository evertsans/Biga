import { TransformFnParams } from 'class-transformer';

/** Remove espaços nas extremidades de valores textuais vindos da requisição. */
export const trim = ({ value }: TransformFnParams) =>
  typeof value === 'string' ? value.trim() : value;

/** Normaliza e-mail para evitar duplicatas por caixa/espaços. */
export const normalizeEmail = ({ value }: TransformFnParams) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Aceita booleanos JSON e também "true"/"false" vindos de formulários. */
export const toBoolean = ({ value }: TransformFnParams) => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};
