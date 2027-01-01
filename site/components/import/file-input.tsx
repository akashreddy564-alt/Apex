"use client";

import { useEffect, useRef } from "react";

import { ACCEPT } from "@/lib/import/reader";

/** A file picker that also notices files chosen while the page was still starting up, as on a slow phone. */
export function FileInput({ multiple = false, disabled, onFiles }: { multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const take = () => {
    const files = [...(input.current?.files ?? [])];
    if (input.current) input.current.value = "";
    if (files.length) onFiles(files);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for what was chosen before this ran
  useEffect(take, []);
  return <input accept={ACCEPT} className="sr-only" disabled={disabled} multiple={multiple} onChange={take} ref={input} type="file" />;
}
