import { refresh } from '../../engines/luma/live'
import { maskBytes } from '../../engines/masks/raster'
import { extraBytes, streams } from '../../engines/channels/model'
import { cost as selectionCost } from '../../engines/selection/mask'
import { Chains, clipImpact } from '../layer/clipping'
import { linkIndex } from '../layer/links'
import type { RasterDocument } from '../document/model'
import type { BlendMode } from '../layer/blend'
import type { StackCommand } from '../layer/operations'
import type { TextKey } from '../../i18n'
import { LayerTree, requireLayer } from '../layer/tree'
import type { Bounds } from '../types/geometry'
import { layerBounds } from '../../engines/render/regions'
export type LayerValue = string | boolean | number | { blendMode: BlendMode }
export type EditState = { independent?: string[]; doc: RasterDocument; selected: string[] }
export interface Reversible<T> {
  validate(state: T): void
  execute(state: T): T
  undo(state: T): T
  redo(state: T): T
  estimateMemoryUsage(): number
  dispose(): void
}
export type Action =
  | 'fbBlurStroke'
  | 'fbGaussianStroke'
  | 'fbSurfaceStroke'
  | 'fbSharpStroke'
  | 'fbPassStroke'
  | 'fbSmearStroke'
  | 'fbPaintStroke'
  | 'fbMaskBlur'
  | 'fbMaskSharp'
  | 'fbMaskSmudge'
  | 'fbCreate'
  | 'fbChange'
  | 'fbReset'
  | 'rtDodgeStroke'
  | 'rtBurnStroke'
  | 'rtDesaturate'
  | 'rtSaturate'
  | 'rtVibrance'
  | 'rtCreate'
  | 'rtLocal'
  | 'rtMaskErase'
  | 'rtEdit'
  | 'rtChange'
  | 'ptSourceAction'
  | 'ptDestAction'
  | 'ptTransformAction'
  | 'ptFill'
  | 'ptInpaint'
  | 'ptRemoval'
  | 'ptNewAction'
  | 'ptRetouchAction'
  | 'hlStroke'
  | 'hlClick'
  | 'hlSpotStroke'
  | 'hlSkin'
  | 'hlDust'
  | 'hlScratch'
  | 'hlObject'
  | 'hlNew'
  | 'hlRetouched'
  | 'clStroke'
  | 'clLine'
  | 'clNew'
  | 'clRetouched'
  | 'clMaskStroke'
  | 'clCrossDoc'
  | 'cwNew'
  | 'cwAdd'
  | 'cwSubtract'
  | 'cwIntersect'
  | 'cwSimilar'
  | 'cwGrow'
  | 'cwBackground'
  | 'cwClear'
  | 'cwDrag'
  | 'cwLoad'
  | 'qsReplace'
  | 'qsAdd'
  | 'qsSubtract'
  | 'qsClear'
  | 'qsClearFG'
  | 'qsClearBG'
  | 'qsRefine'
  | 'qsApply'
  | 'qsLoad'
  | 'qsEnhance'
  | 'crApply'
  | 'crAdd'
  | 'crSubtract'
  | 'crIntersect'
  | 'crUseHue'
  | 'crUseSat'
  | 'crUseHigh'
  | 'crUseMid'
  | 'crUseLow'
  | 'crUseAlpha'
  | 'crUseKey'
  | 'crLoad'
  | 'moExpand'
  | 'moContract'
  | 'moSmooth'
  | 'moBorder'
  | 'moDilate'
  | 'moErode'
  | 'moOpen'
  | 'moClose'
  | 'moGradient'
  | 'moBand'
  | 'moFeather'
  | 'moContrast'
  | 'moShift'
  | 'moThreshold'
  | 'moIslands'
  | 'moHoles'
  | 'moDefringe'
  | 'moWhite'
  | 'moBlack'
  | 'moTitle'
  | 'moCleanup'
  | 'smTitle'
  | 'smMask'
  | 'mxDensity'
  | 'mxFeather'
  | 'mxTransform'
  | 'mxRotate'
  | 'mxFlip'
  | 'mxDuplicate'
  | 'mxMove'
  | 'mxPaste'
  | 'mxPasteProps'
  | 'mxRefine'
  | 'mxExpand'
  | 'mxContract'
  | 'mxSmooth'
  | 'mxContrast'
  | 'mxShift'
  | 'vxNew'
  | 'vxSave'
  | 'vxDelete'
  | 'vxRename'
  | 'vxClose'
  | 'vxOpen'
  | 'vxPoint'
  | 'vxDeletePoint'
  | 'vxConvert'
  | 'vxDrag'
  | 'vxHandle'
  | 'vxEdit'
  | 'vxTransform'
  | 'vxReverse'
  | 'vxCombine'
  | 'vxSubtract'
  | 'vxIntersect'
  | 'vxExclude'
  | 'vxMerge'
  | 'vxCreate'
  | 'vxRemove'
  | 'vxDensity'
  | 'vxFeather'
  | 'vxCopyTo'
  | 'vxMove'
  | 'vxRaster'
  | 'vxTrace'
  | 'vxSelect'
  | 'vxShape'
  | 'vxDuplicate'
  | 'vxLink'
  | 'vxInvert'
  | 'vxEnable'
  | 'vxReset'
  | 'vxReorder'
  | 'mxGradient'
  | 'mxPreset'
  | 'mxReset'
  | 'mxResetTransform'
  | 'mxResetDensity'
  | 'mxResetFeather'
  | 'mxResetAppearance'
  | 'lmAdd'
  | 'lmTransfer'
  | 'lmApply'
  | 'lmLink'
  | 'lmUnlink'
  | 'lmMove'
  | 'lmPaint'
  | 'lmFill'
  | 'lmEnable'
  | 'lmDisable'
  | 'lmRefine'
  | 'smToggle'
  | 'smLoadMask'
  | 'smInvertMask'
  | 'smRemoveMask'
  | 'smNew'
  | 'smNewMask'
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'backgroundEraser'
  | 'magicEraser'
  | 'drRestore'
  | 'drCreate'
  | 'lpMagnetic'
  | 'mgAdd'
  | 'mgSubtract'
  | 'mgIntersect'
  | 'mgSave'
  | 'mgLoad'
  | 'lasso'
  | 'lpPolygon'
  | 'lpHybrid'
  | 'lpAdd'
  | 'lpSubtract'
  | 'lpIntersect'
  | 'lpSave'
  | 'lpDelete'
  | 'lpRename'
  | 'lpUpdate'
  | 'lpConvert'
  | 'lpDuplicate'
  | 'selNew'
  | 'selAdd'
  | 'selSubtract'
  | 'selIntersect'
  | 'selAll'
  | 'selClear'
  | 'selBack'
  | 'selInvert'
  | 'selMove'
  | 'selTransform'
  | 'selFeather'
  | 'selAlpha'
  | 'selSave'
  | 'selLoad'
  | 'selManage'
  | 'selCrop'
  | 'selDelete'
  | 'selFill'
  | 'selEdit'
  | 'alToGuide'
  | 'alSpace'
  | 'alMove'
  | 'alPixel'
  | 'alMatch'
  | 'alRadial'
  | 'alPath'
  | 'alAuto'
  | 'precNew'
  | 'precMove'
  | 'guideDelete'
  | 'guideCopy'
  | 'precLayoutNew'
  | 'guideEdit'
  | 'guideGroup'
  | 'rulerOrigin'
  | 'rulerSettings'
  | 'gridSettings'
  | 'scaleSettings'
  | 'calibrateScale'
  | 'printSettings'
  | 'measureNew'
  | 'measureEdit'
  | 'measureDelete'
  | 'dimensionCreate'
  | 'clipCut'
  | 'clipPaste'
  | 'pasteInto'
  | 'pasteOutside'
  | 'pasteAt'
  | 'pasteObject'
  | 'pasteTransform'
  | 'layerCut'
  | 'advancedDuplicate'
  | 'stepRepeat'
  | 'linearArray'
  | 'gridArray'
  | 'radialArray'
  | 'againTransform'
  | 'againCopy'
  | 'smartConvert'
  | 'placeEmbedded'
  | 'placeLinked'
  | 'smartEdit'
  | 'smartSave'
  | 'smartReplace'
  | 'smartCopy'
  | 'smartRelink'
  | 'smartUpdate'
  | 'smartAll'
  | 'smartEmbed'
  | 'smartLink'
  | 'smartReset'
  | 'smartScale'
  | 'smartRotation'
  | 'smartPerspective'
  | 'smartSize'
  | 'paletteEdit'
  | 'themeStudio'
  | 'gradientEdit'
  | 'harmonyApply'
  | 'chromaAssign'
  | 'chromaConvert'
  | 'chromaPoints'
  | 'chEdit'
  | 'chCalc'
  | 'chPaint'
  | 'luMask'
  | 'luStudio'
  | 'luExposure'
  | 'cpStudio'
  | 'cpAlign'
  | 'cpBlend'
  | 'luFreeze'
  | 'chLab'
  | 'chMask'
  | 'chApply'
  | 'chSplit'
  | 'chMerge'
  | 'smartFilters'
  | 'smartRename'
  | 'smartRaster'
  | 'layerStyle'
  | 'copyStyle'
  | 'pasteStyle'
  | 'pasteStyles'
  | 'clearStyle'
  | 'disableStyles'
  | 'enableStyles'
  | 'scaleStyle'
  | 'globalLight'
  | 'toggleStyle'
  | 'removeStyleFx'
  | 'applyStyle'
  | 'duplicateStyleFx'
  | 'addStyleFx'
  | 'changeBlendIf'
  | 'changeBlendRange'
  | 'changeBlendChannel'
  | 'toggleBlendChannel'
  | 'splitBlend'
  | 'resetRange'
  | 'resetBlending'
  | 'applyBlendPreset'
  | 'advancedBlend'
  | 'updateGroupBlend'
  | 'changeSeed'
  | 'linkLayers'
  | 'unlinkLayers'
  | 'unlinkActive'
  | 'unlinkGroup'
  | 'clearLinks'
  | 'updateLink'
  | 'extendLink'
  | 'mergeLinks'
  | 'moveLinked'
  | 'transformLinked'
  | 'ajCreate'
  | 'ajEdit'
  | 'ajReset'
  | 'ajPreset'
  | 'ajAuto'
  | 'ajPaste'
  | 'cxDuplicate'
  | 'cxConvert'
  | 'cxEdit'
  | 'cxFit'
  | 'cxFill'
  | 'cxCenter'
  | 'cxReset'
  | 'cxOutput'
  | 'createClip'
  | 'releaseClip'
  | 'releaseChain'
  | 'reorderClip'
  | 'moveChain'
  | 'changeBase'
  | 'rasterChain'
  | 'fillOpacity'
  | 'effectLock'
  | 'transformLock'
  | 'addEffect'
  | 'changeEffect'
  | 'duplicateEffect'
  | 'removeEffect'
  | 'disableEffect'
  | 'enableEffect'
  | 'reorderEffect'
  | 'resetEffect'
  | 'disableEffects'
  | 'clearEffects'
  | 'createComp'
  | 'applyComp'
  | 'updateComp'
  | 'duplicateComp'
  | 'deleteComp'
  | 'renameComp'
  | 'restoreComp'
  | 'pasteProperties'
  | 'pasteEffects'
  | 'pasteAppearance'
  | 'rasterizeLayer'
  | 'rasterizeEffects'
  | 'rasterizeTransform'
  | 'rasterizeNew'
  | 'groupComposition'
  | 'size'
  | 'canvasSize'
  | 'changePPI'
  | 'cropImage'
  | 'perspectiveCrop'
  | 'straighten'
  | 'rotateImage'
  | 'flipCanvas'
  | 'trimImage'
  | 'revealAll'
  | 'canvasExtension'
  | 'resampleImage'
  | StackCommand['action']
  | 'freeTransform'
  | 'moveLayer'
  | 'duplicateMove'
  | 'transformScale'
  | 'transformRotate'
  | 'flipX'
  | 'flipY'
  | 'transformSkew'
  | 'distort'
  | 'perspective'
  | 'resetTransform'
  | 'alignLayers'
  | 'spaceLayers'
  | 'renameDocument'
  | 'documentProperties'
  | 'restoreSnapshot'
  | 'batch'
