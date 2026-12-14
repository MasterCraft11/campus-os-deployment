"use client";

import React, { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { python } from "@codemirror/lang-python";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";

interface PythonCodeEditorProps {
  value: string;
  onChange?: (next: string) => void;
  readOnly?: boolean;
  minHeight?: string;
  ariaLabel?: string;
}

/**
 * CodeMirror 6 Python editor framed with CampusOS 0px sharp borders.
 * Renders code strictly as text inside CodeMirror's text model (never as HTML).
 */
export function PythonCodeEditor({
  value,
  onChange,
  readOnly = false,
  minHeight = "320px",
  ariaLabel = "Python code editor",
}: PythonCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const theme = EditorView.theme({
      "&": {
        minHeight,
        fontSize: "13px",
        fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
        backgroundColor: "#FFFFFF",
        color: "#0D0D0D",
        borderRadius: "0px",
      },
      ".cm-scroller": {
        overflow: "auto",
        minHeight,
      },
      ".cm-gutters": {
        backgroundColor: "#FAFAFA",
        color: "#6B7280",
        borderRight: "1px solid rgba(13,13,13,0.12)",
      },
      ".cm-activeLine": {
        backgroundColor: "rgba(48, 81, 161, 0.05)",
      },
    });

    const extensions = [
      basicSetup,
      python(),
      theme,
      keymap.of([indentWithTab]),
      EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
      EditorState.readOnly.of(readOnly),
      EditorView.editable.of(!readOnly),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !readOnly) {
          onChangeRef.current?.(update.state.doc.toString());
        }
      }),
    ];

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally recreate only when readOnly/minHeight/ariaLabel structural options change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, minHeight, ariaLabel]);

  // Sync external value updates (e.g., switching selected submission)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      data-testid="python-code-editor"
      className="border border-black/20 bg-white"
    />
  );
}
