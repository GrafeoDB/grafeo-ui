export type PropertyType = "string" | "number" | "boolean" | "null" | "list" | "vector" | "date" | "point";

/** A property as typed in a form: the key, the text, and the type the text is read as. */
export interface PropertyDraft {
  key: string;
  raw: string;
  type: PropertyType;
}

/** The changes to an edge's properties: untouched properties are in neither list. */
export interface EdgePatch {
  /** Only added or changed properties. */
  set: PropertyDraft[];
  /** Only keys the user removed; a renamed key is removed here and set under its new name. */
  remove: string[];
}

/** The changes to a node: its properties as in an edge patch, plus its labels when they changed. */
export interface NodePatch extends EdgePatch {
  /** The full new list of labels; absent when the labels did not change. */
  labels?: string[];
}

/** The result of a write: the statement that ran, or a message to show when it did not. */
export type EditOutcome = { ok: true; statement: string } | { ok: false; message: string; statement?: string };

/** Edits to single nodes and edges. The host runs them; without one, graph and inspector stay read-only. */
export interface GraphEditing {
  /** `at`: model position for the new node (where the menu was opened). */
  createNode(labels: string[], props: PropertyDraft[], at?: { x: number; y: number }): Promise<EditOutcome>;
  updateNode(id: string, patch: NodePatch): Promise<EditOutcome>;
  deleteNode(id: string): Promise<EditOutcome>;
  createEdge(source: string, target: string, type: string, props: PropertyDraft[]): Promise<EditOutcome>;
  updateEdge(id: string, patch: EdgePatch): Promise<EditOutcome>;
  deleteEdge(id: string): Promise<EditOutcome>;
}

/** Edits to every node of a label or every edge of a type. */
export interface ModelEditing {
  /** Renames the label `from` to `to` on every node, or the relationship type on every edge. */
  rename(kind: "label" | "type", from: string, to: string): Promise<EditOutcome>;
  fillProperty(kind: "label" | "type", name: string, key: string, raw: string, type: PropertyType): Promise<EditOutcome>;
  removeProperty(kind: "label" | "type", name: string, key: string): Promise<EditOutcome>;
  deleteAll(kind: "label" | "type", name: string): Promise<EditOutcome>;
  createIndex?(kind: "label" | "type", name: string, key: string): Promise<EditOutcome>;
  /** Drops the index called `indexName`, as listed in the model card's `indexes`. */
  dropIndex?(kind: "label" | "type", name: string, indexName: string): Promise<EditOutcome>;
  /** Renames the property `from` to `to` on every node of the label or edge of the type. */
  renameProperty?(kind: "label" | "type", name: string, from: string, to: string): Promise<EditOutcome>;
  /** Sets a new property on every node of the label or edge of the type. */
  addProperty?(kind: "label" | "type", name: string, key: string, raw: string, type: PropertyType): Promise<EditOutcome>;
  /** Makes the label's property unique, or required on every node. */
  createConstraint?(kind: "label" | "type", name: string, key: string, constraint: "unique" | "required"): Promise<EditOutcome>;
  /** Drops the constraint called `constraintName`, as listed in the model card's `constraints`. */
  dropConstraint?(kind: "label" | "type", name: string, constraintName: string): Promise<EditOutcome>;
}
