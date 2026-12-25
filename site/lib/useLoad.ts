"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { plain } from "./supabase";

/** Loads something and keeps the last answer on screen while a new one is on its way. */
export function useLoad<T>(key: string | null, load: () => Promise<T>) {
  const [got, setGot] = useState<{ key: string; data?: T; error?: string } | null>(null);
  const [tries, setTries] = useState(0);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    if (key === null) return;
    let live = true;
    latest.current().then(
      (data) => live && setGot({ key, data }),
      (error) => live && setGot((was) => ({ key, data: was?.key === key ? was.data : undefined, error: plain(error) })),
    );
    return () => {
      live = false;
    };
  }, [key, tries]);
  const reload = useCallback(() => setTries((n) => n + 1), []);
  return { data: got?.data, error: got?.key === key ? got?.error : undefined, stale: got !== null && got.key !== key, loading: key !== null && got === null, reload };
}
