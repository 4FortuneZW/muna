import { z } from 'zod';

export const TvAlertSchema = z.object({
  symbol: z.string().min(1).max(20).regex(/^[A-Z0-9:/]+$/).optional(),
  interval: z.string().min(1).max(10).optional(),
  price: z.number().positive().optional(),
  message: z.string().max(500).optional(),
  direction: z.enum(['long', 'short']).optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export const TvChartUpdateSchema = z.object({
  symbol: z.string().min(1),
  interval: z.string().min(1),
  at: z.string().datetime().optional(),
});

export function validateTvAlert(payload) {
  return TvAlertSchema.parse(payload);
}

export function validateTvChartUpdate(payload) {
  return TvChartUpdateSchema.parse(payload);
}
