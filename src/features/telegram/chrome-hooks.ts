"use client";
import { useEffect, useRef } from "react";
import { useChromeStore, type MainActionSpec } from "./chrome-store";

let counter = 0;
const nextId = () => ++counter;

/** Registers a Back handler (Telegram BackButton, or the in-app back arrow outside Telegram). */
export function useBackHandler(fn: (() => void) | null) {
  const idRef = useRef(0);
  if (!idRef.current) idRef.current = nextId();
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const active = fn !== null;
  useEffect(() => {
    if (!active) return;
    const id = idRef.current;
    useChromeStore.getState().pushBack({ id, fn: () => fnRef.current?.() });
    return () => useChromeStore.getState().removeBack(id);
  }, [active]);
}

/** Registers the primary action: Telegram MainButton in Telegram, a bottom bar otherwise. */
export function useMainAction(spec: MainActionSpec | null) {
  const idRef = useRef(0);
  if (!idRef.current) idRef.current = nextId();
  const clickRef = useRef(spec?.onClick);
  clickRef.current = spec?.onClick;
  const text = spec?.text;
  const disabled = spec?.disabled;
  const loading = spec?.loading;
  const active = spec !== null;
  useEffect(() => {
    const id = idRef.current;
    if (!active || text === undefined) {
      useChromeStore.getState().removeMain(id);
      return;
    }
    useChromeStore.getState().setMain({ id, text, disabled, loading, onClick: () => clickRef.current?.() });
    return () => useChromeStore.getState().removeMain(id);
  }, [active, text, disabled, loading]);
}

export function useImmersive(on: boolean) {
  useEffect(() => {
    useChromeStore.getState().setImmersive(on);
    return () => useChromeStore.getState().setImmersive(false);
  }, [on]);
}
