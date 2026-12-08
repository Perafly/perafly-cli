"use client";
import {
  connectStudio
} from "./chunk-WDHS5OWN.js";

// src/react.ts
import { useEffect } from "react";
function PeraflyBridge({ studioOrigin }) {
  const origins = Array.isArray(studioOrigin) ? studioOrigin.join(" ") : studioOrigin;
  useEffect(() => connectStudio({ studioOrigin: origins?.split(" ") }), [origins]);
  return null;
}
export {
  PeraflyBridge
};
