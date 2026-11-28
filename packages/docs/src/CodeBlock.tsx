import { useEffect, useState } from "react";
import type { HighlighterCore } from "shiki/core";

let highlighter: Promise<HighlighterCore> | undefined;
const getHighlighter = () =>
  (highlighter ??= import("./highlighter").then((m) => m.highlighter));

/** The raw import is the actual running source, as in modular-svg's docs. */
export function CodeBlock({
  code,
  language,
}: {
  code: string;
  language: "tsx" | "prolog";
}) {
  const [rendered, setRendered] = useState<{
    code: string;
    html: string;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    getHighlighter()
      .then((h) => {
        if (!cancelled)
          setRendered({
            code,
            html: h.codeToHtml(code, { lang: language, theme: "github-light" }),
          });
      })
      .catch(() => {
        /* Keep the readable plain source if highlighting fails. */
      });
    return () => {
      cancelled = true;
    };
  }, [code, language]);
  return rendered?.code === code ? (
    <div
      className="code-block"
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  ) : (
    <div className="code-block">
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
