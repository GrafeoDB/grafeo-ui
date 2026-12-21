// @grafeo-db/ui/graph: the 2D and 3D graph views, the stage and timeline around them, the kit's graph parts and the theme.

export * from "./theme.js";
export { applyStyles, propertyKeysOf, SIZE_PX } from "kosmeo-view/parts";
export type { LabelStyle, LabelStyles, NodeSize } from "kosmeo-view/parts";
export { LabelSwatch } from "kosmeo-view/parts";
export type { LabelSwatchProps } from "kosmeo-view/parts";
export { LabelStylePopover } from "kosmeo-view/parts";
export type { LabelStylePopoverProps } from "kosmeo-view/parts";
export { buildGraph, legendEntries, nodeSize, paintGraph, seedPosition } from "kosmeo-view";
export type { EdgeTone, GraphLook, LegendEntry } from "kosmeo-view";
export type { DensityLook, Drawing } from "kosmeo-view";
export { NODE_SHAPES } from "kosmeo-view";
export type { NodeShape } from "kosmeo-view";
export { GraphView } from "../views/GraphView.js";
export type { GraphViewProps } from "../views/GraphView.js";
export type { GraphMatch, GraphViewApi, HideChoice, LayoutEngineOptions } from "kosmeo-view";
// A derived relationship (2.5D) is told apart by this, for the card an app opens from onSelect
export { derivedEdgeOf } from "kosmeo-view";
export type { LayoutName } from "kosmeo-view";
export type { EnginePreset, LayoutFallback } from "kosmeo-view";
export type { LayoutStopped } from "kosmeo-view";
export { layoutPositions } from "kosmeo-view";
export { matchesHighlight, neighbourhood, nodesInBox, nodesInPolygon } from "kosmeo-view";
export type { GraphTarget } from "kosmeo-view";
export { GraphMenu } from "kosmeo-view";
export type { GraphAction, GraphMenuProps } from "kosmeo-view";
export { NodePopover } from "kosmeo-view";
export { EDGE_PICKING_MAX } from "kosmeo-view";
export type { NodePopoverProps } from "kosmeo-view";
export { DerivedRelationshipCard, NodeDetailsCard, RelationshipCard } from "kosmeo-view";
export type { DerivedRelationshipCardProps, DetailsCardPlace, NodeDetailsCardProps, RelationshipCardProps } from "kosmeo-view";
export { Legend } from "kosmeo-view";
export type { LegendProps } from "kosmeo-view";
export { ZoomControls } from "kosmeo-view";
export type { ZoomControlsProps } from "kosmeo-view";
export { ViewSwitch } from "kosmeo-view";
export type { MainView, ViewSwitchProps } from "kosmeo-view";
export { GraphStage } from "../views/GraphStage.js";
export type { GraphStageProps } from "../views/GraphStage.js";
export { DimensionSwitch, DIMENSIONS } from "kosmeo-view";
export type { Dimension, DimensionSwitchProps } from "kosmeo-view";
export { threeDName, twoDName } from "kosmeo-view";
export { GraphView3D } from "../views/GraphView3D.js";
export type { GraphView3DProps } from "../views/GraphView3D.js";
// Place by location: `positionOf={locationOf}` draws nodes with a point on a map, a globe or the plane of their system
export { locationOf, pointOf, pointText } from "kosmeo-view/parts";
export type { GraphPoint } from "kosmeo-view/parts";
export type { PositionOf } from "kosmeo-view";
export { grafeoTimeValue, Timeline } from "../views/Timeline.js";
export type { TimelineProps } from "../views/Timeline.js";
export type { GraphShown } from "kosmeo-view";
export { findPath, mergeGraph } from "kosmeo-view";
export type { FindPathAnswer, FindPathRequest, PathLeg, PathStatus } from "kosmeo-view";
export type { GraphView3DApi } from "kosmeo-view";
export type { Point3 } from "kosmeo-view";
export { pca3 } from "kosmeo-view";
export { isTap, PICK_RADIUS, pickNearest } from "kosmeo-view";
export type { ScreenPoint } from "kosmeo-view";
export {
  EMPTY_RESULT_NOTE, GRAPH_LOAD_NOTE, GRAPH3D_LOAD_NOTE, LAYOUT_NOTE, layoutFallbackNote, NO_GRAPH_NOTE, NO_WEBGL_NOTE, writtenText,
} from "../states.js";
// The Explorer: what the views show and select, the selection bar and table, and the stage's keys
export { useWorkingSet } from "../explorer/useWorkingSet.js";
export type { FocusRequest, SelectedBy, Selection, WorkingSet, WorkingSetOptions } from "../explorer/useWorkingSet.js";
export {
  addedText, keptText, NOTHING_NEW_NOTE, removedText, selectedText, SELECTION_CLEARED_NOTE, undoLabel, undoneText,
} from "../states.js";
export type { ShownChange } from "../states.js";
export { EXPANDING_REASON, SelectionBar } from "../explorer/SelectionBar.js";
export type { SelectionBarProps } from "../explorer/SelectionBar.js";
export { SelectionTable } from "../explorer/SelectionTable.js";
export type { SelectionTableProps } from "../explorer/SelectionTable.js";
export { STAGE_2D_NOTE, STAGE_KEYSHORTCUTS, STAGE_SHORTCUTS, useStageShortcuts } from "../explorer/useStageShortcuts.js";
export type { StageShortcutsOptions } from "../explorer/useStageShortcuts.js";