export const registry = {
  cwNew: 'cwNew',
  cwAdd: 'cwAdd',
  cwSubtract: 'cwSubtract',
  cwIntersect: 'cwIntersect',
  cwSimilar: 'cwSimilar',
  cwGrow: 'cwGrow',
  cwBackground: 'cwBackground',
  cwClear: 'cwClear',
  cwDrag: 'cwDrag',
  cwLoad: 'cwLoad',
  qsReplace: 'qsReplace',
  qsAdd: 'qsAdd',
  qsSubtract: 'qsSubtract',
  qsClear: 'qsClear',
  qsClearFG: 'qsClearFG',
  qsClearBG: 'qsClearBG',
  qsRefine: 'qsRefine',
  qsApply: 'qsApply',
  qsLoad: 'qsLoad',
  qsEnhance: 'qsEnhance',
  crApply: 'crApply',
  crAdd: 'crAdd',
  crSubtract: 'crSubtract',
  crIntersect: 'crIntersect',
  crUseHue: 'crUseHue',
  crUseSat: 'crUseSat',
  crUseHigh: 'crUseHigh',
  crUseMid: 'crUseMid',
  crUseLow: 'crUseLow',
  crUseAlpha: 'crUseAlpha',
  crUseKey: 'crUseKey',
  crLoad: 'crLoad',
  moExpand: 'moExpand',
  moContract: 'moContract',
  moSmooth: 'moSmooth',
  moBorder: 'moBorder',
  moDilate: 'moDilate',
  moErode: 'moErode',
  moOpen: 'moOpen',
  moClose: 'moClose',
  moGradient: 'moGradient',
  moBand: 'moBand',
  moFeather: 'moFeather',
  moContrast: 'moContrast',
  moShift: 'moShift',
  moThreshold: 'moThreshold',
  moIslands: 'moIslands',
  moHoles: 'moHoles',
  moDefringe: 'moDefringe',
  moWhite: 'moWhite',
  moBlack: 'moBlack',
  moTitle: 'moTitle',
  moCleanup: 'moCleanup',
  smTitle: 'smTitle',
  smMask: 'smMask',
  mxDensity: 'mxDensity',
  mxFeather: 'mxFeather',
  mxTransform: 'mxTransform',
  mxRotate: 'mxRotate',
  mxFlip: 'mxFlip',
  mxDuplicate: 'mxDuplicate',
  mxMove: 'mxMove',
  mxPaste: 'mxPaste',
  mxPasteProps: 'mxPasteProps',
  mxRefine: 'mxRefine',
  mxExpand: 'mxExpand',
  mxContract: 'mxContract',
  mxSmooth: 'mxSmooth',
  mxContrast: 'mxContrast',
  mxShift: 'mxShift',
  vxNew: 'vxNew',
  vxSave: 'vxSave',
  vxDelete: 'vxDelete',
  vxRename: 'vxRename',
  vxClose: 'vxClose',
  vxOpen: 'vxOpen',
  vxPoint: 'vxPoint',
  vxDeletePoint: 'vxDeletePoint',
  vxConvert: 'vxConvert',
  vxDrag: 'vxDrag',
  vxHandle: 'vxHandle',
  vxEdit: 'vxEdit',
  vxTransform: 'vxTransform',
  vxReverse: 'vxReverse',
  vxCombine: 'vxCombine',
  vxSubtract: 'vxSubtract',
  vxIntersect: 'vxIntersect',
  vxExclude: 'vxExclude',
  vxMerge: 'vxMerge',
  vxCreate: 'vxCreate',
  vxRemove: 'vxRemove',
  vxDensity: 'vxDensity',
  vxFeather: 'vxFeather',
  vxCopyTo: 'vxCopyTo',
  vxMove: 'vxMove',
  vxRaster: 'vxRaster',
  vxTrace: 'vxTrace',
  vxSelect: 'vxSelect',
  vxShape: 'vxShape',
  vxDuplicate: 'vxDuplicate',
  vxLink: 'vxLink',
  vxInvert: 'vxInvert',
  vxEnable: 'vxEnable',
  vxReset: 'vxReset',
  vxReorder: 'vxReorder',
  mxGradient: 'mxGradient',
  mxPreset: 'mxPreset',
  mxReset: 'mxReset',
  mxResetTransform: 'mxResetTransform',
  mxResetDensity: 'mxResetDensity',
  mxResetFeather: 'mxResetFeather',
  mxResetAppearance: 'mxResetAppearance',
  lmAdd: 'lmAdd',
  lmTransfer: 'lmTransfer',
  lmApply: 'lmApply',
  lmLink: 'lmLink',
  lmUnlink: 'lmUnlink',
  lmMove: 'lmMove',
  lmPaint: 'lmPaint',
  lmFill: 'lmFill',
  lmEnable: 'lmEnable',
  lmDisable: 'lmDisable',
  lmRefine: 'lmRefine',
  smToggle: 'smToggle',
  smLoadMask: 'smLoadMask',
  smInvertMask: 'smInvertMask',
  smRemoveMask: 'smRemoveMask',
  smNew: 'smNew',
  smNewMask: 'smNewMask',
  fbBlurStroke: 'fbBlurStroke',
  fbGaussianStroke: 'fbGaussianStroke',
  fbSurfaceStroke: 'fbSurfaceStroke',
  fbSharpStroke: 'fbSharpStroke',
  fbPassStroke: 'fbPassStroke',
  fbSmearStroke: 'fbSmearStroke',
  fbPaintStroke: 'fbPaintStroke',
  fbMaskBlur: 'fbMaskBlur',
  fbMaskSharp: 'fbMaskSharp',
  fbMaskSmudge: 'fbMaskSmudge',
  fbCreate: 'fbCreate',
  fbChange: 'fbChange',
  fbReset: 'fbReset',
  rtDodgeStroke: 'rtDodgeStroke',
  rtBurnStroke: 'rtBurnStroke',
  rtDesaturate: 'rtDesaturate',
  rtSaturate: 'rtSaturate',
  rtVibrance: 'rtVibrance',
  rtCreate: 'rtCreate',
  rtLocal: 'rtLocal',
  rtMaskErase: 'rtMaskErase',
  rtEdit: 'rtEdit',
  rtChange: 'rtChange',
  ptSourceAction: 'ptSourceAction',
  ptDestAction: 'ptDestAction',
  ptTransformAction: 'ptTransformAction',
  ptFill: 'ptFill',
  ptInpaint: 'ptInpaint',
  ptRemoval: 'ptRemoval',
  ptNewAction: 'ptNewAction',
  ptRetouchAction: 'ptRetouchAction',
  hlStroke: 'hlStroke',
  hlClick: 'hlClick',
  hlSpotStroke: 'hlSpotStroke',
  hlSkin: 'hlSkin',
  hlDust: 'hlDust',
  hlScratch: 'hlScratch',
  hlObject: 'hlObject',
  hlNew: 'hlNew',
  hlRetouched: 'hlRetouched',
  clStroke: 'clStroke',
  clLine: 'clLine',
  clNew: 'clNew',
  clRetouched: 'clRetouched',
  clMaskStroke: 'clMaskStroke',
  clCrossDoc: 'clCrossDoc',
  brush: 'brush',
  pencil: 'pencil',
  eraser: 'eraser',
  backgroundEraser: 'backgroundEraser',
  magicEraser: 'magicEraser',
  drRestore: 'drRestore',
  drCreate: 'drCreate',
  lpMagnetic: 'lpMagnetic',
  mgAdd: 'mgAdd',
  mgSubtract: 'mgSubtract',
  mgIntersect: 'mgIntersect',
  mgSave: 'mgSave',
  mgLoad: 'mgLoad',
  lasso: 'lasso',
  lpPolygon: 'lpPolygon',
  lpHybrid: 'lpHybrid',
  lpAdd: 'lpAdd',
  lpSubtract: 'lpSubtract',
  lpIntersect: 'lpIntersect',
  lpSave: 'lpSave',
  lpDelete: 'lpDelete',
  lpRename: 'lpRename',
  lpUpdate: 'lpUpdate',
  lpConvert: 'lpConvert',
  lpDuplicate: 'lpDuplicate',
  selNew: 'selNew',
  selAdd: 'selAdd',
  selSubtract: 'selSubtract',
  selIntersect: 'selIntersect',
  selAll: 'selAll',
  selClear: 'selClear',
  selBack: 'selBack',
  selInvert: 'selInvert',
  selMove: 'selMove',
  selTransform: 'selTransform',
  selFeather: 'selFeather',
  selAlpha: 'selAlpha',
  selSave: 'selSave',
  selLoad: 'selLoad',
  selManage: 'selManage',
  selCrop: 'selCrop',
  selDelete: 'selDelete',
  selFill: 'selFill',
  selEdit: 'selEdit',
  alToGuide: 'alToGuide',
  alSpace: 'alSpace',
  alMove: 'alMove',
  alPixel: 'alPixel',
  alMatch: 'alMatch',
  alRadial: 'alRadial',
  alPath: 'alPath',
  alAuto: 'alAuto',
  changeBlendIf: 'changeBlendIf',
  changeBlendRange: 'changeBlendRange',
  changeBlendChannel: 'changeBlendChannel',
  toggleBlendChannel: 'toggleBlendChannel',
  splitBlend: 'splitBlend',
  resetRange: 'resetRange',
  resetBlending: 'resetBlending',
  layerStyle: 'layerStyle',
  copyStyle: 'copyStyle',
  pasteStyle: 'pasteStyle',
  pasteStyles: 'pasteStyles',
  clearStyle: 'clearStyle',
  disableStyles: 'disableStyles',
  enableStyles: 'enableStyles',
  scaleStyle: 'scaleStyle',
  globalLight: 'globalLight',
  toggleStyle: 'toggleStyle',
  removeStyleFx: 'removeStyleFx',
  applyStyle: 'applyStyle',
  duplicateStyleFx: 'duplicateStyleFx',
  addStyleFx: 'addStyleFx',
  smartConvert: 'smartConvert',
  precNew: 'precNew',
  precMove: 'precMove',
  guideDelete: 'guideDelete',
  guideCopy: 'guideCopy',
  precLayoutNew: 'precLayoutNew',
  guideEdit: 'guideEdit',
  guideGroup: 'guideGroup',
  rulerOrigin: 'rulerOrigin',
  rulerSettings: 'rulerSettings',
  gridSettings: 'gridSettings',
  scaleSettings: 'scaleSettings',
  calibrateScale: 'calibrateScale',
  printSettings: 'printSettings',
  measureNew: 'measureNew',
  measureEdit: 'measureEdit',
  measureDelete: 'measureDelete',
  dimensionCreate: 'dimensionCreate',
  clipCut: 'clipCut',
  clipPaste: 'clipPaste',
  pasteInto: 'pasteInto',
  pasteOutside: 'pasteOutside',
  pasteAt: 'pasteAt',
  pasteObject: 'pasteObject',
  pasteTransform: 'pasteTransform',
  layerCut: 'layerCut',
  advancedDuplicate: 'advancedDuplicate',
  stepRepeat: 'stepRepeat',
  linearArray: 'linearArray',
  gridArray: 'gridArray',
  radialArray: 'radialArray',
  againTransform: 'againTransform',
  againCopy: 'againCopy',
  placeEmbedded: 'placeEmbedded',
  placeLinked: 'placeLinked',
  smartEdit: 'smartEdit',
  smartSave: 'smartSave',
  smartReplace: 'smartReplace',
  smartCopy: 'smartCopy',
  smartRelink: 'smartRelink',
  smartUpdate: 'smartUpdate',
  smartAll: 'smartAll',
  smartEmbed: 'smartEmbed',
  smartLink: 'smartLink',
  smartReset: 'smartReset',
  smartScale: 'smartScale',
  smartRotation: 'smartRotation',
  smartPerspective: 'smartPerspective',
  smartSize: 'smartSize',
  paletteEdit: 'paletteEdit',
  themeStudio: 'themeStudio',
  gradientEdit: 'gradientEdit',
  harmonyApply: 'harmonyApply',
  chromaAssign: 'chromaAssign',
  chromaConvert: 'chromaConvert',
  chromaPoints: 'chromaPoints',
  chEdit: 'chEdit',
  chCalc: 'chCalc',
  chPaint: 'chPaint',
  luMask: 'luMask',
  luStudio: 'luStudio',
  luExposure: 'luExposure',
  cpAlign: 'cpAlign',
  cpStudio: 'cpStudio',
  cpBlend: 'cpBlend',
  luFreeze: 'luFreeze',
  chLab: 'chLab',
  chMask: 'chMask',
  chApply: 'chApply',
  chSplit: 'chSplit',
  chMerge: 'chMerge',
  smartFilters: 'smartFilters',
  smartRename: 'smartRename',
  smartRaster: 'smartRaster',
  applyBlendPreset: 'applyBlendPreset',
  advancedBlend: 'advancedBlend',
  updateGroupBlend: 'updateGroupBlend',
  changeSeed: 'changeSeed',
  linkLayers: 'linkLayers',
  unlinkLayers: 'unlinkLayers',
  unlinkActive: 'unlinkActive',
  unlinkGroup: 'unlinkGroup',
  clearLinks: 'clearLinks',
  updateLink: 'updateLink',
  extendLink: 'extendLink',
  mergeLinks: 'mergeLinks',
  moveLinked: 'moveLinked',
  transformLinked: 'transformLinked',
  ajCreate: 'ajCreate',
  ajEdit: 'ajEdit',
  ajReset: 'ajReset',
  ajPreset: 'ajPreset',
  ajAuto: 'ajAuto',
  ajPaste: 'ajPaste',
  cxDuplicate: 'cxDuplicate',
  cxConvert: 'cxConvert',
  cxEdit: 'cxEdit',
  cxFit: 'cxFit',
  cxFill: 'cxFill',
  cxCenter: 'cxCenter',
  cxReset: 'cxReset',
  cxOutput: 'cxOutput',
  createClip: 'createClip',
  releaseClip: 'releaseClip',
  releaseChain: 'releaseChain',
  reorderClip: 'reorderClip',
  moveChain: 'moveChain',
  changeBase: 'changeBase',
  rasterChain: 'rasterChain',
  fillOpacity: 'fillOpacity',
  effectLock: 'effectLock',
  transformLock: 'transformLock',
  addEffect: 'addEffect',
  changeEffect: 'changeEffect',
  duplicateEffect: 'duplicateEffect',
  removeEffect: 'removeEffect',
  disableEffect: 'disableEffect',
  enableEffect: 'enableEffect',
  reorderEffect: 'reorderEffect',
  resetEffect: 'resetEffect',
  disableEffects: 'disableEffects',
  clearEffects: 'clearEffects',
  createComp: 'createComp',
  applyComp: 'applyComp',
  updateComp: 'updateComp',
  duplicateComp: 'duplicateComp',
  deleteComp: 'deleteComp',
  renameComp: 'renameComp',
  restoreComp: 'restoreComp',
  pasteProperties: 'pasteProperties',
  pasteEffects: 'pasteEffects',
  pasteAppearance: 'pasteAppearance',
  rasterizeLayer: 'rasterizeLayer',
  rasterizeEffects: 'rasterizeEffects',
  rasterizeTransform: 'rasterizeTransform',
  rasterizeNew: 'rasterizeNew',
  groupComposition: 'groupComposition',
  freeTransform: 'freeTransform',
  moveLayer: 'moveLayer',
  duplicateMove: 'duplicateMove',
  transformScale: 'transformScale',
  transformRotate: 'transformRotate',
  flipX: 'flipX',
  flipY: 'flipY',
  transformSkew: 'transformSkew',
  distort: 'distort',
  perspective: 'perspective',
  resetTransform: 'resetTransform',
  alignLayers: 'alignLayers',
  spaceLayers: 'spaceLayers',
  size: 'size',
  canvasSize: 'canvasSize',
  changePPI: 'changePPI',
  cropImage: 'cropImage',
  perspectiveCrop: 'perspectiveCrop',
  straighten: 'straighten',
  rotateImage: 'rotateImage',
  flipCanvas: 'flipCanvas',
  trimImage: 'trimImage',
  revealAll: 'revealAll',
  canvasExtension: 'canvasExtension',
  resampleImage: 'resampleImage',
  newLayer: 'newLayer',
  newGroup: 'newGroup',
  insert: 'insert',
  name: 'rename',
  visible: 'visibilityChange',
  opacity: 'opacityChange',
  blendMode: 'blendChange',
  label: 'label',
  attributes: 'properties',
  locked: 'lockChange',
  positionLock: 'positionLock',
  pixelLock: 'pixelLock',
  alphaLock: 'alphaLock',
  lock: 'lockChange',
  duplicateLayer: 'duplicateLayer',
  deleteLayer: 'deleteLayer',
  groupLayers: 'groupLayers',
  ungroup: 'ungroup',
  drop: 'reorder',
  moveUp: 'moveUp',
  moveDown: 'moveDown',
  front: 'front',
  back: 'back',
  mergeDown: 'mergeDown',
  mergeSelected: 'mergeSelected',
  mergeVisible: 'mergeVisible',
  flatten: 'flatten',
  mergedCopy: 'mergedCopy',
  replacePixels: 'replacePixels',
  renameDocument: 'renameDocument',
  documentProperties: 'documentProperties',
  restoreSnapshot: 'restoreSnapshot',
  batch: 'batch',
} as const satisfies Record<Action, TextKey>
function contents({ doc, selected }: EditState) {
  const {
    name,
    layers,
    activeLayerId,
    width,
    height,
    resolution,
    background,
    backgroundColor,
    metadata,
  } = doc
  return {
    marquee: doc.marquee,
    vectors: doc.vectors,
    themeBook: doc.themeBook,
    gradients: doc.gradients,
    palettes: doc.palettes,
    harmony: doc.harmony,
    chroma: doc.chroma,
    channels: doc.channels,
    precision: doc.precision,
    globalLight: doc.globalLight,
    links: doc.links,
    comps: doc.comps,
    activeComp: doc.activeComp,
    name,
    layers,
    activeLayerId,
    width,
    height,
    resolution,
    background,
    backgroundColor,
    metadata,
    selected,
  }
}
type Content = ReturnType<typeof contents>
function apply(state: EditState, content: Content) {
  const { selected, ...data } = content
  return { selected, doc: { ...state.doc, ...data } }
}
const mergeable = new Set<Action>([
  'moveLinked',
  'moveLinked',
  'moveLayer',
  'opacity',
  'blendMode',
  'moveUp',
  'moveDown',
  'label',
  'documentProperties',
])
export class Command implements Reversible<EditState> {
  readonly id = crypto.randomUUID()
  readonly createdAt = Date.now()
  readonly documentId: string
  readonly labelKey: TextKey
  readonly before: Content
  readonly after: Content
  readonly affected: string[]
  readonly regions: Bounds[] = []
  readonly resources = new Set<string>()
  readonly params: { name: string; count: number }
  readonly metadata: { depth: number; gesture?: string }
  private disposed = false
  constructor(
    readonly type: Action,
    source: EditState,
    target: EditState,
    readonly children: readonly Command[] = [],
    gesture?: string,
  ) {
    requireLayer(Object.hasOwn(registry, type) && source.doc.id === target.doc.id, 'historyError')
    this.documentId = source.doc.id
    this.labelKey = registry[type]
    this.before = contents(source)
    if (!children.length) target = { ...target, doc: refresh(source.doc, target.doc) }
    this.after = contents(target)
    const depth = children.reduce((n, c) => Math.max(n, c.metadata.depth + 1), 0)
    requireLayer(
      depth <= 16 && children.every((c) => c.documentId === this.documentId),
      'historyError',
    )
    this.metadata = { depth, gesture }
    const ids = new Set<string>()
    for (const list of [this.before.layers, this.after.layers]) {
      for (const [i, l] of list.entries()) {
        if (l.resourceId) this.resources.add(l.resourceId)
        if (this.before.layers[i] !== this.after.layers[i]) {
          ids.add(l.id)
          if (
            ![
              'name',
              'label',
              'locked',
              'positionLock',
              'pixelLock',
              'alphaLock',
              'transformLock',
              'effectLock',
            ].includes(type)
          )
            this.regions.push(layerBounds(l))
        }
      }
    }
    for (const child of children) for (const id of child.resources) this.resources.add(id)
    if (this.before.links !== this.after.links)
      for (const g of [...(this.before.links ?? []), ...(this.after.links ?? [])])
        for (const id of g.ids) ids.add(id)
    this.affected = [...ids]
    this.params = {
      name:
        target.doc.layers.find((l) => l.id === target.doc.activeLayerId && ids.has(l.id))?.name ??
        source.doc.layers.find((l) => ids.has(l.id))?.name ??
        target.doc.name,
      count: ids.size,
    }
  }
  validate(state: EditState) {
    requireLayer(
      !this.disposed &&
        state.doc.id === this.documentId &&
        state.doc.layers === this.before.layers &&
        state.doc.marquee === this.before.marquee &&
        state.doc.vectors === this.before.vectors &&
        state.doc.themeBook === this.before.themeBook &&
        state.doc.gradients === this.before.gradients &&
        state.doc.palettes === this.before.palettes &&
        state.doc.harmony === this.before.harmony &&
        state.doc.chroma === this.before.chroma &&
        state.doc.channels === this.before.channels &&
        state.doc.precision === this.before.precision &&
        state.doc.globalLight === this.before.globalLight &&
        state.doc.links === this.before.links &&
        state.doc.comps === this.before.comps &&
        state.doc.activeComp === this.before.activeComp &&
        state.doc.name === this.before.name &&
        state.doc.resolution === this.before.resolution,
      'historyError',
    )
    const { channels, marquee, layers } = this.after
    if (channels) {
      const bytes = maskBytes(layers, {
        ...marquee,
        saved: [...(marquee?.saved ?? []), ...streams(channels).map((mask) => ({ mask }))],
      })
      requireLayer(bytes <= 192 * 1024 ** 2, 'tooLarge')
    }
    const tree = new LayerTree(this.after.layers)
    linkIndex(this.after.links, tree)
    new Chains(tree)
    tree.get(this.after.activeLayerId)
    for (const id of this.after.selected) tree.get(id)
    requireLayer(
      this.after.name.trim() &&
        this.after.name.length <= 255 &&
        this.after.resolution > 0 &&
        this.after.resolution <= 100000,
      'historyError',
    )
  }
  execute(state: EditState): EditState {
    this.validate(state)
    if (!this.children.length) return apply(state, this.after)
    return this.children.reduce((s, c) => c.execute(s), state)
  }
  undo(state: EditState): EditState {
    requireLayer(
      !this.disposed &&
        state.doc.id === this.documentId &&
        state.doc.layers === this.after.layers &&
        state.doc.links === this.after.links,
      'historyError',
    )
    return this.children.length
      ? this.children.reduceRight((s, c) => c.undo(s), state)
      : apply(state, this.before)
  }
  redo(state: EditState) {
    return this.execute(state)
  }
  canMerge(other: Command) {
    return (
      !this.children.length &&
      !other.children.length &&
      !!this.metadata.gesture &&
      this.metadata.gesture === other.metadata.gesture &&
      this.type === other.type &&
      mergeable.has(this.type) &&
      this.documentId === other.documentId &&
      this.after.links === other.before.links &&
      this.after.layers === other.before.layers &&
      (this.type === 'moveUp' ||
        this.type === 'moveDown' ||
        this.affected.join() === other.affected.join()) &&
      this.after.selected.join() === other.before.selected.join()
    )
  }
  mergeWith(other: Command, base: EditState) {
    requireLayer(this.canMerge(other), 'historyError')
    return new Command(
      this.type,
      apply(base, this.before),
      apply(base, other.after),
      [],
      this.metadata.gesture,
    )
  }
  estimateMemoryUsage(): number {
    return (
      512 +
      (this.before.vectors === this.after.vectors
        ? 0
        : JSON.stringify(this.after.vectors ?? {}).length * 2) +
      this.after.layers.reduce(
        (n, l) =>
          n +
          (l.vectorMask && !this.before.layers.some((a) => a.vectorMask === l.vectorMask)
            ? JSON.stringify(l.vectorMask).length * 2
            : 0),
        0,
      ) +
      extraBytes(this.before.channels, this.after.channels) +
      selectionCost(this.before.marquee, this.after.marquee) +
      this.after.layers.reduce((sum, l) => {
        const next = l.pasteMask?.pixels
        if (!next || this.before.layers.some((p) => p.pasteMask?.pixels === next)) return sum
        const old = this.before.layers.find((p) => p.id === l.id)?.pasteMask?.pixels
        return (
          sum +
          selectionCost(
            { active: old, saved: [], revision: 0 },
            { active: next, saved: [], revision: 0 },
          )
        )
      }, 0) +
      this.params.name.length * 2 +
      (this.before.precision === this.after.precision
        ? 0
        : JSON.stringify(this.after.precision ?? {}).length * 2) +
      (this.before.layers.length + this.after.layers.length) * 8 +
      this.affected.length * 320 +
      (this.before.links === this.after.links
        ? 0
        : JSON.stringify(this.after.links ?? []).length * 2) +
      (this.before.comps === this.after.comps
        ? 0
        : (this.after.comps ?? []).reduce(
            (n, c) => n + (this.before.comps?.includes(c) ? 0 : JSON.stringify(c).length * 2),
            0,
          )) +
      this.regions.length * 48 +
      this.children.reduce((n, c) => n + c.estimateMemoryUsage(), 0)
    )
  }
  dispose() {
    this.disposed = true
    for (const child of this.children) child.dispose()
  }
}
export function layerEdit(source: EditState, stack: StackCommand, gesture?: string) {
  requireLayer(
    stack.before.layers === source.doc.layers && stack.before.links === source.doc.links,
    'historyError',
  )
  const { selected, layers, activeLayerId, links } = stack.after
  let type: Action = stack.action
  if (['drop', 'moveUp', 'moveDown', 'front', 'back'].includes(type)) {
    const impact = clipImpact(source.doc.layers, layers)
    if (impact.changed || impact.released) type = 'changeBase'
    else if (
      source.doc.layers.some(
        (l) => l.clip && (source.selected.includes(l.id) || source.selected.includes(l.clip.base)),
      )
    )
      type = source.doc.layers.some((l) => l.clip && source.selected.includes(l.clip.base))
        ? 'moveChain'
        : 'reorderClip'
  }
  return new Command(
    type,
    source,
    { selected, doc: { ...source.doc, links, layers, activeLayerId } },
    [],
    gesture,
  )
}
export function documentEdit(state: EditState, name: string, resolution: number) {
  name = name.trim()
  if (name === state.doc.name && state.doc.resolution === resolution) return
  return new Command(
    resolution === state.doc.resolution ? 'renameDocument' : 'documentProperties',
    state,
    { selected: state.selected, doc: { ...state.doc, name, resolution } },
  )
}
