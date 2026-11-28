import tsx from "@shikijs/langs/tsx";
import prolog from "@shikijs/langs/prolog";
import githubLight from "@shikijs/themes/github-light";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

export const highlighter = createHighlighterCore({
  themes: [githubLight],
  langs: [tsx, prolog],
  engine: createJavaScriptRegexEngine(),
});
