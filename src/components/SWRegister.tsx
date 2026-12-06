"use client";

import { useEffect } from "react";

export function SWRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const swUrl = `${basePath}/sw.js`;
      navigator.serviceWorker
        .register(swUrl, { scope: basePath + "/" })
        .then((reg) => {
          if (reg) console.log("SW registered:", reg.scope);
        })
        .catch((err) => console.error("SW registration failed:", err));
    }
  }, []);

  return null;
}