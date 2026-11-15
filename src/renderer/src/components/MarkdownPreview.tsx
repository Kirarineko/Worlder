import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { assetUrl } from '@shared/api';
import { dirnameWorldPath, resolveWithin } from '@shared/paths';
import { parseFrontmatter } from '@shared/frontmatter';

interface Props {
  content: string;
  docPath: string;
  onOpenPath?: (path: string) => void;
}

function resolveImageSource(docPath: string, source: string): string {
  if (
    /^(?:https?:|data:|blob:|worlder-asset:)/i.test(source) ||
    source.startsWith('#')
  ) {
    return source;
  }
  let decoded = source;
  try {
    decoded = decodeURIComponent(source);
  } catch {
    decoded = source;
  }
  const localized = decoded.split(/[?#]/)[0] ?? decoded;
  const resolved = resolveWithin(dirnameWorldPath(docPath), localized);
  return resolved ? assetUrl(resolved) : source;
}

export function MarkdownPreview({ content, docPath, onOpenPath }: Props) {
  const body = parseFrontmatter(content).body;
  const components: Components = {
    a({ href, children, ...props }) {
      if (href && /^https?:\/\//i.test(href)) {
        return (
          <a href={href} target="_blank" rel="noreferrer" {...props}>
            {children}
          </a>
        );
      }
      const target = href?.split('#')[0];
      let decodedTarget = target;
      if (target) {
        try {
          decodedTarget = decodeURIComponent(target);
        } catch {
          decodedTarget = target;
        }
      }
      const resolved = decodedTarget
        ? resolveWithin(dirnameWorldPath(docPath), decodedTarget)
        : null;
      return (
        <a
          href={href}
          className="internal-link"
          title={href}
          {...props}
          onClick={(event) => {
            event.preventDefault();
            if (resolved && onOpenPath) {
              onOpenPath(resolved);
            }
          }}
        >
          {children}
        </a>
      );
    },
    img({ src, alt, ...props }) {
      const value = typeof src === 'string' ? resolveImageSource(docPath, src) : undefined;
      return <img src={value} alt={alt ?? ''} loading="lazy" {...props} />;
    }
  };

  return (
    <div className="preview markdown-body">
      {body.trim() ? (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {body}
        </ReactMarkdown>
      ) : (
        <div className="preview-empty">这个文档还没有内容</div>
      )}
    </div>
  );
}