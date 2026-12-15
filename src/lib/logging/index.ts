/**
 * Structured JSON logger.
 *
 * Emits one JSON object per line with a timestamp, level, message and redacted
 * context. Use `createLogger` to bind request/user context and child logger
 * scopes. Never pass raw PII or secrets: context is redacted defensively, but
 * callers should not rely on it as the only safeguard.
 */

import { tryGetServerEnv } from "@/config/env";

import { redact } from "./redact";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export type LogContext = Record<string, unknown>;

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(context: LogContext): Logger;
}

interface LoggerOptions {
  level?: LogLevel;
  baseContext?: LogContext;
  sink?: (line: string) => void;
}

function readEnvLevel(): LogLevel {
  if (typeof window !== "undefined") return "info";
  const raw = tryGetServerEnv()?.LOG_LEVEL ?? "info";
  return raw === "debug" || raw === "warn" || raw === "error" ? raw : "info";
}

function defaultSink(line: string): void {
  // One JSON object per line keeps logs machine-parseable.
  console.log(line);
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? readEnvLevel();
  const baseContext = options.baseContext ?? {};
  const sink =
    options.sink ??
    ((line: string) => {
      defaultSink(line);
    });

  function emit(entryLevel: LogLevel, message: string, context?: LogContext): void {
    if (LEVEL_ORDER[entryLevel] < LEVEL_ORDER[level]) return;

    const payload = {
      timestamp: new Date().toISOString(),
      level: entryLevel,
      message,
      ...(redact(baseContext) as Record<string, unknown>),
      ...(redact(context ?? {}) as Record<string, unknown>),
    };

    try {
      sink(JSON.stringify(payload));
    } catch {
      // Logging must never throw into request handling.
    }
  }

  return {
    debug: (message, context) => emit("debug", message, context),
    info: (message, context) => emit("info", message, context),
    warn: (message, context) => emit("warn", message, context),
    error: (message, context) => emit("error", message, context),
    child: (context) =>
      createLogger({
        level,
        baseContext: { ...baseContext, ...context },
        sink,
      }),
  };
}

export const logger = createLogger();
