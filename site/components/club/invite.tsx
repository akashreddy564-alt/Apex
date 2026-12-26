"use client";

import qrcode from "qrcode-generator";
import { useMemo, useState } from "react";

import { Button, Notice } from "@/components/account/ui";

type Kind = "join" | "outing";

export function inviteLink(code: string, kind: Kind = "join") {
  return `${window.location.origin}/${kind}/${code}`;
}

function QR({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { path: d, size: n };
  }, [text]);
  return (
    <svg aria-label="QR code for the link" className="size-44 bg-white" role="img" shapeRendering="crispEdges" viewBox={`-3 -3 ${size + 6} ${size + 6}`}>
      <path d={path} fill="#1c211e" />
    </svg>
  );
}

/** One link: copy it, hand it to the phone's share sheet, or show the code. For a club hike, `club` is its name. */
export function InviteLink({ code, club, kind = "join" }: { code: string; club: string; kind?: Kind }) {
  const [said, setSaid] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const link = inviteLink(code, kind);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setSaid("Copied");
      setTimeout(() => setSaid(null), 2000);
    } catch {
      setSaid("Press and hold the link to copy it");
    }
  }
  return (
    <div>
      <p className="break-all rounded-lg bg-white px-3.5 py-3 text-[15px] tabular-nums select-all">{link}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={copy}>{said === "Copied" ? "Copied" : "Copy link"}</Button>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <Button look="plain" onClick={() => void navigator.share({ title: kind === "outing" ? `Were you on ${club}?` : `Join ${club} on Apex`, url: link }).catch(() => undefined)}>
            Share
          </Button>
        )}
        <Button aria-expanded={qr} look="plain" onClick={() => setQr(!qr)}>
          {qr ? "Hide QR code" : "Show QR code"}
        </Button>
        <span aria-live="polite" className={said === "Copied" ? "sr-only" : "text-[14px] text-muted-ink"}>
          {said}
        </span>
      </div>
      {qr && (
        <div className="mt-4">
          <QR text={link} />
          <p className="mt-2 text-[14px] text-muted-ink">{kind === "outing" ? "Hold it up back at the cars. A phone’s camera opens it." : "Point a phone’s camera at it. Works for a trailhead sign or a slide."}</p>
        </div>
      )}
    </div>
  );
}

export function Confirm({ ask, yes, children, onYes }: { ask: string; yes: string; children: string; onYes: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <Button look="danger" onClick={() => setOpen(true)}>
        {children}
      </Button>
    );
  return (
    <div className="w-full">
      <Notice tone="bad">
        <p>{ask}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            busy={busy}
            look="danger"
            onClick={async () => {
              setBusy(true);
              await onYes();
              setBusy(false);
              setOpen(false);
            }}
          >
            {yes}
          </Button>
          <Button autoFocus disabled={busy} look="plain" onClick={() => setOpen(false)}>
            Keep it
          </Button>
        </div>
      </Notice>
    </div>
  );
}
