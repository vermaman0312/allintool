"use client";

import { useSyncExternalStore } from "react";
import { useUserName } from "@/lib/user-name";

const noopSubscribe = () => () => {};
const readHour = () => new Date().getHours();

/** "Good evening, Aman 👋" once the saved name is known (empty on the server). */
export function Greeting() {
  const name = useUserName();
  const hour = useSyncExternalStore(noopSubscribe, readHour, () => null);

  if (!name || hour === null) return <p aria-hidden className="h-6" />;

  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <p className="h-6 truncate text-sm font-medium text-sidebar-fg animate-in fade-in-0 sm:text-base">
      {part}, <span className="text-sidebar-fg-strong">{name}</span>{" "}
      <span aria-hidden>👋</span>
    </p>
  );
}
