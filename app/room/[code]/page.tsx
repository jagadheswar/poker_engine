import { Suspense } from "react";
import { RoomClient } from "@/components/rooms/RoomClient";

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <Suspense fallback={<div className="x-container h-96 animate-pulse rounded-3xl bg-white/5" />}>
      <RoomClient code={code} />
    </Suspense>
  );
}
