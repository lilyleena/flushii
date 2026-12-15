"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Segmented, Switch } from "@/components/ui/Controls";
import { toast } from "@/components/ui/Toast";
import { FitBox } from "@/features/editor/components/FitBox";
import { StripCanvas } from "@/features/editor/components/StripCanvas";
import { computeLayout } from "@/features/editor/model/layout";
import { importImage } from "@/features/editor/assets";
import { bakeSlotBlob } from "@/features/editor/render/bake";
import { useMemoryPhotos } from "@/features/group/memory-photos";
import { useBoothStore } from "@/features/editor/store/booth-store";
import { useMainAction } from "@/features/telegram/chrome-hooks";
import { haptic } from "@/features/telegram/haptics";
import { sessionFormSchema, type SessionFormValues } from "@/lib/schemas";
import { sessionsApi } from "@/services/api";
import { errorMessage } from "@/services/http";

export function GroupSetupStep({ onOpenOwnSlot }: { onOpenOwnSlot: (i: number) => void }) {
  const router = useRouter();
  const comp = useBoothStore((s) => s.composition);
  const assets = useBoothStore((s) => s.assets);
  const themeId = useBoothStore((s) => s.themeId);
  const draft = useBoothStore((s) => s.group);
  const setGroup = useBoothStore((s) => s.setGroup);
  const reset = useBoothStore((s) => s.reset);
  const [busy, setBusy] = useState(false);
  const layout = computeLayout(comp.layout, comp.style.spacing);
  const own = comp.slots[0];

  const form = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    defaultValues: { title: draft.title, description: draft.description, allowEdits: draft.allowEdits, expiresIn: draft.expiresIn },
    mode: "onTouched",
  });
  const { register, handleSubmit, control, formState: { errors } } = form;

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setGroup(values);
    try {
      const session = await sessionsApi.create({ ...values, themeId, layout: comp.layout });
      let photoFailed = false;
      if (own?.assetId) {
        try {
          const blob = await bakeSlotBlob(own.assetId, own.adjust, comp.layout.aspect);
          // the photo stays in this browser's memory; the server only learns "slot 0 is done"
          const { asset, blob: held } = await importImage(blob, { maxEdge: 1800 });
          useMemoryPhotos.getState().hold(session.token, 0, { blob: held, asset });
          await sessionsApi.reserve(session.token, 0);
          await sessionsApi.complete(session.token, 0);
        } catch {
          photoFailed = true;
        }
      }
      haptic.notify("success");
      if (photoFailed) toast.error("Booth created, but we couldn't add your photo. You can add it inside.");
      reset();
      router.push(`/group/${session.token}`);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  });

  useMainAction({ text: "Create booth & get invite link", onClick: () => void submit(), loading: busy });

  const field = "chunky-sm w-full rounded-2xl bg-card px-4 outline-none focus:ring-4 focus:ring-lavender";
  return (
    <form id="group-form" onSubmit={submit} className="space-y-5 pt-1" data-testid="step-group" noValidate>
      <div>
        <h2 className="font-display text-3xl font-bold leading-tight">Set up your booth</h2>
        <p className="mt-1 text-muted">Add your photo, then share the link so friends can fill the other {comp.slots.length - 1} slots.</p>
        <p className="mt-2 rounded-2xl bg-baby-blue/60 p-3 text-sm text-plum" data-testid="privacy-note">Photos are never stored on a server. They travel straight from your friends to this device, so keep Flushii open while they join.</p>
      </div>

      <div className="chunky rounded-3xl bg-tint p-3">
        <div className="h-[30dvh] min-h-[200px]">
          <FitBox aspect={layout.width / layout.height}>
            <StripCanvas composition={comp} assets={assets} placeholders testId="group-preview">
              <button
                type="button"
                aria-label="Add your photo"
                data-testid="slot-0"
                onClick={() => onOpenOwnSlot(0)}
                className="absolute rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-lavender"
                style={{ left: `${(layout.slotRects[0].x / layout.width) * 100}%`, top: `${(layout.slotRects[0].y / layout.height) * 100}%`, width: `${(layout.slotRects[0].w / layout.width) * 100}%`, height: `${(layout.slotRects[0].h / layout.height) * 100}%` }}
              />
            </StripCanvas>
          </FitBox>
        </div>
        <Button type="button" block variant="lavender" className="mt-3" onClick={() => onOpenOwnSlot(0)} data-testid="add-own-photo">
          <ImagePlus className="h-5 w-5" />{own?.assetId ? "Change my photo" : "Add my photo (slot 1)"}
        </Button>
      </div>

      <label className="block">
        <span className="mb-1 block font-bold">Booth title</span>
        <input {...register("title")} placeholder="Besties night out" maxLength={60} className={`${field} h-12`} data-testid="group-title" aria-invalid={!!errors.title} aria-describedby="title-err" />
        {errors.title && <span id="title-err" role="alert" className="mt-1 block text-sm font-semibold text-[#c0344a]">{errors.title.message}</span>}
      </label>
      <label className="block">
        <span className="mb-1 block font-bold">Description <span className="font-normal text-muted">(optional)</span></span>
        <textarea {...register("description")} rows={2} maxLength={200} placeholder="Add your best pose!" className={`${field} resize-none py-3`} data-testid="group-description" />
        {errors.description && <span role="alert" className="mt-1 block text-sm font-semibold text-[#c0344a]">{errors.description.message}</span>}
      </label>

      <Controller control={control} name="allowEdits" render={({ field: f }) => (
        <div className="chunky-sm rounded-2xl bg-card px-4">
          <Switch checked={f.value} onChange={f.onChange} label="Friends can change their photo" description="Let people retake after submitting" />
        </div>
      )} />
      <div>
        <span className="mb-1 block font-bold">Booth closes</span>
        <Controller control={control} name="expiresIn" render={({ field: f }) => (
          <Segmented label="Expiry" value={f.value} onChange={f.onChange} options={[{ value: "never", label: "Never" }, { value: "1h", label: "1 hour" }, { value: "24h", label: "24 hours" }, { value: "7d", label: "7 days" }]} />
        )} />
      </div>
      <Button type="submit" size="lg" block loading={busy} data-testid="create-group" className="hidden">Create booth</Button>
    </form>
  );
}
