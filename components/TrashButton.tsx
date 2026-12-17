"use client";

/**
 * Icon-only delete button. `label` is used for the tooltip and for screen
 * readers, e.g. "Remove Hellboy from the list".
 */
export function TrashButton({
  onClick,
  label = "Remove",
  disabled,
  className = ""
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`shrink-0 rounded p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950 ${className}`}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M2.5 4h11" />
        <path d="M6 4V2.75A.75.75 0 0 1 6.75 2h2.5a.75.75 0 0 1 .75.75V4" />
        <path d="M3.75 4l.6 8.6A1.5 1.5 0 0 0 5.85 14h4.3a1.5 1.5 0 0 0 1.5-1.4L12.25 4" />
        <path d="M6.5 7v4M9.5 7v4" />
      </svg>
    </button>
  );
}
