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
export { ensureSyntaxTree, indentService } from "@codemirror/language";
// Gemeinsame Module für die Sprach-Features (tools/codemirror/build-langs.mjs): Pakete dürfen nur einmal geladen sein
import * as cmState from "@codemirror/state";
import * as cmView from "@codemirror/view";
import * as cmLanguage from "@codemirror/language";
import * as cmAutocomplete from "@codemirror/autocomplete";
import * as cmLint from "@codemirror/lint";
import * as cmCommands from "@codemirror/commands";
import * as lezerCommon from "@lezer/common";
import * as lezerHighlight from "@lezer/highlight";
import * as lezerLr from "@lezer/lr";
export const mods = { "@codemirror/state": cmState, "@codemirror/view": cmView, "@codemirror/language": cmLanguage, "@codemirror/autocomplete": cmAutocomplete,
  "@codemirror/lint": cmLint, "@codemirror/commands": cmCommands, "@lezer/common": lezerCommon, "@lezer/highlight": lezerHighlight, "@lezer/lr": lezerLr };
