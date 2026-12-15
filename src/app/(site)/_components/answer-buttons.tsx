'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** The three answers, with the number each is stored as. */
const CHOICES = [
  { value: 'want', label: 'Want', stored: 2 },
  { value: 'maybe', label: 'Maybe', stored: 1 },
  { value: 'skip', label: 'Skip', stored: 0 },
] as const;

/**
 * The owner's Want, Maybe and Skip buttons on a card. Pressing the chosen one
 * again takes the answer back.
 */
export function AnswerButtons({
  imdbId,
  answer,
}: Readonly<{ imdbId: string; answer: number | undefined }>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async (value: string, chosen: boolean): Promise<void> => {
    setBusy(true);
    setFailed(false);
    const response = await fetch(`/api/movies/${imdbId}/answer`, {
      method: chosen ? 'DELETE' : 'PUT',
      ...(chosen
        ? {}
        : {
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ value }),
          }),
    }).catch(() => undefined);
    setBusy(false);
    if (!response?.ok) {
      setFailed(true);
      return;
    }
    router.refresh();
  };

  return (
    <div className="absolute top-[9px] left-[9px] z-20 flex gap-[4px]">
      {CHOICES.map(({ value, label, stored }) => (
        <button
          key={value}
          type="button"
          disabled={busy}
          aria-pressed={answer === stored}
          onClick={() => {
            send(value, answer === stored).catch(() => setFailed(true));
          }}
          className="rounded-[6px] border border-white/20 bg-[rgba(9,9,11,0.7)] px-[7px] py-[3px] font-mono text-[10px] font-semibold text-[#f3f3f6] aria-pressed:bg-[#f3f3f6] aria-pressed:text-[#09090b]"
        >
          {label}
        </button>
      ))}
      {failed ? (
        <span role="alert" className="text-[10px] text-[#fca5a5]">
          Not saved
        </span>
      ) : null}
    </div>
  );
}
