import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function CatMarkdown({ children, className = '' }) {
  return (
    <div className={`max-w-none break-words text-[15px] leading-7 text-slate-200 [&_a]:text-blue-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-blue-400 [&_blockquote]:pl-4 [&_code]:rounded [&_code]:bg-[#111827] [&_code]:px-1 [&_code]:text-blue-200 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-blue-200 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-blue-200 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_li]:mb-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-[#111827] [&_pre]:p-3 [&_table]:my-4 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:border [&_td]:border-slate-700 [&_td]:p-2 [&_th]:border [&_th]:border-slate-700 [&_th]:bg-[#1e293b] [&_th]:p-2 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ children: label, href }) => <a href={href} target="_blank" rel="noopener noreferrer">{label}</a>,
          img: ({ alt, src }) => <img className="my-4 max-h-[70vh] max-w-full rounded border border-white/10 object-contain" alt={alt || 'Question illustration'} src={src} loading="lazy" />,
        }}>
        {children || ''}
      </ReactMarkdown>
    </div>
  )
}
