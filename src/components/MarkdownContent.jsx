import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export default function MarkdownContent({ content }) {
  return (
    <div className="max-w-[820px] text-slate-200">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h1 className="mb-4 mt-1 text-3xl font-black text-[#60a5fa]">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-3 mt-7 border-b border-white/10 pb-2 text-2xl font-extrabold text-blue-200">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-2 mt-5 text-xl font-bold text-blue-100">{children}</h3>,
          p: ({ children }) => <p className="mb-4 leading-8 text-slate-200">{children}</p>,
          strong: ({ children }) => <strong className="font-extrabold text-white">{children}</strong>,
          em: ({ children }) => <em className="text-slate-100">{children}</em>,
          a: ({ href, children }) => <a className="text-[#60a5fa] underline underline-offset-4 hover:text-blue-200" href={href} target="_blank" rel="noreferrer">{children}</a>,
          hr: () => <hr className="my-6 border-white/10" />,
          ul: ({ children }) => <ul className="mb-4 ml-6 list-disc space-y-2 leading-7 text-slate-200">{children}</ul>,
          ol: ({ children }) => <ol className="mb-4 ml-6 list-decimal space-y-2 leading-7 text-slate-200">{children}</ol>,
          li: ({ children }) => <li className="pl-1">{children}</li>,
          code: ({ className, children }) => {
            const block = className || String(children).includes('\n')
            if (block) {
              return <code className="block overflow-x-auto rounded-lg border border-white/10 bg-[#020617] p-4 font-mono text-sm leading-7 text-blue-100">{children}</code>
            }
            return <code className="rounded-md border border-white/10 bg-[#020617] px-1.5 py-0.5 font-mono text-sm text-[#93c5fd]">{children}</code>
          },
          pre: ({ children }) => <pre className="mb-5 overflow-x-auto rounded-lg bg-transparent">{children}</pre>,
          table: ({ children }) => <div className="mb-6 overflow-x-auto rounded-lg border border-white/10"><table className="min-w-full border-collapse text-sm">{children}</table></div>,
          thead: ({ children }) => <thead className="bg-[#1e293b] text-blue-100">{children}</thead>,
          tbody: ({ children }) => <tbody className="divide-y divide-white/10">{children}</tbody>,
          tr: ({ children }) => <tr className="odd:bg-white/[0.03] even:bg-[#111827]">{children}</tr>,
          th: ({ children }) => <th className="border-r border-white/10 px-4 py-3 text-left font-bold last:border-r-0">{children}</th>,
          td: ({ children }) => <td className="border-r border-white/10 px-4 py-3 align-top text-slate-200 last:border-r-0">{children}</td>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
