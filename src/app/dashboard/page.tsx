import NoteBoard from "@/features/noteboard/NoteBoard";

export default function DashboardOverview() {
  return (
    <div className="flex h-[calc(100dvh-var(--studio-chrome-top))] min-h-[520px] w-full flex-col max-lg:h-[calc(100dvh-var(--studio-chrome-top)-52px)]">
      <NoteBoard />
    </div>
  );
}
