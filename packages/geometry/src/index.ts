export { meshMetrics, type MeshMetrics } from './analysis';
export {
  BRIDGE_SPAN,
  LYING_HOLE,
  Overhang,
  OVERHANG_LIMITS,
  overhangLimits,
  overhangOf,
  type OverhangInput,
  type OverhangLimits,
  type OverhangMap,
} from './overhang';
export { deriveEdges, edgeName, type BrepEdge } from './edges';
export { diffFaces, isUnchanged, type FaceDiff } from './faceDiff';
export {
  faceTableFromModelFaces,
  featureOf,
  sameCylinder,
  surfaceKind,
  type FaceInfo,
  type FaceTable,
  type SurfaceKind,
} from './faceTable';
export {
  checkPrint,
  MIN_AREA as MIN_FINDING_AREA,
  DESIGN_HINTS,
  edgeRadius,
  withDesign,
  type DesignHint,
  type PrintHint,
  type SharpBody,
  laidBodies,
  uprightFaces,
  minimumFloor,
  minimumWall,
  wallThickness,
  printDowns,
  narrowestGap,
  thinnestLine,
  withClearance,
  withLayerLoads,
  LAYER_LOAD_LIMIT,
  type FeatureLoad,
  type LayerLoad,
  withAssumed,
  withMotion,
  withinTurn,
  type FindingBox,
  type FindingPlace,
  type FindingSeverity,
  type InPlaceFit,
  type JointUnit,
  type LaidBody,
  type MeasuredClearance,
  type MeasuredMotion,
  type PrintCheck,
  type PrintCheckBody,
  type PrintCheckFeature,
  type PrintCheckProfile,
  type AssumedSize,
  type PrintFinding,
  type PrintStatus,
  type WallThickness,
} from './printCheck';
export { buildRenderMesh, renderMeshTransferables, type RenderMesh } from './renderMesh';
export { FACE_TAG_NAMESPACE, parseTagged3mf, parseTagged3mfBodies, type TaggedMesh } from './tagged3mf';
export { movedModel } from './movedModel';
export { buildViewerModel, disposeViewerModel, type ViewerModel } from './viewerModel';
export {
  curvePolyline,
  SKETCH_STYLE,
  sketchFromInspect,
  worldPlaneOf,
  tessellateSketch,
  type SketchCurve,
  type SketchLines,
  type SketchModel,
  type SketchPlane,
} from './sketch';
export {
  ACCEPT_MARGIN,
  ACCEPT_SCORE,
  edgeAnchor,
  faceAnchor,
  lineageOf,
  pointAnchor,
  resolveAnchor,
  signatureOf,
  signatureScore,
  type AnchorStatus,
  type FaceSignature,
  type LocalPosition,
  type NoteAnchor,
  type ResolvedAnchor,
} from './noteAnchors';
export { pocketsAsPrinted, type InsertPocket, type PrintedPocket } from './pockets';
export { faceMarks, faceMotion, type FaceMark } from './bodyMotion';
export { finer, isDesigned } from './scanCad';
export { type ScanPart } from './scan3mf';
export { parseScan, parseScan3mf, SCAN_FORMATS, ScanError, type ScanFormat, type ScanMesh } from './scan';
export { beforeEdit, facetsOf, findTable, fitPlane, insideLoop, likelyTable, loosePieces, movedScan, planeAt, standing, tableAndRests, takenBack, withoutTriangles, writePly, type Facets, type ScanBefore, type ScanPlane } from './scanEdit';
export { HULL_HEAVY } from './scanLimits';
export { HULL_TRIANGLES, fittingPlace, pocketRoom, scanHull, writeStl, type HullOptions, type PocketRoom, type ScanHull } from './scanHull';
export { FAR as DEVIATION_FAR, scanDeviation, type ScanDeviation } from './scanDeviation';
export { checkScan, halvesOf, type ScanCheck } from './scanCheck';
export { filledHoles, holesOf, type ScanHole } from './scanHoles';
export { isPutBack, putBackBoxes, putBackOf, RESTORED, type PutBackBox } from './scanPutBack';
export { alignByPoints, alignScans, fitOf, ScanSide, type Alignment, type ScanFit } from './scanAlign';
export { allBut, keptPiece, markedWith } from './scanMark';
export { layerSides, oversizeOf, rightSized, type Oversize, type SizeCheck } from './scanOversize';
export { alignAll, joinScans, mergeScans, type MergedScan } from './scanMerge';
export { restorations, type Restoration } from './scanRestore';
export { smallerScan, write3mf, type SmallerScan } from './scanExport';
export { leanOf, straight } from './scanStraight';
export { freeformAt, type Freeform, type FreeformEnd, type FreeformOptions, type FreeformRing } from './scanFreeform';
export { sectionOf, type ScanOutline } from './scanSection';
export { ScanSurfaceTree } from './scanSurface';
export { arcCircle, curvePoints, sketchOf, type ScanCurve, type ScanSketch, type SketchLoop } from './scanSketch';
export { seatScan, type Seat, type SeatWish } from './scanSeat';
export { placeHolds, placeOn, type MeasurePlace, type PlaceMiss, type PlaceWish } from './measurePlace';
export { seenInside, smoothAll, smoothPlace, trianglesRound, type SmoothScan } from './scanSmooth';
export { scanShell, type ScanShell, type ShellOptions } from './scanShell';
export { insertPlan, insertRoom, toolOutline, type InsertPlan, type InsertWish, type ToolOutline } from './scanOutline';
export { betweenFaces, faceAt, mainFaces, openSide, type ScanFace, type ScanSurface } from './scanFace';
export { standingOf, tippingOf, type Standing, type StandingMesh, type Tipping } from './standing';
