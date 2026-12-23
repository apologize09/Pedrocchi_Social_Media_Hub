import type { FastifyReply } from 'fastify'
import { ZodError } from 'zod'

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
  }
}

export function ok<T>(data: T) {
  return { ok: true as const, data }
}

export function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof ApiError) {
    return reply.status(error.statusCode).send({
      ok: false,
      error: { code: error.code, message: error.message, details: error.details },
    })
  }
  if (error instanceof ZodError) {
    return reply.status(400).send({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: error.issues,
      },
    })
  }
  const message = error instanceof Error ? error.message : 'Internal server error'
  return reply.status(500).send({
    ok: false,
    error: { code: 'INTERNAL_ERROR', message },
  })
}
