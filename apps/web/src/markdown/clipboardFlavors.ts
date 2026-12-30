import { maskMarkdownFrontmatter } from "@t3tools/shared/markdownFrontmatter";
import type { ElementContent, Root, RootContent } from "hast";
import { toHtml } from "hast-util-to-html";

import { wordsHast } from "./wordsHast";

const KEPT_PROPERTIES = ["href", "src", "alt", "colSpan", "rowSpan", "align", "start", "dir"];
// Text directly in these is only the source's line breaks between blocks.
const BLOCK_PARENTS = new Set("root blockquote ul ol table thead tbody tfoot tr".split(" "));

const text = (value: string): ElementContent => ({ type: "text", value });

function portable(children: readonly RootContent[], parent: string): ElementContent[] {
  return children.flatMap((node): ElementContent[] => {
    if (node.type === "text") {
      if (BLOCK_PARENTS.has(parent) && !node.value.trim()) return [];
      // Some editors keep a line break inside a paragraph, which Markdown shows as a space.
      return [parent === "pre" ? node : text(node.value.replace(/\s*\n\s*/g, " "))];
    }
    if (node.type !== "element") return [];
    const { tagName, properties } = node;
    if (tagName === "input") return [text(properties.checked ? "[x]" : "[ ]")];
    const content = portable(node.children, parent === "pre" ? "pre" : tagName);
    // Paths and anchors in this file lead nowhere from another app.
    if (tagName === "a" && !/^(?:https?|mailto):/i.test(String(properties.href))) return content;
    if (tagName === "img" && !/^https?:/i.test(String(properties.src))) {
      return properties.alt ? [text(String(properties.alt))] : [];
    }
    const kept = KEPT_PROPERTIES.filter((name) => properties[name] != null);
    return [
      {
        ...node,
        // Odoo's editor keeps <s> and drops <del>, which would undo the strikethrough.
        tagName: tagName === "del" ? "s" : tagName,
        properties: Object.fromEntries(kept.map((name) => [name, properties[name]])),
        children: content,
      },
    ];
  });
}

/**
 * Clipboard flavors that paste Markdown as formatted text in mail and Odoo editors. `reply` reads
 * it as an agent's reply, whose insight and question blocks render without their marker lines.
 */
export function markdownClipboardFlavors(markdown: string, options: { reply?: boolean } = {}) {
  const reply = options.reply === true;
  const tree = wordsHast(maskMarkdownFrontmatter(markdown), {
    math: false,
    breaks: false,
    escapeHtml: false,
    insights: reply,
    questions: reply,
    extensions: {},
  });
  const root: Root = { type: "root", children: portable(tree.children, "root") };
  return { "text/html": `<meta charset="utf-8">${toHtml(root)}` };
}
