import { z } from 'zod';

export const loginEmailSchema = z.string()
  .trim()
  .min(1, 'Digite seu e-mail.')
  .pipe(z.email('Digite um e-mail válido.'));
