"use client";
import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Button, buttonStyles } from "@/components/ui/Button";
import { EmptyState, Loader, PixelIcon } from "@/components/ui/Pixel";
import { timeAgo } from "@/lib/utils";
import { sessionsApi } from "@/services/api";
import { useAsync } from "@/services/hooks";
import { errorMessage } from "@/services/http";

const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: "Open", tone: "bg-baby-blue" },
  complete: { label: "Complete", tone: "bg-lavender" },
  closed: { label: "Closed", tone: "bg-line" },
  expired: { label: "Expired", tone: "bg-line" },
};

export function GroupHome() {
  const { data, error, loading, reload } = useAsync(() => sessionsApi.list(), []);
  return (
    <div className="space-y-4 pb-6 pt-1" data-testid="group-home">
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">Booths with friends</h2>
        <p className="mt-1 text-muted">Start a shared strip and send an invite link.</p>
      </div>
      <Link href="/create?mode=group" data-testid="new-group-booth" className={buttonStyles({ size: "lg", block: true })}><Plus className="h-5 w-5" />New group booth</Link>

      {loading && !data ? <Loader label="Finding your booths" /> : error ? (
        <EmptyState icon="cloud" title="Couldn't load your booths" body={errorMessage(error)} action={<Button onClick={() => reload()}>Try again</Button>} />
      ) : data && data.length === 0 ? (
        <EmptyState icon="bunny" title="No shared booths yet" body="Create one and invite your friends to fill the empty slots." />
      ) : (
        <ul className="space-y-3" data-testid="session-list">
          {data?.map((s) => (
            <li key={s.token}>
              <Link href={`/group/${s.token}`} data-testid="session-item" className="chunky-sm flex items-center gap-3 rounded-2xl bg-card p-4 transition-transform active:translate-y-[2px]">
                <PixelIcon name={s.status === "complete" ? "star-yellow" : "camera"} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-lg font-semibold">{s.title}</div>
                  <div className="text-sm text-muted">{s.progress.done}/{s.progress.total} photos · {s.role === "creator" ? "you host" : "you joined"} · {timeAgo(s.createdAt)}</div>
                </div>
                <span className={`rounded-full border-2 border-ink px-2 py-0.5 font-pixel text-[11px] ${STATUS[s.status].tone}`}>{STATUS[s.status].label}</span>
                <ChevronRight className="h-5 w-5 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
