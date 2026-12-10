"use client";

import { useSyncExternalStore } from "react";
import type { EditorState } from "../core/state";
import type { EditorStore } from "./bridge";

/**
 * Deponun bir parçasına abone olur: yalnız o parça değişince yeniden çizer. `select` durumdan bir alan döndürmelidir
 * (`(state) => state.doc`); her çağrıda yeni nesne kuran bir seçici sonsuz çizime yol açar.
 */
export const useStore = <T,>(store: EditorStore, select: (state: EditorState) => T): T =>
  useSyncExternalStore(
    store.subscribe,
    () => select(store.getState()),
    () => select(store.getState()),
  );
