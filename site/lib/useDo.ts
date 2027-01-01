"use client";

import { useState } from "react";

import { act, ask } from "@/app/(clubs)/actions";

import type { Answer, Ask, Do } from "./club";
import { plain } from "./plain";

/** Whoever was signed in isn't any more: start the page again, which asks them to sign in. */
function read<T>(answer: Answer<unknown>): Answer<T> {
  if (!answer.ok && answer.out) window.location.reload();
  return answer as Answer<T>;
}

export async function askFor<T>(name: Ask, args: Record<string, unknown>): Promise<Answer<T>> {
  try {
    return read<T>(await ask(name, args));
  } catch (e) {
    return { ok: false, message: plain(e) };
  }
}

/**
 * One change at a time, with what went wrong in words. Nothing waits for a
 * connection to come back: a change that didn't arrive is said to have failed.
 */
export function useDo() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run<T = unknown>(name: Do, args: Record<string, unknown>, key: string = name): Promise<Answer<T>> {
    setBusy(key);
    setError(null);
    let answer: Answer<T>;
    try {
      answer = read<T>(await act(name, args));
    } catch (e) {
      answer = { ok: false, message: plain(e) };
    }
    if (!answer.ok) setError(answer.message);
    setBusy(null);
    return answer;
  }
  return { run, busy, error, setError };
}
