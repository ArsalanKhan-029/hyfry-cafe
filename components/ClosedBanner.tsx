export default function ClosedBanner({
  isOpen,
  message,
}: {
  isOpen: boolean;
  message: string;
}) {
  if (isOpen) return null;
  return (
    <div
      role="status"
      className="sticky top-16 z-30 border-y border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-semibold text-red-700 sm:top-20"
    >
      <span className="mr-1.5" aria-hidden="true">
        🛑
      </span>
      {message}
    </div>
  );
}
