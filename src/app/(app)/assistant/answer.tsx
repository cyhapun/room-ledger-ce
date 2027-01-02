import Markdown from "react-markdown";

const elements = [
  "p",
  "strong",
  "em",
  "code",
  "pre",
  "ul",
  "ol",
  "li",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "br",
];

export function AssistantAnswer({ text }: { text: string }) {
  // Gemini occasionally wraps simple arithmetic in inline math markers.
  const readable = text.replace(
    /\$([\d.,()+\-−×÷*/= \t]+=[\d.,()+\-−×÷*/ \t]+)\$/g,
    "$1",
  );
  return (
    <div className="space-y-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_li>ol]:ms-5 [&_li>ul]:ms-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:whitespace-pre-line [&_pre]:overflow-x-auto [&_ul]:list-disc [&_ul]:ps-5">
      <Markdown allowedElements={elements} skipHtml unwrapDisallowed>
        {readable}
      </Markdown>
    </div>
  );
}
