import { useEffect, useRef, useState } from "react";

/** A real React component, retained by Dragology through previews and floating. */
export function TaskNameEditor({
  label,
  onCommit,
}: {
  label: string;
  onCommit: (name: string) => void;
}) {
  const [draft, setDraft] = useState(label);
  const cancelled = useRef(false);
  useEffect(() => {
    setDraft(label);
  }, [label]);
  return (
    <input
      className="task-name-input"
      aria-label={`Task name: ${label}`}
      value={draft}
      maxLength={50}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (cancelled.current) {
          cancelled.current = false;
          setDraft(label);
          return;
        }
        const name = draft.trim();
        if (!name) setDraft(label);
        else if (name !== label) onCommit(name);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}
