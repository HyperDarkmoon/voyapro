import type { Metadata } from "next";
import { OfflineScreen } from "./offline-screen";

export const metadata: Metadata = { title: "Hors ligne" };

export default function OfflinePage() {
  return <OfflineScreen />;
}
