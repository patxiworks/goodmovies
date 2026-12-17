"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { displayName } from "@/lib/user";

/**
 * Add a movie to (or update / remove it from) the signed-in user's request
 * list. Works like Recommend, without a group or rating — just an optional note.
 * `onChange` reports whether the movie is now on the list.
 */
export function RequestForm({
  movieId,
  title,
  onChange
}: {
  movieId: number;
  title: string;
  onChange?: (requested: boolean) => void;
}) {
  const supabase = createClient();
  const [existing, setExisting] = useState(false);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<"idle" | "saving" | "added" | "removed">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("requests")
        .select("note")
        .eq("movie_id", movieId)
        .maybeSingle();
      if (data) {
        setExisting(true);
        setNote(data.note ?? "");
      }
      setLoading(false);
    })();
  }, [movieId, supabase]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setState("saving");
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      setState("idle");
      return setError("Your session expired — please sign in again.");
    }
    const { error } = await supabase.from("requests").upsert(
      {
        user_id: user.id,
        requester_name: displayName(user),
        movie_id: movieId,
        movie_title: title,
        note: note.trim() || null
      },
      { onConflict: "user_id,movie_id" }
    );
    if (error) {
      setState("idle");
      setError(error.message);
      return;
    }
    setExisting(true);
    setState("added");
    onChange?.(true);
  }

  async function remove() {
    setError(null);
    setState("saving");
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      setState("idle");
      return setError("Your session expired — please sign in again.");
    }
    const { error } = await supabase
      .from("requests")
      .delete()
      .eq("user_id", user.id)
      .eq("movie_id", movieId);
    if (error) {
      setState("idle");
      setError(error.message);
      return;
    }
    setExisting(false);
    setNote("");
    setState("removed");
    onChange?.(false);
  }

  if (loading) return <p className="mt-6 text-sm text-neutral-500">Loading your list…</p>;

  if (state === "added" || state === "removed") {
    return (
      <div className="mt-6 rounded-md bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
        {state === "added" ? "Saved to your request list." : "Removed from your request list."}{" "}
        <Link href="/requests" className="underline">
          View my requests
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="mt-6 space-y-4">
      <p className="rounded-md bg-neutral-100 px-3 py-2 text-sm dark:bg-neutral-800">
        Requesting: <strong>{title || `movie #${movieId}`}</strong>{" "}
        <span className="text-neutral-500">· {movieId}</span>
      </p>

      <div>
        <label className="mb-1 block text-sm font-medium">
          Note <span className="text-neutral-400">(optional)</span>
        </label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          className="w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
          placeholder="Anything the admin should know…"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex items-center justify-between gap-2">
        {existing ? (
          <button
            type="button"
            onClick={remove}
            disabled={state === "saving"}
            className="text-sm text-red-600 hover:underline disabled:opacity-60"
          >
            Remove from list
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={state === "saving"}
          className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {state === "saving" ? "Saving…" : existing ? "Update request" : "Add to request list"}
        </button>
      </div>
    </form>
  );
}
