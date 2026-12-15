"use client";
import { Camera, Image as ImageIcon, Shield, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { useMemoryGallery } from "@/features/gallery/memory-gallery";
import { useMemoryPhotos } from "@/features/group/memory-photos";
import { Button } from "@/components/ui/Button";
import { Avatar, Chip, Segmented, Switch } from "@/components/ui/Controls";
import { PixelIcon } from "@/components/ui/Pixel";
import { ConfirmDialog } from "@/components/ui/Sheet";
import { toast } from "@/components/ui/Toast";
import { FILTERS } from "@/features/editor/render/filters";
import { useTelegram } from "@/features/telegram/TelegramProvider";
import type { Preferences } from "@/lib/types";
import { meApi } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useMeStore } from "@/services/me-store";

const Card = ({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) => (
  <section className="chunky-sm rounded-3xl bg-card p-4">
    <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold">{icon}{title}</h3>
    {children}
  </section>
);

export function ProfilePage() {
  const { me, prefs, updatePrefs, load } = useMeStore();
  const { mode, user: tgUser } = useTelegram();
  const keptCount = useMemoryGallery((s) => s.items.length);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState<string | null>(null);

  const set = async (patch: Partial<Preferences>) => {
    try { await updatePrefs(patch); } catch (e) { toast.error(errorMessage(e, "Couldn't save that setting.")); }
  };

  const name = me ? [me.user.firstName, me.user.lastName].filter(Boolean).join(" ") : tgUser?.first_name ?? "…";
  const username = me?.user.username ?? tgUser?.username;

  return (
    <div className="space-y-4 pb-8 pt-1" data-testid="profile">
      <section className="chunky flex items-center gap-4 rounded-3xl bg-soft-pink p-4 text-plum">
        <Avatar name={name} src={me?.user.photoUrl ?? tgUser?.photo_url} size={72} />
        <div className="min-w-0">
          <h2 className="truncate font-display text-2xl font-bold" data-testid="profile-name">{name}</h2>
          <p className="truncate text-plum/70" data-testid="profile-username">{username ? `@${username}` : "No username set"}</p>
          <p className="mt-1 font-pixel text-[11px] uppercase text-plum/60">{mode === "telegram" ? "Signed in with Telegram" : "Development mock identity"}</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3" data-testid="profile-stats">
        <div className="chunky-sm rounded-2xl bg-baby-blue p-4 text-plum">
          <ImageIcon className="mb-1 h-5 w-5" />
          <div className="font-display text-3xl font-bold" data-testid="stat-strips">{keptCount}</div>
          <div className="text-sm font-semibold">Strips this session</div>
        </div>
        <div className="chunky-sm rounded-2xl bg-lavender p-4 text-plum">
          <Users className="mb-1 h-5 w-5" />
          <div className="font-display text-3xl font-bold" data-testid="stat-groups">{me?.stats.groupSessions ?? 0}</div>
          <div className="text-sm font-semibold">Group sessions</div>
        </div>
      </div>

      <Card title="Photo preferences" icon={<Camera className="h-5 w-5" />}>
        <div className="space-y-4">
          <div>
            <span className="mb-1 block text-sm font-bold">Default filter</span>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Default filter">
              {FILTERS.map((f) => <Chip key={f.id} active={prefs.defaultFilter === f.id} onClick={() => set({ defaultFilter: f.id })} role="radio" aria-checked={prefs.defaultFilter === f.id}>{f.label}</Chip>)}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm font-bold">Camera countdown</span>
            <Segmented<number> label="Countdown" value={prefs.defaultTimer} onChange={(v) => set({ defaultTimer: v as Preferences["defaultTimer"] })} options={[{ value: 0, label: "Off" }, { value: 3, label: "3s" }, { value: 5, label: "5s" }, { value: 10, label: "10s" }]} />
          </div>
          <div>
            <span className="mb-1 block text-sm font-bold">Export format</span>
            <Segmented label="Default export type" value={prefs.exportType} onChange={(v) => set({ exportType: v })} options={[{ value: "png", label: "PNG" }, { value: "jpeg", label: "JPEG" }]} />
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Default caption</span>
            <input
              aria-label="Default caption"
              data-testid="pref-caption"
              value={caption ?? prefs.defaultCaption}
              maxLength={40}
              onChange={(e) => setCaption(e.target.value)}
              onBlur={() => { if (caption !== null && caption !== prefs.defaultCaption) void set({ defaultCaption: caption }); setCaption(null); }}
              className="chunky-sm h-12 w-full rounded-2xl bg-card px-4 outline-none focus:ring-4 focus:ring-lavender"
            />
          </label>
          <div className="divide-y divide-line">
            <Switch checked={prefs.mirrorFront} onChange={(v) => set({ mirrorFront: v })} label="Mirror selfies" description="Front camera photos look like your reflection" />
            <Switch checked={prefs.showDate} onChange={(v) => set({ showDate: v })} label="Date label on new strips" />
            <Switch checked={prefs.haptics} onChange={(v) => set({ haptics: v })} label="Haptic feedback" description="Tiny buzzes when you tap and snap" />
          </div>
        </div>
      </Card>

      <Card title="Privacy" icon={<Shield className="h-5 w-5" />}>
        <p className="mb-1 text-sm text-muted">Choose what friends see in booths you join. Hosts are always shown by name.</p>
        <div className="divide-y divide-line">
          <Switch checked={prefs.showNameInGroups} onChange={(v) => set({ showNameInGroups: v })} label="Show my name" description="Otherwise you appear as “A friend”" />
          <Switch checked={prefs.showAvatarInGroups} onChange={(v) => set({ showAvatarInGroups: v })} label="Show my profile photo" />
        </div>
      </Card>

      <Card title="Account">
        <p className="text-sm text-muted">You&apos;re signed in with your Telegram identity, so there&apos;s nothing else to set up. Flushii only receives your name, username and profile photo, and never stores your photos.</p>
        <Button variant="danger" block className="mt-3" onClick={() => setConfirm(true)} data-testid="delete-data"><Trash2 className="h-4 w-4" />Delete my Flushii data</Button>
      </Card>

      <Card title="About Flushii" icon={<PixelIcon name="camera" size={22} />}>
        <p className="text-muted">Little moments, big memories. A cozy social photobooth that lives inside Telegram. Snap, decorate, invite friends and share.</p>
        <p className="mt-2 font-pixel text-[12px] text-muted">v1.0 · made with hearts &amp; pixels</p>
      </Card>

      <ConfirmDialog
        open={confirm}
        title="Delete all your data?"
        message="Booths you created and your spot in friends' booths will be removed, and the strips kept in this tab will be cleared. We never store your photos. This can't be undone."
        confirmLabel="Delete everything"
        loading={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true);
          try { await meApi.deleteAll(); useMemoryGallery.getState().clear(); useMemoryPhotos.getState().clear(); await load(); toast.success("All your data was deleted."); }
          catch (e) { toast.error(errorMessage(e)); }
          finally { setBusy(false); setConfirm(false); }
        }}
      />
    </div>
  );
}
