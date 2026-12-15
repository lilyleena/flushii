"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Editor } from "@/features/editor/components/Editor";
import { filledCount } from "@/features/editor/model/defaults";
import { useBoothStore, type FlowStep } from "@/features/editor/store/booth-store";
import { useBackHandler, useImmersive, useMainAction } from "@/features/telegram/chrome-hooks";
import { cn } from "@/lib/utils";
import { useMeStore } from "@/services/me-store";
import { ExportStep } from "./ExportStep";
import { GroupSetupStep } from "./GroupSetupStep";
import { ModeStep } from "./ModeStep";
import { PhotosStep } from "./PhotosStep";
import { TemplateStep } from "./TemplateStep";
import { usePhotoIntake } from "./usePhotoIntake";

const SOLO: FlowStep[] = ["mode", "template", "photos", "style", "export"];
const GROUP: FlowStep[] = ["mode", "template", "group"];
const LABEL: Record<FlowStep, string> = { mode: "Mode", template: "Template", photos: "Photos", group: "Booth", style: "Style", export: "Export" };

export function CreateFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const step = useBoothStore((s) => s.step);
  const mode = useBoothStore((s) => s.mode);
  const comp = useBoothStore((s) => s.composition);
  const setStep = useBoothStore((s) => s.setStep);
  const setMode = useBoothStore((s) => s.setMode);
  const applyTemplate = useBoothStore((s) => s.applyTemplate);
  const reset = useBoothStore((s) => s.reset);
  const select = useBoothStore((s) => s.select);
  const prefs = useMeStore((s) => s.prefs);
  const intake = usePhotoIntake();

  // deep links: /create?mode=group&template=valentine
  const modeParam = params.get("mode");
  const templateParam = params.get("template");
  useEffect(() => {
    if (templateParam) applyTemplate(templateParam);
    if (modeParam === "group" || modeParam === "solo") {
      setMode(modeParam);
      setStep("template");
    } else if (templateParam) setStep("mode");
    if (modeParam || templateParam) router.replace("/create");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // user defaults for new compositions
  useEffect(() => {
    if (step === "template" || step === "mode") useBoothStore.getState().applyPrefs({ defaultFilter: prefs.defaultFilter, defaultCaption: prefs.defaultCaption, showDate: prefs.showDate });
  }, [step, prefs.defaultFilter, prefs.defaultCaption, prefs.showDate]);

  const steps = mode === "group" && (step === "mode" || step === "template" || step === "group") ? GROUP : SOLO;
  const idx = steps.indexOf(step);
  const total = comp.slots.length;
  const filled = filledCount(comp);

  const goBack = step === "mode" ? null : () => setStep(steps[Math.max(0, idx - 1)] ?? "mode");
  useBackHandler(goBack);
  useImmersive(step !== "mode");

  const main =
    step === "template" ? { text: "Continue", onClick: () => setStep(mode === "group" ? "group" : "photos") }
    : step === "photos" ? { text: filled < total ? `Add ${total - filled} more photo${total - filled > 1 ? "s" : ""}` : "Customize", onClick: () => { select(null); setStep("style"); }, disabled: filled < total }
    : step === "style" ? { text: "Preview & export", onClick: () => { select(null); setStep("export"); } }
    : null;
  useMainAction(main);

  function startOver() {
    reset();
  }

  return (
    <div className={cn("flex min-h-full flex-col", step === "style" && "h-full")}>
      {step !== "mode" && (
        <ol className="mb-2 flex shrink-0 items-center justify-center gap-1" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} aria-current={s === step ? "step" : undefined} className="flex items-center gap-1.5">
              <span className={cn("whitespace-nowrap rounded-full border-2 border-ink px-2 py-0.5 font-pixel text-[10px] leading-4", i < idx ? "bg-lavender" : i === idx ? "bg-pink" : "bg-card text-muted")}>
                {LABEL[s]}
              </span>
              {i < steps.length - 1 && <span className="h-0.5 w-1 bg-line" aria-hidden />}
            </li>
          ))}
        </ol>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.16 }}
          className={cn("min-h-0 flex-1", step === "style" ? "h-full" : "pb-6")}
        >
          {step === "mode" && <ModeStep onPick={(m) => { setMode(m); setStep("template"); }} />}
          {step === "template" && <TemplateStep />}
          {step === "photos" && <PhotosStep onOpenSlot={intake.open} onSequence={intake.openSequence} onUploadAll={intake.openUploadAll} />}
          {step === "group" && <GroupSetupStep onOpenOwnSlot={intake.open} />}
          {step === "style" && <Editor onReplacePhoto={intake.open} />}
          {step === "export" && <ExportStep onCreateAnother={startOver} />}
        </motion.div>
      </AnimatePresence>
      {intake.node}
    </div>
  );
}
