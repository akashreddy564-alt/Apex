"use client";

import { useEffect, useState } from "react";

import { Peak } from "@/components/landing/icons";
import { disagreement, Standings } from "@/components/georgia/Standings";
import { APP_STORE_URL } from "@/lib/appStore";
import { HIKE } from "@/lib/georgia";
import type { Results } from "@/lib/georgiaApi";
import { drawPoster } from "@/lib/georgiaPoster";
import { encodeList } from "@/lib/georgiaRank";

const PAGE = "https://hikeapex.com/georgia";

/** Your list as the picture you'd post, then everyone's, then a way to keep it. */
export function YourList({
  ranked,
  rest,
  results,
  shared,
  token,
  onChange,
}: {
  ranked: string[];
  rest: string[];
  results: Results | null;
  /** Opened from someone's link, so it isn't called yours. */
  shared: boolean;
  /** Empty when this list wasn't made in this browser. */
  token: string;
  onChange: () => void;
}) {
  // Drawn before anyone taps Share: phones only open the share sheet straight from a tap.
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const key = ranked.join(".");

  useEffect(() => {
    let live = true;
    let url: string | null = null;
    void drawPoster(key.split("."))
      .catch(() => null)
      .then((blob) => {
        if (!live) return;
        if (!blob) {
          setFailed(true);
          return;
        }
        url = URL.createObjectURL(blob);
        setPicture({ url, file: new File([blob], "my-georgia-hikes.png", { type: "image/png" }) });
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key]);

  const names = ranked.slice(0, 5).map((slug) => HIKE.get(slug)!.name);
  const canShare = picture !== null && typeof navigator !== "undefined" && navigator.canShare?.({ files: [picture.file] }) === true;

  const share = async () => {
    if (!picture) return;
    if (canShare) {
      await navigator.share({ files: [picture.file] }).catch(() => undefined);
      return;
    }
    const a = document.createElement("a");
    a.href = picture.url;
    a.download = picture.file.name;
    a.click();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PAGE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", PAGE);
    }
  };

  const line = shared ? null : disagreement(ranked, results);
  const open = `apex://georgia?l=${encodeList(ranked, rest)}${token && !shared ? `&t=${token}` : ""}`;

  return (
    <div>
      <h1 className="font-display font-extrabold text-[clamp(2rem,9vw,3rem)] leading-[1] tracking-[-0.035em]">{shared ? "Agree with this list?" : "Settled."}</h1>
      <p className="mt-2 text-[1.06rem] text-muted-ink">
        {shared ? `${names[0]} came out on top.` : `${names[0]} is your best hike in Georgia.`}
        {line ? ` ${line}` : ""}
      </p>

      <div className="mx-auto mt-5 w-full max-w-[18.5rem] overflow-hidden rounded-3xl border border-line bg-raised" style={{ aspectRatio: "1080 / 1920" }}>
        {picture ? (
          // A blob made on this page: next/image has nothing to optimise.
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={`${shared ? "The" : "Your"} ranked list: ${names.map((name, i) => `${i + 1}, ${name}`).join("; ")}.`} className="block h-full w-full" src={picture.url} />
        ) : failed ? (
          <ol className="flex h-full flex-col justify-center gap-4 p-6 font-display font-bold text-[1.2rem]">
            {names.map((name, i) => (
              <li key={name}>
                <span className="mr-3 text-climb">{i + 1}</span>
                {name}
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {rest.length > 0 ? (
        <p className="mx-auto mt-3 max-w-[18.5rem] text-center text-[13px] text-muted-ink">
          Also done: {rest.map((slug) => HIKE.get(slug)!.name).join(", ")}
        </p>
      ) : null}

      {shared ? (
        <button className="press mt-5 flex h-14 w-full items-center justify-center rounded-full bg-ink font-semibold text-[17px] text-paper" onClick={onChange} type="button">
          Rank mine
        </button>
      ) : null}
      <div className={`mt-5 flex-col gap-3 ${shared ? "hidden" : "flex"}`}>
        <button
          className="press flex h-14 items-center justify-center rounded-full bg-ink font-semibold text-[17px] text-paper disabled:opacity-50"
          disabled={!picture}
          onClick={() => void share()}
          type="button"
        >
          {picture && !canShare ? "Save picture" : "Share my list"}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button aria-live="polite" className="press h-12 rounded-full bg-raised font-semibold text-[15px]" onClick={() => void copy()} type="button">
            {copied ? "Copied" : "Copy link"}
          </button>
          <button className="press h-12 rounded-full bg-raised font-semibold text-[15px]" onClick={onChange} type="button">
            Change hikes
          </button>
        </div>
        <p className="text-center text-[13px] text-muted-ink">Or press and hold the picture to save it.</p>
      </div>

      <section aria-labelledby="everyone" className="mt-12">
        <h2 className="font-display font-extrabold text-[1.7rem] tracking-[-0.03em]" id="everyone">
          Georgia’s ranking
        </h2>
        <Standings mine={shared ? [] : ranked} results={results} />
      </section>

      <section aria-labelledby="keep" className="mt-12 rounded-3xl bg-ink px-5 py-7 text-paper">
        <h2 className="font-display font-extrabold text-[1.7rem] leading-[1.05] tracking-[-0.03em]" id="keep">
          {shared ? "Is this your list?" : "Keep your list going."}
        </h2>
        <p className="mt-3 max-w-[36ch] text-[1rem] text-paper/75 leading-relaxed">
          Apex starts you with these {ranked.length + rest.length} hikes, then ranks every new one against them. Free on iPhone.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <a className="press flex h-14 items-center justify-center rounded-full bg-paper font-semibold text-[17px] text-ink" href={APP_STORE_URL}>
            Get Apex
          </a>
          <a className="press flex h-14 items-center justify-center gap-2 rounded-full border border-paper/30 font-semibold text-[17px]" href={open}>
            <Peak className="size-5" /> {shared ? "Open this list in Apex" : "Open my list in Apex"}
          </a>
        </div>
        <p className="mt-4 text-[14px] text-paper/70 leading-relaxed">New to Apex? Get it, come back to this page, and tap Open {shared ? "this" : "my"} list.</p>
      </section>
    </div>
  );
}
