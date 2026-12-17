import { RequestsList } from "@/components/RequestsList";
import { MemberGate } from "@/components/MemberGate";

// Per-user page — never statically prerendered.
export const dynamic = "force-dynamic";

export default function RequestsPage() {
  return (
    <MemberGate>
      <div className="mx-auto max-w-2xl">
        <h1 className="mt-3 text-2xl font-bold tracking-tight">Requests</h1>
        <p className="text-sm text-neutral-500">
          Your list of movies to request. Admins can see this list.
        </p>
        <div className="mt-6">
          <RequestsList />
        </div>
      </div>
    </MemberGate>
  );
}
