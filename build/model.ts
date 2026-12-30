// A piece of writing and the source material it refers to.
export type Complain = (message: string, where?: string) => void;
export interface Work {
  file: string;
  near: string;
  own: boolean;
  order: string;
  slug: string;
  text: string;
  title: string;
  aliases: string[];
  body: string;
  complain: Complain;
  date?: string;
  by?: string;
  density?: string;
  source?: string;
  files?: string;
  cover?: { src: string; shape: number };
  quotes?: Map<string, Quote>;
  apart?: boolean;
  leaked?: boolean;
}
export interface Source {
  name: string;
  text: string;
  lines: number;
  href: string;
}
export interface Quote {
  name: string;
  text: string;
  line: number;
}
export interface Memory {
  quotes: Map<string, Quote>;
  files?: Pick<Source, 'name' | 'text'>[];
}

export interface BuildReport {
  pieces: number;
  made: string[];
  wrote: string[];
  gone: string[];
  programs: { root: string; files: string }[];
}
export function report(): BuildReport {
  return { pieces: 0, made: [], wrote: [], gone: [], programs: [] };
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export function reason(error: unknown) {
  const detail = error instanceof Error && 'stderr' in error && error.stderr;
  return (typeof detail === 'string' || Buffer.isBuffer(detail) ? detail.toString() : message(error))
    .trim()
    .split('\n')[0];
}

// JSON at a file or subprocess boundary starts as unknown.
export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
