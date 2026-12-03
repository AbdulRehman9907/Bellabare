"use client";

import { useEffect } from "react";

/** React empties a form after every send. A form marked data-keep (its answer was an error) holds on to what was typed. */
export function KeepTyped() {
  useEffect(() => {
    const onReset = (e: Event) => {
      if (e.target instanceof HTMLFormElement && e.target.dataset.keep === "true") e.preventDefault();
    };
    document.addEventListener("reset", onReset, true);
    return () => document.removeEventListener("reset", onReset, true);
  }, []);
  return null;
}
