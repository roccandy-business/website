"use client";

import { useState } from "react";

export function BirthdayField({ defaultValue = "" }: { defaultValue?: string | null }) {
  const [birthday, setBirthday] = useState(defaultValue ?? "");

  return (
    <label className="grid gap-1.5 text-sm font-medium text-zinc-700">
      <span>Birthday <span className="font-normal text-zinc-500">(optional)</span></span>
      <div className="flex items-center gap-2">
        <input
          type="date"
          name="birthday"
          value={birthday}
          onChange={(event) => setBirthday(event.target.value)}
          className="min-h-10 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base sm:text-sm"
        />
        {birthday ? (
          <button
            type="button"
            onClick={() => setBirthday("")}
            className="shrink-0 rounded border border-zinc-200 px-2 py-2 text-xs font-semibold text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
          >
            Clear
          </button>
        ) : null}
      </div>
    </label>
  );
}
