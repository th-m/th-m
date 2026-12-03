import { Annotation, Transaction } from "@codemirror/state";
import type { EditorState, TransactionSpec } from "@codemirror/state";

export const externalTemplateSync = Annotation.define<boolean>();

export function syncTemplateBody(state: EditorState, body: string): TransactionSpec | undefined {
  if (state.doc.toString() === body) return;
  return {
    changes: { from: 0, to: state.doc.length, insert: body },
    annotations: [externalTemplateSync.of(true), Transaction.addToHistory.of(false)],
  };
}
