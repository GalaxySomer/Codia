// Alles, was Codia von CodeMirror braucht, als globales Objekt CM
export { EditorView, keymap, Decoration, ViewPlugin, gutter, GutterMarker, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightSpecialChars, WidgetType, hoverTooltip, showPanel, placeholder } from "@codemirror/view";
export { EditorState, StateEffect, StateField, RangeSet, RangeSetBuilder, Compartment, EditorSelection, Transaction, Annotation } from "@codemirror/state";
export { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment, undo, redo, indentMore, indentLess } from "@codemirror/commands";
export { indentUnit, bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting, HighlightStyle, defaultHighlightStyle, syntaxTree, StreamLanguage, LanguageSupport } from "@codemirror/language";
export { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, completeFromList, ifNotIn, snippetCompletion } from "@codemirror/autocomplete";
export { searchKeymap, highlightSelectionMatches, openSearchPanel, search } from "@codemirror/search";
export { linter, lintGutter, setDiagnostics, lintKeymap, forceLinting } from "@codemirror/lint";
export { python, pythonLanguage, localCompletionSource, globalCompletion } from "@codemirror/lang-python";
export { tags } from "@lezer/highlight";
