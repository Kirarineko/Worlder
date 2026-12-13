import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import {
  highlightSelectionMatches,
  search,
  searchKeymap
} from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  rectangularSelection
} from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorFindPanel } from './EditorFindPanel';

interface Props {
  value: string;
  language: 'markdown' | 'plain';
  placeholderText?: string;
  revealLine?: number;
  onChange: (value: string) => void;
  onCursor?: (line: number, column: number) => void;
  onSave?: () => void;
  onBlur?: () => void;
  readOnly?: boolean;
  fontSize?: number;
  lineHeight?: number;
  lineOffset?: number;
}

const editorTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: 'transparent',
      color: 'rgba(255, 255, 255, 0.9)',
      fontSize: 'var(--editor-font-size, 14px)'
    },
    '&.cm-focused': {
      outline: 'none'
    },
    '.cm-scroller': {
      fontFamily:
        "'Cascadia Code', 'Cascadia Mono', 'SF Mono', Consolas, 'Liberation Mono', ui-monospace, monospace",
      lineHeight: 'var(--editor-line-height, 1.7)',
      overflow: 'auto'
    },
    '.cm-content': {
      padding: '22px 0 120px',
      caretColor: '#0a84ff'
    },
    '.cm-line': {
      padding: '0 24px 0 8px'
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      color: 'rgba(255, 255, 255, 0.26)',
      border: 'none',
      paddingLeft: '10px'
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: 'rgba(255, 255, 255, 0.56)'
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.035)'
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(10, 132, 255, 0.28) !important'
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#0a84ff'
    },
    '.cm-panels': {
      backgroundColor: '#2c2c2e',
      color: 'rgba(255, 255, 255, 0.9)'
    },
    '.cm-panels.cm-panels-top': {
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
    },
    '.cm-panels.cm-panels-bottom': {
      borderTop: '1px solid rgba(255, 255, 255, 0.1)'
    },
    '.cm-textfield': {
      backgroundColor: '#1c1c1e',
      border: '1px solid rgba(255, 255, 255, 0.16)',
      color: 'rgba(255, 255, 255, 0.9)',
      borderRadius: '4px',
      padding: '3px 6px'
    },
    '.cm-button': {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      backgroundImage: 'none',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      color: 'rgba(255, 255, 255, 0.9)',
      borderRadius: '4px'
    },
    '.cm-tooltip': {
      backgroundColor: '#3a3a3c',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      color: 'rgba(255, 255, 255, 0.9)'
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(255, 214, 10, 0.24)',
      outline: '1px solid rgba(255, 214, 10, 0.45)'
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(255, 159, 10, 0.36)'
    }
  },
  { dark: true }
);

export function CodeEditor({
  value,
  language,
  placeholderText,
  revealLine,
  onChange,
  onCursor,
  onSave,
  onBlur,
  readOnly = false,
  fontSize = 14,
  lineHeight = 1.7,
  lineOffset = 0
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursor);
  const onSaveRef = useRef(onSave);
  const onBlurRef = useRef(onBlur);

  useEffect(() => {
    onChangeRef.current = onChange;
    onCursorRef.current = onCursor;
    onSaveRef.current = onSave;
    onBlurRef.current = onBlur;
  }, [onChange, onCursor, onSave, onBlur]);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }
    const extensions = [
      lineNumbers({
        formatNumber: (lineNo) => String(lineNo + lineOffset)
      }),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      history(),
      drawSelection(),
      dropCursor(),
      rectangularSelection(),
      crosshairCursor(),
      bracketMatching(),
      indentOnInput(),
      highlightSelectionMatches(),
      search(),
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      keymap.of([
        {
          key: 'Mod-f',
          run: () => {
            setFindOpen(true);
            return true;
          }
        },
        {
          key: 'Mod-s',
          run: () => {
            onSaveRef.current?.();
            return true;
          }
        },
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        indentWithTab
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.selectionSet || update.docChanged) {
          const head = update.state.selection.main.head;
          const line = update.state.doc.lineAt(head);
          onCursorRef.current?.(line.number + lineOffset, head - line.from + 1);
        }
      }),
      EditorView.domEventHandlers({
        blur: () => {
          onBlurRef.current?.();
          return false;
        }
      })
    ];

    if (language === 'markdown') {
      extensions.push(
        markdown({
          base: markdownLanguage,
          addKeymap: true
        })
      );
    }
    if (placeholderText) {
      extensions.push(placeholder(placeholderText));
    }
    if (readOnly) {
      extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
    }
    extensions.push(oneDark, editorTheme);

    const state = EditorState.create({ doc: value, extensions });
    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    const initialLine = view.state.doc.lineAt(view.state.selection.main.head);
    onCursorRef.current?.(initialLine.number + lineOffset, 1);

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Editor is recreated when the document or language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, lineOffset, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const current = view.state.doc.toString();
    if (current === value) {
      return;
    }
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value }
    });
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !revealLine) {
      return;
    }
    const lineNumber = Math.min(Math.max(1, revealLine), view.state.doc.lines);
    const line = view.state.doc.line(lineNumber);
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' })
    });
    view.focus();
  }, [revealLine]);

  return (
    <div className="cm-shell">
      <div
        ref={hostRef}
        className="cm-host"
        style={
          {
            '--editor-font-size': `${fontSize}px`,
            '--editor-line-height': lineHeight
          } as CSSProperties
        }
      />
      <EditorFindPanel
        open={findOpen}
        viewRef={viewRef}
        onClose={() => setFindOpen(false)}
      />
    </div>
  );
}