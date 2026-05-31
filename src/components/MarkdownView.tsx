import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface MarkdownViewProps {
  text: string;
}

export function MarkdownView({ text }: MarkdownViewProps) {
  if (!text) return null;

  // Simple copy to clipboard helper
  const CopyButton = ({ codeText }: { codeText: string }) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(codeText);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error("Failed to copy!", err);
      }
    };

    return (
      <button
        type="button"
        onClick={handleCopy}
        className="flex items-center gap-1.5 px-2 py-1 text-xs font-mono rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition duration-150 cursor-pointer"
        title="In die Zwischenablage kopieren"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-400 font-medium">Kopiert!</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span>Kopieren</span>
          </>
        )}
      </button>
    );
  };

  // Split content into code blocks vs standard text
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="markdown-body space-y-3 font-sans break-words selection:bg-indigo-500/30">
      {parts.map((part, index) => {
        // Is it a code block?
        if (part.startsWith("```")) {
          const lines = part.split("\n");
          const firstLine = lines[0].replace("```", "").trim();
          const language = firstLine || "Code";
          const codeLines = lines.slice(1, lines.length - 1);
          const rawCode = codeLines.join("\n");

          return (
            <div key={index} className="my-4 rounded-xl border border-slate-800 overflow-hidden bg-slate-950/90 shadow-lg select-text">
              <div className="flex justify-between items-center px-4 py-2 bg-slate-900 border-b border-slate-800 text-slate-400 text-xs font-mono select-none">
                <span className="font-semibold uppercase tracking-wider text-indigo-400">{language}</span>
                <CopyButton codeText={rawCode} />
              </div>
              <pre className="p-4 overflow-x-auto text-sm font-mono text-slate-200 leading-relaxed max-h-[480px] m-0 border-0 bg-transparent rounded-none">
                <code>{rawCode}</code>
              </pre>
            </div>
          );
        }

        // Standard text with formatting
        const paragraphs = part.split("\n\n");
        return paragraphs.map((par, pIdx) => {
          const trimmed = par.trim();
          if (!trimmed) return null;

          // Check if it represents a header
          if (trimmed.startsWith("### ")) {
            return (
              <h4 key={`${index}-${pIdx}`} className="text-base font-semibold text-inherit mt-4 mb-2 tracking-tight">
                {renderInlineFormatting(trimmed.substring(4))}
              </h4>
            );
          } else if (trimmed.startsWith("## ")) {
            return (
              <h3 key={`${index}-${pIdx}`} className="text-lg font-bold text-inherit mt-5 mb-2 tracking-tight">
                {renderInlineFormatting(trimmed.substring(3))}
              </h3>
            );
          } else if (trimmed.startsWith("# ")) {
            return (
              <h2 key={`${index}-${pIdx}`} className="text-xl font-extrabold text-inherit mt-6 mb-3 tracking-tight">
                {renderInlineFormatting(trimmed.substring(2))}
              </h2>
            );
          }

          // Check if it is a blockquote
          if (trimmed.startsWith("> ")) {
            return (
              <blockquote key={`${index}-${pIdx}`} className="border-l-4 border-indigo-500 pl-4 py-1 my-3 bg-indigo-500/5 rounded-r text-stone-600 dark:text-stone-300 italic">
                {renderInlineFormatting(trimmed.substring(2))}
              </blockquote>
            );
          }

          // Check if it is a bulleted list
          const lines = trimmed.split("\n");
          const isBulleted = lines.every(line => line.trim().startsWith("* ") || line.trim().startsWith("- ") || /^\d+\.\s/.test(line.trim()));
          
          if (isBulleted) {
            const listItems = lines.map((line, lIdx) => {
              const cleanedLine = line.replace(/^[\s]*[-*][\s]+/, "").replace(/^[\s]*\d+\.[\s]+/, "");
              const isNumbered = /^\d+\.\s/.test(line.trim());
              return (
                <li key={lIdx} className="mb-1 pl-1">
                  {renderInlineFormatting(cleanedLine)}
                </li>
              );
            });

            const isNumberedList = /^\d+\.\s/.test(lines[0].trim());
            if (isNumberedList) {
              return (
                <ol key={`${index}-${pIdx}`} className="list-decimal pl-6 my-2 space-y-1">
                  {listItems}
                </ol>
              );
            }
            return (
              <ul key={`${index}-${pIdx}`} className="list-disc pl-6 my-2 space-y-1">
                {listItems}
              </ul>
            );
          }

          // Render paragraph with line breaks support
          return (
            <p key={`${index}-${pIdx}`} className="leading-relaxed mb-2 font-light">
              {trimmed.split("\n").map((line, lineIdx) => (
                <React.Fragment key={lineIdx}>
                  {lineIdx > 0 && <br />}
                  {renderInlineFormatting(line)}
                </React.Fragment>
              ))}
            </p>
          );
        });
      })}
    </div>
  );
}

// Inline parser for bold, code, and links
function renderInlineFormatting(text: string): React.ReactNode[] {
  // Regex splitting by bold (**), italic (*), and inline code (`)
  const parts = text.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`|https?:\/\/[^\s]+)/g);
  
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-inherit">
          {part.substring(2, part.length - 2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={index} className="italic text-inherit">{part.substring(1, part.length - 1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className="px-1.5 py-0.5 rounded font-mono text-xs bg-slate-500/10 dark:bg-slate-400/10 border border-slate-500/20 text-indigo-500 dark:text-indigo-300 font-medium select-text">
          {part.substring(1, part.length - 1)}
        </code>
      );
    }
    if (part.startsWith("http://") || part.startsWith("https://")) {
      return (
        <a 
          key={index} 
          href={part} 
          target="_blank" 
          rel="noopener noreferrer" 
          className="text-indigo-400 dark:text-indigo-400 underline hover:text-indigo-300 transition break-all"
        >
          {part}
        </a>
      );
    }
    return part;
  });
}
