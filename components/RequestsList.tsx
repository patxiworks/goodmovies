"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { MovieRequest } from "@/lib/types";
import { TrashButton } from "./TrashButton";

/** The signed-in user's request list, with movie IDs and a remove action. */
export function RequestsList() {
  const supabase = createClient();
  const [items, setItems] = useState<MovieRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) return setLoading(false);
      // Filter to the user's own rows: admins can read everyone's via RLS.
      const { data } = await supabase
        .from("requests")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      setItems((data ?? []) as MovieRequest[]);
      setLoading(false);
    })();
  }, [supabase]);

  async function remove(id: string) {
    const { error } = await supabase.from("requests").delete().eq("id", id);
    if (!error) setItems((xs) => xs.filter((x) => x.id !== id));
  }

  if (loading) return <p className="text-sm text-neutral-500">Loading your requests…</p>;

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
        Your request list is empty. Open a movie and choose <strong>Request</strong> to add it.{" "}
        <Link href="/" className="text-brand hover:underline">
          Browse movies
        </Link>
      </p>
    );
  }

  return (
    <>
      <p className="mb-3 text-sm text-neutral-500">
        {items.length} movie{items.length === 1 ? "" : "s"} on your list
      </p>
      <ul className="space-y-3">
        {items.map((r) => (
          <li
            key={r.id}
            className="rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
          >
            <div className="flex items-start justify-between gap-3">
              <Link href={`/movie/${r.movie_id}`} className="font-semibold hover:text-brand">
                {r.movie_title ?? `Movie #${r.movie_id}`}
              </Link>
              <span className="flex shrink-0 items-center gap-1.5">
                {r.status === "fulfilled" && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    ✓ Fulfilled
                  </span>
                )}
                <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-mono text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                  {r.movie_id}
                </span>
              </span>
            </div>
            {r.note && (
              <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">{r.note}</p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-neutral-400">
                Added {new Date(r.created_at).toLocaleDateString()}
              </p>
              <TrashButton
                onClick={() => remove(r.id)}
                label={`Remove “${r.movie_title ?? r.movie_id}” from my requests`}
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
