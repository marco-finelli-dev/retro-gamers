import {
  defineBlockObject,
  defineSchema,
  EditorProvider,
  PortableTextEditable,
  useEditor,
  useEditorSelector,
  type AnnotationPath,
  type EditorSelection,
  type PortableTextBlock,
  type PortableTextObject,
  type RenderAnnotationFunction,
  type RenderDecoratorFunction,
  type RenderListItemFunction,
  type RenderStyleFunction,
} from '@portabletext/editor';
import { EventListenerPlugin, NodePlugin } from '@portabletext/editor/plugins';
import * as selectors from '@portabletext/editor/selectors';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { getToolbarStyle, getDecoratorPressed, getMenuFocusIndex } from './editor-toolbar-ui';
import { urlFor } from '../../lib/image';
import type { AiTransparency } from '../../lib/article-ai-transparency';
import {
  getYouTubeThumbnailUrl,
  normalizeYouTubeVideoUrl,
} from '../../lib/youtube-video';
import type {
  EditorialArticleCapabilities,
  EditorialArticleWorkflow,
  EditorialWorkflowTransitionPermissions,
} from '../../lib/editorial/types';

type ArticleType =
  | 'review'
  | 'article'
  | 'guide'
  | 'interview'
  | 'news'
  | 'feature'
  | 'memories'
  | 'hardware';

type ArticleLanguage = 'it' | 'en';

type MediaFormat =
  | 'cartridge'
  | 'floppy'
  | 'tape'
  | 'cdrom'
  | 'gdrom'
  | 'dvdrom'
  | 'hucard'
  | 'arcade_pcb'
  | 'digital'
  | 'other';

type RatingField = 'grafica' | 'sonoro' | 'giocabilita' | 'longevita' | 'overall';
type RelationKind =
  | 'categories'
  | 'editorialSeries'
  | 'relatedArticles'
  | 'platforms'
  | 'creators'
  | 'genres'
  | 'developers'
  | 'publishers'
  | 'manufacturer'
  | 'modes'
  | 'series'
  | 'translationOf';
type ReferenceAnnotationName =
  | 'internalLink'
  | 'platformLink'
  | 'creatorLink'
  | 'companyLink'
  | 'taxonomyLink';
type AnnotationName = ReferenceAnnotationName | 'link' | 'pageLink';
type ImageDisplayMode = 'cover' | 'contain' | 'wide' | 'natural';

type BodyImageAssetReference = {
  _type?: 'reference';
  _ref?: string;
};

type BodyImageBlock = PortableTextObject & {
  _type: 'image';
  asset?: BodyImageAssetReference | EditableArticleBodyImageAsset | null;
  crop?: Record<string, unknown>;
  hotspot?: Record<string, unknown>;
  alt?: string;
  caption?: string;
  displayMode?: string;
  isWide?: boolean;
};

type QuoteBlock = PortableTextObject & {
  _type: 'quote';
  content: PortableTextBlock[];
  attribution?: string;
  source?: string;
};

type ImageRowLayout = 'standard' | 'uniformHeight';

type ImageRowItem = Record<string, unknown> & {
  _key?: string;
  image?: BodyImageBlock | null;
  alt?: string;
  caption?: string;
  displayMode?: string;
};

type ImageRowBlock = PortableTextObject & {
  _type: 'imageRow';
  images?: ImageRowItem[];
  groupCaption?: string;
  layout?: string;
};

type VideoBlock = PortableTextObject & {
  _type: 'video';
  url?: string;
  title?: string;
};

type VideoRowItem = Record<string, unknown> & {
  _key?: string;
  url?: string;
  title?: string;
  caption?: string;
};

type VideoRowBlock = PortableTextObject & {
  _type: 'videoRow';
  videos?: VideoRowItem[];
  groupCaption?: string;
};

type AsideTone = 'neutral' | 'info' | 'highlight';

type AsideBoxBlock = PortableTextObject & {
  _type: 'asideBox';
  title?: string;
  content?: PortableTextBlock[];
  tone?: string;
};

type AffiliateProductsBlock = PortableTextObject & {
  _type: 'affiliateProductsBlock';
  productKeys?: string[];
};

type EditableArticleBodyImageAsset = {
  id: string;
  url: string;
  originalFilename: string;
  mimeType: string;
  size: number | null;
  dimensions: {
    width: number | null;
    height: number | null;
    aspectRatio: number | null;
  } | null;
};

type EditableArticleReference = {
  id: string;
  type: 'category' | 'platform' | 'creator' | 'taxonomy' | 'article' | 'playableClassic' | 'emulatorTool';
  label: string;
  slug: string;
  language: ArticleLanguage | null;
  secondaryLabel: string;
  key?: string;
};

type EditableArticleAuthor = {
  _id: string;
  name: string;
  nickname: string;
  displayName: 'real' | 'nickname';
  label: string;
  role: string;
  slug: string;
} | null;

type EditableArticleFeaturedImageAsset = {
  _id: string;
  url: string;
  originalFilename: string;
  size: number | null;
  mimeType: string;
  metadata: {
    dimensions: {
      width: number | null;
      height: number | null;
      aspectRatio: number | null;
    } | null;
  };
};

type EditableArticleFeaturedImage = {
  _type: 'image';
  alt: string;
  crop: Record<string, unknown> | null;
  hotspot: Record<string, unknown> | null;
  asset: EditableArticleFeaturedImageAsset | null;
} | null;

type EditableArticleGameInfo = {
  releaseYear: number | null;
  mediaFormat: MediaFormat[];
  cover: EditableArticleFeaturedImage;
};

type EditableArticleRating = Record<RatingField, number | null> & {
  summary: string;
};

type MonetizationProductType =
  | 'book'
  | 'hardware'
  | 'accessory'
  | 'software'
  | 'gadget'
  | 'service'
  | 'other';

type MonetizationPriority = 'low' | 'medium' | 'high';

type EditableArticleMonetizationOffer = {
  _key?: string;
  label: string;
  retailer: string;
  affiliateUrl: string;
  affiliateLabel: string;
  priceLabel: string;
  isPrimary: boolean;
  isActive: boolean;
};

type EditableArticleMonetizationProduct = {
  _key?: string;
  name: string;
  productType: MonetizationProductType | '';
  description: string;
  offers: EditableArticleMonetizationOffer[];
};

type EditableArticleMonetization = {
  isAffiliate: boolean;
  productType: MonetizationProductType | '';
  affiliateUrl: string;
  affiliateLabel: string;
  affiliateDescription: string;
  priceLabel: string;
  disclaimer: string;
  priority: MonetizationPriority | '';
  products: EditableArticleMonetizationProduct[];
};

type EditableArticle = {
  _id: string;
  _rev: string;
  rootDocumentId: string;
  documentSource: 'draft' | 'published';
  documentLifecycle: 'draft' | 'revision_draft' | 'published' | 'missing';
  title: string;
  subtitle: string;
  cardExcerpt: string;
  excerpt: string;
  seoTitle: string;
  aiTransparency: AiTransparency;
  aiTransparencyNote: string;
  type: ArticleType;
  language: ArticleLanguage;
  slug: string;
  reviewStatus: string;
  lastUpdated: string | null;
  promoteOnUpdate: boolean;
  featuredUntil: string | null;
  monetization: EditableArticleMonetization | null;
  content: PortableTextBlock[];
  author: EditableArticleAuthor;
  featuredImage: EditableArticleFeaturedImage;
  categories: EditableArticleReference[];
  editorialSeries: EditableArticleReference[];
  relatedArticles: EditableArticleReference[];
  platforms: EditableArticleReference[];
  creators: EditableArticleReference[];
  genres: EditableArticleReference[];
  developers: EditableArticleReference[];
  publishers: EditableArticleReference[];
  manufacturer: EditableArticleReference[];
  modes: EditableArticleReference[];
  series: EditableArticleReference[];
  translationOf: EditableArticleReference | null;
  gameInfo: EditableArticleGameInfo;
  rating: EditableArticleRating;
  pros: string[];
  cons: string[];
  hasEditorialSeries: boolean;
  seriesOrder: number | null;
  seriesLabel: string;
};

type EditorialCommentAuthor = {
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
};

type EditorialComment = {
  id: string;
  parentId: string | null;
  body: string;
  status: 'open' | 'resolved';
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: EditorialCommentAuthor | null;
  resolvedBy: EditorialCommentAuthor | null;
  canResolve: boolean;
};

type Labels = {
  title: string;
  subtitle: string;
  content: string;
  sidebar: string;
  settingsButton: string;
  settingsButtonActive: string;
  preview: string;
  closeSettings: string;
  mobileEditingNotice: string;
  backToArticles: string;
  exitConfirmTitle: string;
  exitConfirmText: string;
  exitSaveAndClose: string;
  exitWithoutSaving: string;
  exitCancel: string;
  unsavedChangesTitle: string;
  unsavedChangesText: string;
  unsavedChangesSave: string;
  draftStatus: string;
  inspectorArticle: string;
  aiTransparency: string;
  aiTransparencyNone: string;
  aiTransparencyTranslation: string;
  aiTransparencySections: string;
  aiTransparencyLegacy: string;
  aiTransparencyNote: string;
  inspectorPublishing: string;
  lastUpdated: string;
  lastUpdatedHelp: string;
  promoteOnUpdate: string;
  promoteOnUpdateHelp: string;
  featuredUntil: string;
  featuredUntilHelp: string;
  inspectorMonetization: string;
  monetizationIsAffiliate: string;
  monetizationIsAffiliateHelp: string;
  monetizationProductType: string;
  monetizationProductTypePlaceholder: string;
  monetizationProductTypeBook: string;
  monetizationProductTypeHardware: string;
  monetizationProductTypeAccessory: string;
  monetizationProductTypeSoftware: string;
  monetizationProductTypeGadget: string;
  monetizationProductTypeService: string;
  monetizationProductTypeOther: string;
  monetizationProducts: string;
  monetizationProductsHelp: string;
  monetizationProductTitle: string;
  monetizationProductName: string;
  monetizationProductNamePlaceholder: string;
  monetizationProductDescription: string;
  monetizationOffers: string;
  monetizationOfferTitle: string;
  monetizationOfferLabel: string;
  monetizationOfferLabelPlaceholder: string;
  monetizationRetailer: string;
  monetizationRetailerPlaceholder: string;
  monetizationOfferUrl: string;
  monetizationOfferUrlHelp: string;
  monetizationOfferCta: string;
  monetizationOfferCtaPlaceholder: string;
  monetizationOfferPriceLabel: string;
  monetizationOfferPrimary: string;
  monetizationOfferActive: string;
  monetizationAddProduct: string;
  monetizationRemoveProduct: string;
  monetizationAddOffer: string;
  monetizationRemoveOffer: string;
  monetizationMoveUp: string;
  monetizationMoveDown: string;
  insertAffiliateProducts: string;
  editAffiliateProducts: string;
  updateAffiliateProducts: string;
  removeAffiliateProducts: string;
  affiliateProductsMenu: string;
  affiliateProductsRemoveConfirm: string;
  affiliateProductsSelectLabel: string;
  affiliateProductsEmpty: string;
  affiliateProductsNoSelection: string;
  affiliateProductsMissingProduct: string;
  affiliateProductsOfferCountSingular: string;
  affiliateProductsOfferCountPlural: string;
  affiliateProductsBlock: string;
  affiliateProductsBlockHeader: string;
  inspectorSeo: string;
  inspectorRelations: string;
  inspectorFeaturedImage: string;
  inspectorReview: string;
  inspectorWorkflow: string;
  inspectorEditorialComments: string;
  editorialCommentsLoading: string;
  editorialCommentsError: string;
  editorialCommentsEmpty: string;
  editorialCommentsOpen: string;
  editorialCommentsResolved: string;
  editorialCommentsReplies: string;
  editorialCommentsFallbackAuthor: string;
  editorialCommentsAdd: string;
  editorialCommentsReply: string;
  editorialCommentsResolve: string;
  editorialCommentsPlaceholder: string;
  editorialCommentsReplyPlaceholder: string;
  editorialCommentsCancel: string;
  editorialCommentsSave: string;
  editorialCommentsSaveReply: string;
  editorialCommentsSaving: string;
  editorialCommentsResolving: string;
  editorialCommentsBodyRequired: string;
  editorialCommentsCreateError: string;
  editorialCommentsReplyError: string;
  editorialCommentsResolveError: string;
  editorialCommentsTargetMissing: string;
  workflowStatus: string;
  workflowStatusDraft: string;
  workflowStatusSubmitted: string;
  workflowStatusChangesRequested: string;
  workflowStatusApproved: string;
  workflowStatusPublished: string;
  workflowSubmittedAt: string;
  workflowReviewedAt: string;
  documentActions: string;
  workflowSubmit: string;
  workflowRequestChanges: string;
  workflowApprove: string;
  workflowSubmitConfirm: string;
  workflowRequestChangesConfirm: string;
  workflowApproveConfirm: string;
  workflowUpdating: string;
  workflowSubmitSuccess: string;
  workflowRequestChangesSuccess: string;
  workflowApproveSuccess: string;
  workflowDirtyBlocked: string;
  publishRevision: string;
  publishRevisionConfirm: string;
  publishRevisionUpdating: string;
  publishRevisionSuccess: string;
  publishRevisionGenericError: string;
  workflowConflict: string;
  workflowForbidden: string;
  workflowNotFound: string;
  workflowGenericError: string;
  featuredImageCurrent: string;
  featuredImageEmpty: string;
  featuredImageUploading: string;
  featuredImageReplace: string;
  featuredImageRemove: string;
  featuredImageRemoving: string;
  featuredImageUploaded: string;
  featuredImageRemoved: string;
  featuredImageAlt: string;
  featuredImageAltWarning: string;
  featuredImageFormats: string;
  featuredImageChooseFile: string;
  featuredImageDropFile: string;
  featuredImageNewPreview: string;
  featuredImageFileReady: string;
  featuredImageCancelSelection: string;
  featuredImageInvalidType: string;
  featuredImageInvalidSize: string;
  featuredImageMissingFile: string;
  featuredImageConflict: string;
  featuredImageGenericError: string;
  featuredImageRemoveConfirm: string;
  featuredImageMetadataUnavailable: string;
  featuredImageAssetId: string;
  inspectorGameCover: string;
  gameCoverCurrent: string;
  gameCoverEmpty: string;
  gameCoverUploading: string;
  gameCoverReplace: string;
  gameCoverRemove: string;
  gameCoverRemoving: string;
  gameCoverUploaded: string;
  gameCoverRemoved: string;
  gameCoverAlt: string;
  gameCoverAltWarning: string;
  gameCoverFormats: string;
  gameCoverChooseFile: string;
  gameCoverDropFile: string;
  gameCoverNewPreview: string;
  gameCoverFileReady: string;
  gameCoverCancelSelection: string;
  gameCoverRemoveConfirm: string;
  gameCoverGenericError: string;
  cardExcerpt: string;
  excerpt: string;
  seoTitle: string;
  type: string;
  typeChangeConfirmTitle: string;
  typeChangeConfirmText: string;
  typeChangeCancel: string;
  typeChangeConfirm: string;
  language: string;
  slug: string;
  author: string;
  authorMissing: string;
  authorChangeSaved: string;
  authorChangeUpdating: string;
  authorChangeSaveFirst: string;
  authorChangeForbidden: string;
  authorChangeConflict: string;
  authorChangeDraftRequired: string;
  authorChangePartialFailure: string;
  authorChangeGenericError: string;
  classificationSection: string;
  relationsSection: string;
  categories: string;
  editorialSeries: string;
  relatedArticles: string;
  platforms: string;
  creators: string;
  genres: string;
  developers: string;
  publishers: string;
  manufacturer: string;
  modes: string;
  gameSeries: string;
  translationOf: string;
  relationSearchPlaceholder: string;
  relationLoading: string;
  relationNoResults: string;
  relationSearchError: string;
  relationRemoveValue: string;
  platformsRecommended: string;
  creatorsRecommended: string;
  developersRecommended: string;
  publishersRecommended: string;
  manufacturerRecommended: string;
  gameData: string;
  releaseYear: string;
  mediaFormat: string;
  multiSelectPlaceholder: string;
  multiSelectRemoveValue: string;
  ratingSection: string;
  grafica: string;
  sonoro: string;
  giocabilita: string;
  longevita: string;
  overall: string;
  ratingSummary: string;
  overallWarning: string;
  pros: string;
  cons: string;
  addItem: string;
  removeItem: string;
  moveUp: string;
  moveDown: string;
  emptyListItem: string;
  editorialSeriesReadOnly: string;
  seriesOrder: string;
  seriesLabel: string;
  save: string;
  saving: string;
  saved: string;
  autosaveSaving: string;
  autosaveSaved: string;
  autosaveError: string;
  conflict: string;
  genericError: string;
  manualSave: string;
  counters: string;
  toolbarStructure: string;
  mixedStyles: string;
  insertMedia: string;
  insertBlocks: string;
  toolbarText: string;
  toolbarLink: string;
  toolbarInsert: string;
  blockStyle: string;
  normal: string;
  h2: string;
  h3: string;
  quote: string;
  bullet: string;
  number: string;
  bold: string;
  italic: string;
  externalLink: string;
  linkPrompt: string;
  internalLink: string;
  platformLink: string;
  creatorLink: string;
  companyLink: string;
  taxonomyLink: string;
  pageLink: string;
  insertImage: string;
  insertImageRow: string;
  insertVideo: string;
  insertVideoRow: string;
  editVideo: string;
  updateVideo: string;
  removeVideo: string;
  videoMenu: string;
  videoRemoveConfirm: string;
  videoUrl: string;
  videoTitle: string;
  videoUrlRequired: string;
  videoUrlInvalid: string;
  videoUntitled: string;
  videoPreview: string;
  videoCaption: string;
  editVideoRow: string;
  updateVideoRow: string;
  removeVideoRow: string;
  videoRowMenu: string;
  videoRowRemoveConfirm: string;
  videoRowItems: string;
  videoRowItemSettings: string;
  videoRowAddVideo: string;
  videoRowRemoveVideo: string;
  videoRowMoveLeft: string;
  videoRowMoveRight: string;
  videoRowMissingVideos: string;
  videoRowMaxCount: string;
  videoRowGroupCaption: string;
  insertAsideBox: string;
  editAsideBox: string;
  updateAsideBox: string;
  removeAsideBox: string;
  asideBoxMenu: string;
  asideBoxRemoveConfirm: string;
  asideTitle: string;
  asideTone: string;
  asideToneNeutral: string;
  asideToneInfo: string;
  asideToneHighlight: string;
  asideContent: string;
  asideContentHelp: string;
  asideEmptyContent: string;
  editImageRow: string;
  updateImageRow: string;
  removeImageRow: string;
  imageRowMenu: string;
  imageRowRemoveConfirm: string;
  imageRowChooseFiles: string;
  imageRowDropFiles: string;
  imageRowFormats: string;
  imageRowSelectedImages: string;
  imageRowImageSettings: string;
  imageRowAddImages: string;
  imageRowRemoveImage: string;
  imageRowMoveLeft: string;
  imageRowMoveRight: string;
  imageRowMinCount: string;
  imageRowMaxCount: string;
  imageRowMissingImages: string;
  imageRowUploading: string;
  imageRowUploadFailed: string;
  imageRowReady: string;
  imageRowLayout: string;
  imageRowLayoutStandard: string;
  imageRowLayoutUniformHeight: string;
  imageRowGroupCaption: string;
  editImage: string;
  updateImage: string;
  removeImage: string;
  replaceImage: string;
  bodyImageDragHandle: string;
  bodyImageMenu: string;
  bodyImageCurrent: string;
  bodyImageNew: string;
  bodyImageAlt: string;
  bodyImageAltWarning: string;
  bodyImageCaption: string;
  bodyImageDisplayMode: string;
  bodyImageDisplayCover: string;
  bodyImageDisplayContain: string;
  bodyImageDisplayWide: string;
  bodyImageDisplayNatural: string;
  bodyImageFormats: string;
  bodyImageChooseFile: string;
  bodyImageDropFile: string;
  bodyImageReady: string;
  bodyImageUploading: string;
  bodyImageUploadFailed: string;
  bodyImageMissingFile: string;
  bodyImageInvalidType: string;
  bodyImageCancelSelection: string;
  bodyImageNoPreview: string;
  bodyImageRemoveConfirm: string;
  bodyImageOrphanNotice: string;
  annotationCurrentTarget: string;
  annotationRemove: string;
  annotationApply: string;
  annotationClose: string;
  annotationNoSelection: string;
  pageLinkSelectPlaceholder: string;
  preservedObject: string;
  image: string;
  imageRow: string;
  video: string;
  videoRow: string;
  asideBox: string;
  imageBlockHeader: string;
  videoBlockHeader: string;
  videoRowBlockHeader: string;
  asideBoxHeader: string;
  insertDivider: string;
  dividerOptions: string;
  removeDivider: string;
  insertQuote: string;
  editQuote: string;
  updateQuote: string;
  removeQuote: string;
  quoteRemoveConfirm: string;
  quoteText: string;
  quoteHelp: string;
  quoteRequired: string;
  quoteAttribution: string;
  quoteSource: string;

  unsupportedObject: string;
  cardExcerptWarning: string;
  excerptWarning: string;
  seoTitleHint: string;
};

type Props = {
  article: EditableArticle;
  lang: ArticleLanguage;
  articlesHref: string;
  previewHref: string;
  saveEndpoint: string;
  workflow: EditorialArticleWorkflow;
  workflowPermissions: EditorialWorkflowTransitionPermissions;
  capabilities: EditorialArticleCapabilities;
  labels: Labels;
};

const articleTypes: ArticleType[] = [
  'review',
  'article',
  'guide',
  'interview',
  'news',
  'feature',
  'memories',
  'hardware',
];

const languages: ArticleLanguage[] = ['it', 'en'];
const mediaFormatOptions: MediaFormat[] = [
  'cartridge',
  'floppy',
  'tape',
  'cdrom',
  'gdrom',
  'dvdrom',
  'hucard',
  'arcade_pcb',
  'digital',
  'other',
];
const ratingFields: RatingField[] = ['grafica', 'sonoro', 'giocabilita', 'longevita', 'overall'];
const monetizationProductTypes: MonetizationProductType[] = [
  'book',
  'hardware',
  'accessory',
  'software',
  'gadget',
  'service',
  'other',
];
const ratingSelectValues = Array.from({ length: 19 }, (_, index) => 1 + index * 0.5);
const releaseYearSelectValues = Array.from({ length: 91 }, (_, index) => 2050 - index);
const allowedFeaturedImageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const allowedBodyImageMimeTypes = new Set([...allowedFeaturedImageMimeTypes, 'image/gif']);
const featuredImageMaxFileSize = 5 * 1024 * 1024;
const imageDisplayModes: ImageDisplayMode[] = ['cover', 'contain', 'wide', 'natural'];
const imageRowLayouts: ImageRowLayout[] = ['standard', 'uniformHeight'];
const asideTones: AsideTone[] = ['neutral', 'info', 'highlight'];
const imageRowMinImages = 2;
const imageRowMaxImages = 8;
const videoRowMinVideos = 1;
const videoRowMaxVideos = 2;
const referenceAnnotationControls: Array<{
  name: ReferenceAnnotationName;
  icon: string;
}> = [
  { name: 'internalLink', icon: '📄' },
  { name: 'platformLink', icon: '🖥️' },
  { name: 'creatorLink', icon: '👤' },
  { name: 'companyLink', icon: '🏢' },
  { name: 'taxonomyLink', icon: '🏷️' },
];
const contextualLinkAnnotationOrder: AnnotationName[] = [
  'link',
  'internalLink',
  'platformLink',
  'pageLink',
  'taxonomyLink',
  'creatorLink',
  'companyLink',
];
const pageLinkOptions: Array<{ label: string; path: string }> = [
  { label: 'Home IT', path: '/' },
  { label: 'Home EN', path: '/en/' },
  { label: 'Recensioni IT', path: '/recensioni/' },
  { label: 'Reviews EN', path: '/en/reviews/' },
  { label: 'Speciali IT', path: '/speciali/' },
  { label: 'Features EN', path: '/en/features/' },
  { label: 'Guide IT', path: '/guide/' },
  { label: 'Guides EN', path: '/en/guides/' },
  { label: 'Memories IT', path: '/memories/' },
  { label: 'Memories EN', path: '/en/memories/' },
  { label: 'Archivio IT', path: '/archivio/' },
  { label: 'Archive EN', path: '/en/archive/' },
  { label: 'Piattaforme IT', path: '/piattaforme/' },
  { label: 'Platforms EN', path: '/en/platforms/' },
  { label: 'Console IT', path: '/piattaforme/console/' },
  { label: 'Consoles EN', path: '/en/platforms/consoles/' },
  { label: 'Computer IT', path: '/piattaforme/computer/' },
  { label: 'Computers EN', path: '/en/platforms/computers/' },
  { label: 'Arcade IT', path: '/piattaforme/arcade/' },
  { label: 'Arcade EN', path: '/en/platforms/arcade/' },
  { label: 'Hardware IT', path: '/hardware/' },
  { label: 'Hardware EN', path: '/en/hardware/' },
];

const mediaFormatLabels: Record<ArticleLanguage, Record<MediaFormat, string>> = {
  it: {
    cartridge: 'Cartuccia',
    floppy: 'Floppy disk',
    tape: 'Cassetta / tape',
    cdrom: 'CD-ROM',
    gdrom: 'GD-ROM',
    dvdrom: 'DVD-ROM',
    hucard: 'HuCard',
    arcade_pcb: 'PCB arcade',
    digital: 'Digitale',
    other: 'Altro',
  },
  en: {
    cartridge: 'Cartridge',
    floppy: 'Floppy disk',
    tape: 'Tape',
    cdrom: 'CD-ROM',
    gdrom: 'GD-ROM',
    dvdrom: 'DVD-ROM',
    hucard: 'HuCard',
    arcade_pcb: 'Arcade PCB',
    digital: 'Digital',
    other: 'Other',
  },
};

const annotationSchema = [
  {
    name: 'link',
    fields: [{ name: 'href', type: 'string' }],
  },
  {
    name: 'internalLink',
    fields: [{ name: 'reference', type: 'object' }],
  },
  {
    name: 'platformLink',
    fields: [{ name: 'reference', type: 'object' }],
  },
  {
    name: 'pageLink',
    fields: [{ name: 'path', type: 'string' }],
  },
  {
    name: 'taxonomyLink',
    fields: [{ name: 'reference', type: 'object' }],
  },
  {
    name: 'creatorLink',
    fields: [{ name: 'reference', type: 'object' }],
  },
  {
    name: 'companyLink',
    fields: [{ name: 'reference', type: 'object' }],
  },
];

const imageBlockObjectSchema = {
  name: 'image',
  fields: [
    { name: 'asset', type: 'object' },
    { name: 'crop', type: 'object' },
    { name: 'hotspot', type: 'object' },
    { name: 'alt', type: 'string' },
    { name: 'caption', type: 'string' },
    { name: 'displayMode', type: 'string' },
    { name: 'isWide', type: 'boolean' },
  ],
};

const imageRowBlockObjectSchema = {
  name: 'imageRow',
  fields: [
    {
      name: 'images',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            {
              name: 'image',
              type: 'object',
              fields: [
                { name: 'asset', type: 'object' },
                { name: 'crop', type: 'object' },
                { name: 'hotspot', type: 'object' },
              ],
            },
            { name: 'alt', type: 'string' },
            { name: 'caption', type: 'string' },
            { name: 'displayMode', type: 'string' },
          ],
        },
      ],
    },
    { name: 'groupCaption', type: 'text' },
    { name: 'layout', type: 'string' },
  ],
};

const videoBlockObjectSchema = {
  name: 'video',
  fields: [
    { name: 'url', type: 'string' },
    { name: 'title', type: 'string' },
  ],
};

const videoRowBlockObjectSchema = {
  name: 'videoRow',
  fields: [
    {
      name: 'videos',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'url', type: 'string' },
            { name: 'title', type: 'string' },
            { name: 'caption', type: 'string' },
          ],
        },
      ],
    },
    { name: 'groupCaption', type: 'text' },
  ],
};

const quoteBlockObjectSchema = {
  name: 'quote',
  fields: [
    { name: 'content', type: 'array' },
    { name: 'attribution', type: 'string' },
    { name: 'source', type: 'string' },
  ],
};
const quoteSchemaDefinition = defineSchema({
  decorators: [{ name: 'strong' }, { name: 'em' }],
  styles: [{ name: 'normal' }],
  annotations: annotationSchema,
  lists: [], inlineObjects: [], blockObjects: [],
});

const asideBoxBlockObjectSchema = {
  name: 'asideBox',
  fields: [
    { name: 'title', type: 'string' },
    { name: 'content', type: 'array' },
    { name: 'tone', type: 'string' },
  ],
};

const affiliateProductsBlockObjectSchema = {
  name: 'affiliateProductsBlock',
  fields: [
    {
      name: 'productKeys',
      type: 'array',
      of: [{ type: 'string' }],
    },
  ],
};

const schemaDefinition = defineSchema({
  decorators: [{ name: 'strong' }, { name: 'em' }],
  styles: [
    { name: 'normal' },
    { name: 'h2' },
    { name: 'h3' },
    { name: 'blockquote' },
  ],
  annotations: annotationSchema,
  lists: [{ name: 'bullet' }, { name: 'number' }],
  inlineObjects: [],
  blockObjects: [
    imageBlockObjectSchema,
    imageRowBlockObjectSchema,
    videoBlockObjectSchema,
    videoRowBlockObjectSchema,
    asideBoxBlockObjectSchema,
    quoteBlockObjectSchema,
    { name: 'divider', fields: [{ name: 'style', type: 'string' }] },
    affiliateProductsBlockObjectSchema,
  ],
});

const asideSchemaDefinition = defineSchema({
  decorators: [{ name: 'strong' }, { name: 'em' }],
  styles: [
    { name: 'normal' },
    { name: 'h3' },
  ],
  annotations: annotationSchema,
  lists: [{ name: 'bullet' }],
  inlineObjects: [],
  blockObjects: [
    imageBlockObjectSchema,
    imageRowBlockObjectSchema,
  ],
});

const getKey = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

const renderStyle: RenderStyleFunction = (props) => {
  if (props.schemaType.value === 'h2') return <h2>{props.children}</h2>;
  if (props.schemaType.value === 'h3') return <h3>{props.children}</h3>;
  if (props.schemaType.value === 'blockquote') return <blockquote>{props.children}</blockquote>;

  return <p>{props.children}</p>;
};

const renderDecorator: RenderDecoratorFunction = (props) => {
  if (props.value === 'strong') return <strong>{props.children}</strong>;
  if (props.value === 'em') return <em>{props.children}</em>;

  return <>{props.children}</>;
};

const renderAnnotation: RenderAnnotationFunction = (props) => (
  <span className="editorial-pte__annotation">{props.children}</span>
);

const renderListItem: RenderListItemFunction = (props) => (
  <span className="editorial-pte__list-item">{props.children}</span>
);

function getObjectLabel(type: string, labels: Labels) {
  if (type === 'image') return labels.image;
  if (type === 'imageRow') return labels.imageRow;
  if (type === 'video') return labels.video;
  if (type === 'videoRow') return labels.videoRow;
  if (type === 'asideBox') return labels.asideBox;
  if (type === 'quote') return labels.insertQuote;
  if (type === 'affiliateProductsBlock') return labels.affiliateProductsBlock;

  return labels.unsupportedObject;
}

function normalizeHttpUrl(value: string) {
  const url = String(value || '').trim();

  if (!url) return '';

  try {
    const parsedUrl = new URL(url);

    return ['http:', 'https:'].includes(parsedUrl.protocol) ? url : '';
  } catch {
    return '';
  }
}

function getVideoDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function createVideoBlockValue({ url, title }: { url: string; title: string }) {
  const normalizedTitle = normalizeSingleLineValue(title, 'space').slice(0, 160).trim();

  return {
    url: normalizeYouTubeVideoUrl(url),
    ...(normalizedTitle ? { title: normalizedTitle } : {}),
  };
}

function getVideoRowItemKey(item: VideoRowItem | null | undefined) {
  if (typeof item?._key === 'string' && item._key.trim()) return item._key;

  const draftKey = (item as { key?: unknown } | null | undefined)?.key;

  return typeof draftKey === 'string' && draftKey.trim() ? draftKey : getKey();
}

function getVideoRowHeaderTitle(labels: Labels, videoCount: number) {
  return videoCount > 0 ? `${labels.videoRowBlockHeader} (${videoCount})` : labels.videoRowBlockHeader;
}

function createVideoRowItemValue(item: VideoRowItem) {
  const url = normalizeYouTubeVideoUrl(item.url);
  const title = normalizeSingleLineValue(item.title, 'space').slice(0, 160).trim();
  const caption = normalizeSingleLineValue(item.caption, 'space').slice(0, 500).trim();

  return {
    _key: getVideoRowItemKey(item),
    url,
    ...(title ? { title } : {}),
    ...(caption ? { caption } : {}),
  };
}

function createVideoRowBlockValue({
  videos,
  groupCaption,
}: {
  videos: VideoRowItem[];
  groupCaption: string;
}) {
  return {
    videos: videos.map(createVideoRowItemValue),
    groupCaption: groupCaption.slice(0, 800).trim(),
  };
}

function normalizeAsideTone(value: unknown): AsideTone {
  return asideTones.includes(value as AsideTone) ? value as AsideTone : 'info';
}

function getAsideToneLabel(tone: AsideTone, labels: Labels) {
  if (tone === 'neutral') return labels.asideToneNeutral;
  if (tone === 'highlight') return labels.asideToneHighlight;

  return labels.asideToneInfo;
}

function createEmptyPortableTextBlock(): PortableTextBlock {
  return {
    _type: 'block',
    _key: getKey(),
    style: 'normal',
    markDefs: [],
    children: [
      {
        _type: 'span',
        _key: getKey(),
        text: '',
        marks: [],
      },
    ],
  };
}

function normalizeAsideContentForEditor(content: unknown): PortableTextBlock[] {
  return Array.isArray(content) && content.length > 0
    ? content as PortableTextBlock[]
    : [createEmptyPortableTextBlock()];
}

function createAsideBoxBlockValue({
  title,
  tone,
  content,
}: {
  title: string;
  tone: AsideTone;
  content: PortableTextBlock[];
}) {
  const normalizedTitle = normalizeSingleLineValue(title, 'space').slice(0, 160).trim();

  return {
    ...(normalizedTitle ? { title: normalizedTitle } : {}),
    tone,
    content: normalizeAsideContentForEditor(content),
  };
}

function getTextBlockPreview(block: PortableTextBlock) {
  const children = Array.isArray(block.children) ? block.children : [];

  return children
    .map((child) => typeof child?.text === 'string' ? child.text : '')
    .join('')
    .trim();
}

function getBodyImageHeaderTitle(labels: Labels) {
  return labels.imageBlockHeader;
}

function getImageRowHeaderTitle(labels: Labels, imageCount: number) {
  return imageCount > 0 ? `${labels.imageRow} (${imageCount})` : labels.imageRow;
}

function getBodyImageAssetRef(image: BodyImageBlock | null | undefined) {
  const asset = image?.asset;

  if (!asset || typeof asset !== 'object') return '';

  if ('_ref' in asset && typeof asset._ref === 'string') return asset._ref;
  if ('id' in asset && typeof asset.id === 'string') return asset.id;

  return '';
}

function getBodyImageAssetUrl(image: BodyImageBlock | null | undefined) {
  const asset = image?.asset;

  if (asset && typeof asset === 'object' && 'url' in asset && typeof asset.url === 'string') {
    return asset.url;
  }

  return '';
}

function getBodyImagePreviewUrl(
  image: BodyImageBlock | null | undefined,
  width = 980,
  previewUrls: Record<string, string> = {}
) {
  const assetRef = getBodyImageAssetRef(image);

  if (assetRef && previewUrls[assetRef]) return previewUrls[assetRef];

  const directUrl = getBodyImageAssetUrl(image);

  if (directUrl) return directUrl;

  if (!assetRef) return '';

  try {
    return urlFor({
      _type: 'image',
      asset: {
        _type: 'reference',
        _ref: assetRef,
      },
      ...(image?.crop ? { crop: image.crop } : {}),
      ...(image?.hotspot ? { hotspot: image.hotspot } : {}),
    })
      .width(width)
      .quality(76)
      .auto('format')
      .url();
  } catch {
    return '';
  }
}

function normalizeImageDisplayMode(value: unknown, isWide?: boolean): ImageDisplayMode {
  return imageDisplayModes.includes(value as ImageDisplayMode)
    ? value as ImageDisplayMode
    : isWide
      ? 'wide'
      : 'cover';
}

function getImageDisplayModeLabel(mode: ImageDisplayMode, labels: Labels) {
  if (mode === 'contain') return labels.bodyImageDisplayContain;
  if (mode === 'wide') return labels.bodyImageDisplayWide;
  if (mode === 'natural') return labels.bodyImageDisplayNatural;

  return labels.bodyImageDisplayCover;
}

function getBodyImageNaturalWidth(image: BodyImageBlock) {
  const asset = image.asset;

  if (asset && 'dimensions' in asset) {
    const width = Number(asset.dimensions?.width);

    return Number.isFinite(width) && width > 0 ? width : null;
  }

  return null;
}

function createBodyImageBlockValue({
  assetId,
  alt,
  caption,
  displayMode,
}: {
  assetId: string;
  alt: string;
  caption: string;
  displayMode: ImageDisplayMode;
}) {
  return {
    asset: {
      _type: 'reference',
      _ref: assetId,
    },
    alt: normalizeSingleLineValue(alt, 'space').slice(0, 120).trim(),
    caption: normalizeSingleLineValue(caption, 'space').slice(0, 500).trim(),
    displayMode,
  };
}

function getBodyImageUploadEndpoint(saveEndpoint: string) {
  return `${saveEndpoint.replace(/\/$/, '')}/assets/image`;
}

function getBodyImageMetadataLabel(image: BodyImageBlock | null | undefined, labels: Labels) {
  const asset = image?.asset;

  if (!asset || typeof asset !== 'object') return labels.featuredImageMetadataUnavailable;

  if ('dimensions' in asset) {
    const bodyAsset = asset as EditableArticleBodyImageAsset;
    const parts = [
      bodyAsset.dimensions?.width && bodyAsset.dimensions?.height
        ? `${bodyAsset.dimensions.width} × ${bodyAsset.dimensions.height}px`
        : '',
      formatFileSize(bodyAsset.size),
      bodyAsset.mimeType,
    ].filter(Boolean);

    if (parts.length > 0) return parts.join(' · ');
  }

  if ('metadata' in asset) {
    const featuredAsset = asset as EditableArticleFeaturedImageAsset;
    const parts = [
      featuredAsset.metadata.dimensions?.width && featuredAsset.metadata.dimensions?.height
        ? `${featuredAsset.metadata.dimensions.width} × ${featuredAsset.metadata.dimensions.height}px`
        : '',
      formatFileSize(featuredAsset.size),
      featuredAsset.mimeType,
    ].filter(Boolean);

    if (parts.length > 0) return parts.join(' · ');
  }

  const assetRef = getBodyImageAssetRef(image);

  return assetRef ? assetRef : labels.featuredImageMetadataUnavailable;
}

function normalizeImageRowLayout(value: unknown): ImageRowLayout {
  return imageRowLayouts.includes(value as ImageRowLayout) ? value as ImageRowLayout : 'standard';
}

function getImageRowLayoutLabel(layout: ImageRowLayout, labels: Labels) {
  return layout === 'uniformHeight' ? labels.imageRowLayoutUniformHeight : labels.imageRowLayoutStandard;
}

function getImageRowItemImage(item: ImageRowItem | null | undefined): BodyImageBlock | null {
  return item?.image && typeof item.image === 'object' ? item.image : null;
}

function getImageRowItemKey(item: ImageRowItem | null | undefined) {
  return typeof item?._key === 'string' && item._key.trim() ? item._key : getKey();
}

function createImageRowImageValue({
  source,
  assetId,
  alt,
  caption,
  displayMode,
  resetCropHotspot = false,
}: {
  source?: ImageRowItem | null;
  assetId: string;
  alt: string;
  caption: string;
  displayMode: ImageDisplayMode;
  resetCropHotspot?: boolean;
}) {
  const sourceImage = getImageRowItemImage(source);
  const sourceImageObject = sourceImage && typeof sourceImage === 'object' ? sourceImage : {};
  const image = {
    ...(resetCropHotspot ? {} : sourceImageObject),
    _type: 'image',
    asset: {
      _type: 'reference',
      _ref: assetId,
    },
  };

  if (resetCropHotspot) {
    delete (image as Record<string, unknown>).crop;
    delete (image as Record<string, unknown>).hotspot;
  }

  return {
    ...(source || {}),
    _key: getImageRowItemKey(source),
    image,
    alt: normalizeSingleLineValue(alt, 'space').slice(0, 120).trim(),
    caption: normalizeSingleLineValue(caption, 'space').slice(0, 500).trim(),
    displayMode,
  };
}

function createImageRowBlockValue({
  images,
  groupCaption,
  layout,
}: {
  images: ImageRowItem[];
  groupCaption: string;
  layout: ImageRowLayout;
}) {
  return {
    images,
    groupCaption: groupCaption.slice(0, 800).trim(),
    layout,
  };
}

function getImageRowRows(images: ImageRowItem[]) {
  const total = images.length;

  if (total <= 4) return [images];
  if (total === 5 || total === 6) return [images.slice(0, 3), images.slice(3)];
  if (total === 7 || total === 8) return [images.slice(0, 4), images.slice(4)];

  const rows: ImageRowItem[][] = [];
  let index = 0;
  let remaining = total;

  while (remaining > 0) {
    const take = remaining === 5 || remaining === 6 ? 3 : 4;
    rows.push(images.slice(index, index + take));
    index += take;
    remaining -= take;
  }

  return rows;
}

function MediaBlockHeader({
  icon,
  title,
  menuLabel,
  isMenuOpen,
  menuRef,
  onToggleMenu,
  children,
}: {
  icon: string;
  title: string;
  menuLabel: string;
  isMenuOpen: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  onToggleMenu: () => void;
  children: ReactNode;
}) {
  return (
    <div className="editorial-pte__media-header">
      <span className="editorial-pte__media-header-icon" aria-hidden="true">{icon}</span>
      <strong className="editorial-pte__media-header-title" title={title}>
        {title}
      </strong>
      <div className="editorial-pte__image-menu" ref={menuRef}>
        <button
          type="button"
          className="editorial-pte__image-menu-button"
          aria-label={menuLabel}
          title={menuLabel}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={onToggleMenu}
        >
          <BlockOptionsIcon />
        </button>
        <div className="editorial-pte__image-menu-panel" role="menu" hidden={!isMenuOpen}>
          {children}
        </div>
      </div>
    </div>
  );
}

function ImageObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  readOnly,
}: any) {
  const editor = useEditor();
  const image = node as BodyImageBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const previewUrl = getBodyImagePreviewUrl(image, 720, assetPreviewUrls);
  const displayMode = normalizeImageDisplayMode(image.displayMode, image.isWide);
  const naturalWidth = getBodyImageNaturalWidth(image);
  const previewMaxWidth = naturalWidth ? `min(${Math.min(naturalWidth, 720)}px, 100%)` : undefined;
  const showDisplayMode = displayMode !== 'cover';

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyImageUpdate = (value: Record<string, unknown>, resetCropHotspot = false) => {
    if (resetCropHotspot) {
      editor.send({
        type: 'block.unset',
        at: path,
        props: ['crop', 'hotspot'],
      });
    }

    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveImageBlock = (direction: 'up' | 'down') => {
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectImageBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startImageDrag = (event: DragEvent<HTMLElement>) => {
    selectImageBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openImageModal = () => {
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeImageBlock = () => {
    if (!window.confirm(labels.bodyImageRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-display-mode={displayMode}
    >
      {children}
      <div className="editorial-pte__image-content" contentEditable={false}>
        <MediaBlockHeader
          icon="🖼"
          title={getBodyImageHeaderTitle(labels)}
          menuLabel={labels.bodyImageMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" onClick={openImageModal}>
            {labels.editImage}
          </button>
          <button type="button" role="menuitem" onClick={() => moveImageBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" onClick={() => moveImageBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" className="editorial-pte__image-menu-danger" onClick={removeImageBlock}>
            {labels.removeImage}
          </button>
        </MediaBlockHeader>

        <figure
          className="editorial-pte__image-figure"
          draggable={!readOnly}
          title={labels.bodyImageDragHandle}
          onMouseDown={selectImageBlock}
          onDragStart={startImageDrag}
        >
          <div className="editorial-pte__image-preview" style={previewMaxWidth ? { maxWidth: previewMaxWidth } : undefined}>
            {previewUrl ? (
              <img src={previewUrl} alt={image.alt || ''} loading="lazy" decoding="async" draggable={false} />
            ) : (
              <div className="editorial-current-media__placeholder">{labels.bodyImageNoPreview}</div>
            )}
          </div>
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>

        {showDisplayMode && (
          <div className="editorial-pte__image-meta">
          <span className="editorial-pte__image-mode">
            {getImageDisplayModeLabel(displayMode, labels)}
          </span>
          </div>
        )}
      </div>

      {isModalOpen && (
        <BodyImageModal
          mode="edit"
          labels={labels}
          saveEndpoint={saveEndpoint}
          initialImage={image}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={applyImageUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function ImageRowObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  readOnly,
}: any) {
  const editor = useEditor();
  const imageRow = node as ImageRowBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const images = Array.isArray(imageRow.images) ? imageRow.images : [];
  const layout = normalizeImageRowLayout(imageRow.layout);
  const rows = layout === 'uniformHeight' ? [images] : getImageRowRows(images);
  const groupCaption = typeof imageRow.groupCaption === 'string' ? imageRow.groupCaption.trim() : '';

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyImageRowUpdate = (value: Record<string, unknown>) => {
    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveImageRowBlock = (direction: 'up' | 'down') => {
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectImageRowBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startImageRowDrag = (event: DragEvent<HTMLElement>) => {
    selectImageRowBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openImageRowModal = () => {
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeImageRowBlock = () => {
    if (!window.confirm(labels.imageRowRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__image-row-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-layout={layout}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__image-row-content" contentEditable={false}>
        <MediaBlockHeader
          icon="🖼"
          title={getImageRowHeaderTitle(labels, images.length)}
          menuLabel={labels.imageRowMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" onClick={openImageRowModal}>
            {labels.editImageRow}
          </button>
          <button type="button" role="menuitem" onClick={() => moveImageRowBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" onClick={() => moveImageRowBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" className="editorial-pte__image-menu-danger" onClick={removeImageRowBlock}>
            {labels.removeImageRow}
          </button>
        </MediaBlockHeader>

        <div
          className={`editorial-pte__image-row-gallery${layout === 'uniformHeight' ? ' editorial-pte__image-row-gallery--uniform-height' : ''}`}
          draggable={!readOnly}
          title={labels.bodyImageDragHandle}
          onMouseDown={selectImageRowBlock}
          onDragStart={startImageRowDrag}
        >
          {rows.map((row, rowIndex) => (
            <div
              className={`editorial-pte__image-row editorial-pte__image-row--${row.length}`}
              style={{ '--editorial-image-row-count': row.length } as Record<string, number>}
              key={`row-${rowIndex}`}
            >
              {row.map((item) => {
                const image = getImageRowItemImage(item);
                const previewUrl = getBodyImagePreviewUrl(image, 540, assetPreviewUrls);
                const displayMode = normalizeImageDisplayMode(item.displayMode);

                return (
                  <figure className={`editorial-pte__image-row-item editorial-pte__image-row-item--${displayMode}`} key={getImageRowItemKey(item)}>
                    <div className="editorial-pte__image-row-preview">
                      {previewUrl ? (
                        <img src={previewUrl} alt={item.alt || ''} loading="lazy" decoding="async" draggable={false} />
                      ) : (
                        <div className="editorial-current-media__placeholder">{labels.bodyImageNoPreview}</div>
                      )}
                    </div>
                    {item.caption && <figcaption>{item.caption}</figcaption>}
                  </figure>
                );
              })}
            </div>
          ))}
          {groupCaption && <p className="editorial-pte__image-row-caption">{groupCaption}</p>}
          {layout === 'uniformHeight' && (
            <div className="editorial-pte__image-meta">
              <span className="editorial-pte__image-mode">{getImageRowLayoutLabel(layout, labels)}</span>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <ImageRowModal
          mode="edit"
          labels={labels}
          saveEndpoint={saveEndpoint}
          initialRow={imageRow}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={applyImageRowUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function VideoObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  readOnly,
}: any) {
  const editor = useEditor();
  const video = node as VideoBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const url = typeof video.url === 'string' ? video.url.trim() : '';
  const domain = getVideoDomain(url);
  const thumbnailUrl = getYouTubeThumbnailUrl(url);
  const videoTitle = typeof video.title === 'string' ? video.title.trim() : '';
  const previewTitle = videoTitle || labels.videoPreview;

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyVideoUpdate = (value: Record<string, unknown>) => {
    if (!('title' in value)) {
      editor.send({
        type: 'block.unset',
        at: path,
        props: ['title'],
      });
    }

    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveVideoBlock = (direction: 'up' | 'down') => {
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectVideoBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startVideoDrag = (event: DragEvent<HTMLElement>) => {
    selectVideoBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openVideoModal = () => {
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeVideoBlock = () => {
    if (!window.confirm(labels.videoRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__custom-object editorial-pte__video-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__custom-content" contentEditable={false}>
        <MediaBlockHeader
          icon="▶"
          title={labels.videoBlockHeader}
          menuLabel={labels.videoMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" onClick={openVideoModal}>
            {labels.editVideo}
          </button>
          <button type="button" role="menuitem" onClick={() => moveVideoBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" onClick={() => moveVideoBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" className="editorial-pte__image-menu-danger" onClick={removeVideoBlock}>
            {labels.removeVideo}
          </button>
        </MediaBlockHeader>

        <article
          className={`editorial-pte__video-card${thumbnailUrl ? ' editorial-pte__video-card--with-thumbnail' : ''}`}
          draggable={!readOnly}
          title={labels.bodyImageDragHandle}
          onMouseDown={selectVideoBlock}
          onDragStart={startVideoDrag}
        >
          {thumbnailUrl ? (
            <span className="editorial-pte__video-thumbnail" aria-hidden="true">
              <img src={thumbnailUrl} alt="" loading="lazy" decoding="async" draggable={false} />
              <span className="editorial-pte__video-play" aria-hidden="true">▶</span>
            </span>
          ) : (
            <span className="editorial-pte__video-icon" aria-hidden="true">▶️</span>
          )}
          <div className="editorial-pte__video-copy">
            <strong>{previewTitle}</strong>
            {domain && <span className="editorial-pte__video-meta">{domain}</span>}
          </div>
        </article>
      </div>

      {isModalOpen && (
        <VideoModal
          mode="edit"
          labels={labels}
          initialVideo={video}
          onApply={applyVideoUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function VideoRowObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  readOnly,
}: any) {
  const editor = useEditor();
  const videoRow = node as VideoRowBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const videos = Array.isArray(videoRow.videos) ? videoRow.videos.slice(0, videoRowMaxVideos) : [];
  const groupCaption = typeof videoRow.groupCaption === 'string' ? videoRow.groupCaption.trim() : '';

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyVideoRowUpdate = (value: Record<string, unknown>) => {
    if (!('groupCaption' in value)) {
      editor.send({
        type: 'block.unset',
        at: path,
        props: ['groupCaption'],
      });
    }

    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveVideoRowBlock = (direction: 'up' | 'down') => {
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectVideoRowBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startVideoRowDrag = (event: DragEvent<HTMLElement>) => {
    selectVideoRowBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openVideoRowModal = () => {
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeVideoRowBlock = () => {
    if (!window.confirm(labels.videoRowRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__custom-object editorial-pte__video-row-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__custom-content" contentEditable={false}>
        <MediaBlockHeader
          icon="▶"
          title={getVideoRowHeaderTitle(labels, videos.length)}
          menuLabel={labels.videoRowMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" onClick={openVideoRowModal}>
            {labels.editVideoRow}
          </button>
          <button type="button" role="menuitem" onClick={() => moveVideoRowBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" onClick={() => moveVideoRowBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" className="editorial-pte__image-menu-danger" onClick={removeVideoRowBlock}>
            {labels.removeVideoRow}
          </button>
        </MediaBlockHeader>

        <div
          className={`editorial-pte__video-row editorial-pte__video-row--${videos.length || 1}`}
          draggable={!readOnly}
          title={labels.bodyImageDragHandle}
          onMouseDown={selectVideoRowBlock}
          onDragStart={startVideoRowDrag}
          style={{ '--editorial-video-row-count': Math.max(1, videos.length) } as Record<string, number>}
        >
          {videos.map((video) => {
            const url = typeof video.url === 'string' ? video.url.trim() : '';
            const domain = getVideoDomain(url);
            const thumbnailUrl = getYouTubeThumbnailUrl(url);
            const title = typeof video.title === 'string' ? video.title.trim() : '';
            const caption = typeof video.caption === 'string' ? video.caption.trim() : '';
            const previewTitle = title || domain || labels.videoPreview;

            return (
              <figure className="editorial-pte__video-row-item" key={getVideoRowItemKey(video)}>
                <div className={`editorial-pte__video-row-preview${thumbnailUrl ? ' editorial-pte__video-row-preview--with-thumbnail' : ''}`}>
                  {thumbnailUrl ? (
                    <>
                      <img src={thumbnailUrl} alt="" loading="lazy" decoding="async" draggable={false} />
                      <span className="editorial-pte__video-play" aria-hidden="true">▶</span>
                    </>
                  ) : (
                    <span className="editorial-pte__video-icon" aria-hidden="true">▶️</span>
                  )}
                </div>
                <figcaption>
                  <strong>{previewTitle}</strong>
                  {caption && <span>{caption}</span>}
                </figcaption>
              </figure>
            );
          })}
          {groupCaption && <p className="editorial-pte__image-row-caption">{groupCaption}</p>}
        </div>
      </div>

      {isModalOpen && (
        <VideoRowModal
          mode="edit"
          labels={labels}
          initialRow={videoRow}
          onApply={applyVideoRowUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function AsideContentPreview({
  content,
  labels,
  assetPreviewUrls,
}: {
  content: PortableTextBlock[];
  labels: Labels;
  assetPreviewUrls: Record<string, string>;
}) {
  const renderedItems: ReactNode[] = [];

  for (const block of content) {
    if (!block || typeof block !== 'object') continue;

    if (block._type === 'block') {
      const text = getTextBlockPreview(block);
      if (!text) continue;

      const key = typeof block._key === 'string' ? block._key : `${renderedItems.length}`;

      if (block.style === 'h3') {
        renderedItems.push(<h4 key={key}>{text}</h4>);
      } else if (block.listItem === 'bullet') {
        renderedItems.push(<p className="editorial-pte__aside-preview-bullet" key={key}>{text}</p>);
      } else {
        renderedItems.push(<p key={key}>{text}</p>);
      }
    }

    if (block._type === 'image') {
      const image = block as BodyImageBlock;
      const previewUrl = getBodyImagePreviewUrl(image, 360, assetPreviewUrls);
      const key = typeof image._key === 'string' ? image._key : `${renderedItems.length}`;

      renderedItems.push(
        <figure className="editorial-pte__aside-preview-image" key={key}>
          {previewUrl ? (
            <img src={previewUrl} alt={image.alt || ''} loading="lazy" decoding="async" draggable={false} />
          ) : (
            <div className="editorial-current-media__placeholder">{labels.bodyImageNoPreview}</div>
          )}
        </figure>
      );
    }

    if (block._type === 'imageRow') {
      const row = block as ImageRowBlock;
      const images = Array.isArray(row.images) ? row.images.slice(0, 4) : [];
      const key = typeof row._key === 'string' ? row._key : `${renderedItems.length}`;

      if (images.length > 0) {
        renderedItems.push(
          <div
            className="editorial-pte__aside-preview-row"
            style={{ '--editorial-aside-preview-count': images.length } as Record<string, number>}
            key={key}
          >
            {images.map((item) => {
              const image = getImageRowItemImage(item);
              const previewUrl = getBodyImagePreviewUrl(image, 260, assetPreviewUrls);

              return (
                <figure className="editorial-pte__aside-preview-row-item" key={getImageRowItemKey(item)}>
                  {previewUrl ? (
                    <img src={previewUrl} alt={item.alt || ''} loading="lazy" decoding="async" draggable={false} />
                  ) : (
                    <div className="editorial-current-media__placeholder">{labels.bodyImageNoPreview}</div>
                  )}
                </figure>
              );
            })}
          </div>
        );
      }
    }

    if (renderedItems.length >= 5) break;
  }

  if (renderedItems.length === 0) {
    return <p className="editorial-pte__aside-preview-empty">{labels.asideEmptyContent}</p>;
  }

  return <div className="editorial-pte__aside-preview-content">{renderedItems}</div>;
}

function DividerObjectBlock({ attributes, children, path, focused, selected, labels }: any) {
  const editor = useEditor();
  const readOnly = useEditorSelector(editor, snapshot => snapshot.context.readOnly);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        menuRef.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [isMenuOpen]);

  const select = () => editor.send({ type: 'select.block', at: path });
  const act = (type: 'move.block up' | 'move.block down' | 'delete.block') => {
    if (readOnly) return;
    editor.send({ type, at: path });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div {...attributes} className="editorial-pte__divider-object"
      data-focused={focused ? 'true' : undefined} data-selected={selected ? 'true' : undefined}>
      {children}
      <div contentEditable={false}>
        <MediaBlockHeader icon="" title="" menuLabel={labels.dividerOptions}
          isMenuOpen={isMenuOpen} menuRef={menuRef} onToggleMenu={() => setIsMenuOpen(value => !value)}>
          <button type="button" role="menuitem" disabled={readOnly} onClick={() => act('move.block up')}>{labels.moveUp}</button>
          <button type="button" role="menuitem" disabled={readOnly} onClick={() => act('move.block down')}>{labels.moveDown}</button>
          <button type="button" role="menuitem" disabled={readOnly} className="editorial-pte__image-menu-danger"
            onClick={() => act('delete.block')}>{labels.removeDivider}</button>
        </MediaBlockHeader>
        <div className="editorial-pte__divider-line" draggable={!readOnly}
          onMouseDown={select} onDragStart={event => { select(); event.dataTransfer.effectAllowed = 'move'; }}>
          <hr />
        </div>
      </div>
    </div>
  );
}

function QuoteObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  readOnly: propReadOnly,
}: any) {
  const editor = useEditor();
  const readOnly = useEditorSelector(editor, snapshot => snapshot.context.readOnly) || propReadOnly;
  const quote = node as QuoteBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const content = normalizeAsideContentForEditor(quote.content);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyQuoteUpdate = (value: Record<string, unknown>) => {
    if (readOnly) return;
    // One atomic update also clears optional fields; the save normalizer omits empty strings.
    editor.send({
      type: 'block.set', at: path,
      props: { ...value, attribution: value.attribution || '', source: value.source || '' },
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveQuoteBlock = (direction: 'up' | 'down') => {
    if (readOnly) return;
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectQuoteBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startQuoteDrag = (event: DragEvent<HTMLElement>) => {
    selectQuoteBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openQuoteModal = () => {
    if (readOnly) return;
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeQuoteBlock = () => {
    if (readOnly) return;
    if (!window.confirm(labels.quoteRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__custom-object editorial-pte__quote-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__custom-content" contentEditable={false}>
        <MediaBlockHeader
          icon="“"
          title={labels.insertQuote}
          menuLabel={labels.editQuote}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" disabled={readOnly} onClick={openQuoteModal}>
            {labels.editQuote}
          </button>
          <button type="button" role="menuitem" disabled={readOnly} onClick={() => moveQuoteBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" disabled={readOnly} onClick={() => moveQuoteBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" disabled={readOnly} className="editorial-pte__image-menu-danger" onClick={removeQuoteBlock}>
            {labels.removeQuote}
          </button>
        </MediaBlockHeader>

        <figure className="editorial-pte__quote-preview" draggable={!readOnly}
          onMouseDown={selectQuoteBlock} onDragStart={startQuoteDrag}>
          <blockquote>
            <span className="editorial-pte__quote-mark" aria-hidden="true">“</span>
            {content.filter(block => block._type === 'block').map(block => (
              <p key={block._key}>{(block.children as any[] || []).map(span => {
                let text: ReactNode = span.text;
                if (span.marks?.includes('strong')) text = <strong>{text}</strong>;
                if (span.marks?.includes('em')) text = <em>{text}</em>;
                return <span key={span._key}>{text}</span>;
              })}</p>
            ))}
            <span className="editorial-pte__quote-mark editorial-pte__quote-mark--closing" aria-hidden="true">”</span>
          </blockquote>
          {(quote.attribution || quote.source) && <figcaption>
            {quote.attribution && <strong>{quote.attribution}</strong>}
            {quote.source && <span>{quote.source}</span>}
          </figcaption>}
        </figure>
      </div>

      {isModalOpen && !readOnly && (
        <QuoteModal
          mode="edit"
          labels={labels}
          language={language}
          currentArticleId={currentArticleId}
          saveEndpoint={saveEndpoint}
          initialQuote={quote}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={applyQuoteUpdate}
          onClose={() => { setIsModalOpen(false); editor.send({ type: 'focus' }); }}
        />
      )}
    </div>
  );
}

function AsideBoxObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  readOnly,
}: any) {
  const editor = useEditor();
  const asideBox = node as AsideBoxBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const tone = normalizeAsideTone(asideBox.tone);
  const content = normalizeAsideContentForEditor(asideBox.content);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyAsideBoxUpdate = (value: Record<string, unknown>) => {
    if (!('title' in value)) {
      editor.send({
        type: 'block.unset',
        at: path,
        props: ['title'],
      });
    }

    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveAsideBoxBlock = (direction: 'up' | 'down') => {
    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectAsideBoxBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startAsideBoxDrag = (event: DragEvent<HTMLElement>) => {
    selectAsideBoxBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openAsideBoxModal = () => {
    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeAsideBoxBlock = () => {
    if (!window.confirm(labels.asideBoxRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__custom-object editorial-pte__aside-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-tone={tone}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__custom-content" contentEditable={false}>
        <MediaBlockHeader
          icon="💬"
          title={labels.asideBoxHeader}
          menuLabel={labels.asideBoxMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" onClick={openAsideBoxModal}>
            {labels.editAsideBox}
          </button>
          <button type="button" role="menuitem" onClick={() => moveAsideBoxBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" onClick={() => moveAsideBoxBlock('down')}>
            {labels.moveDown}
          </button>
          <button type="button" role="menuitem" className="editorial-pte__image-menu-danger" onClick={removeAsideBoxBlock}>
            {labels.removeAsideBox}
          </button>
        </MediaBlockHeader>

        <aside
          className="editorial-pte__aside-card"
          draggable={!readOnly}
          title={labels.bodyImageDragHandle}
          onMouseDown={selectAsideBoxBlock}
          onDragStart={startAsideBoxDrag}
        >
          <div className="editorial-pte__aside-card-header">
            <span className="editorial-pte__aside-kicker">{getAsideToneLabel(tone, labels)}</span>
          </div>
          <AsideContentPreview content={content} labels={labels} assetPreviewUrls={assetPreviewUrls} />
        </aside>
      </div>

      {isModalOpen && (
        <AsideBoxModal
          mode="edit"
          labels={labels}
          language={language}
          currentArticleId={currentArticleId}
          saveEndpoint={saveEndpoint}
          initialAside={asideBox}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={applyAsideBoxUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function AffiliateProductsObjectBlock({
  attributes,
  children,
  node,
  path,
  focused,
  selected,
  labels,
  monetization,
  canEditMonetization,
  readOnly,
}: any) {
  const editor = useEditor();
  const block = node as AffiliateProductsBlock;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const productKeys = getAffiliateProductsBlockKeys(block);
  const productOptions = getAffiliateProductOptions(monetization, labels);
  const productOptionMap = new Map(productOptions.map((product) => [product.key, product]));
  const rows = productKeys.map((key) => ({
    key,
    product: productOptionMap.get(key) || null,
  }));
  const canManage = Boolean(canEditMonetization && !readOnly);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMenuOpen]);

  const applyAffiliateProductsUpdate = (value: Record<string, unknown>) => {
    editor.send({
      type: 'block.set',
      at: path,
      props: value,
    });
    editor.send({ type: 'focus' });
    setIsModalOpen(false);
  };

  const moveAffiliateProductsBlock = (direction: 'up' | 'down') => {
    if (!canManage) return;

    editor.send({
      type: direction === 'up' ? 'move.block up' : 'move.block down',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  const selectAffiliateProductsBlock = () => {
    editor.send({
      type: 'select.block',
      at: path,
    });
  };

  const startAffiliateProductsDrag = (event: DragEvent<HTMLElement>) => {
    if (!canManage) return;

    selectAffiliateProductsBlock();
    event.dataTransfer.effectAllowed = 'move';
  };

  const openAffiliateProductsModal = () => {
    if (!canManage) return;

    setIsMenuOpen(false);
    setIsModalOpen(true);
  };

  const removeAffiliateProductsBlock = () => {
    if (!canManage || !window.confirm(labels.affiliateProductsRemoveConfirm)) return;

    editor.send({
      type: 'delete.block',
      at: path,
    });
    editor.send({ type: 'focus' });
    setIsMenuOpen(false);
  };

  return (
    <div
      {...attributes}
      className="editorial-pte__object editorial-pte__image-object editorial-pte__custom-object editorial-pte__affiliate-products-object"
      data-focused={focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
    >
      {children}
      <div className="editorial-pte__image-content editorial-pte__custom-content" contentEditable={false}>
        <MediaBlockHeader
          icon="↗"
          title={getAffiliateProductsBlockHeaderTitle(labels, productKeys.length)}
          menuLabel={labels.affiliateProductsMenu}
          isMenuOpen={isMenuOpen}
          menuRef={menuRef}
          onToggleMenu={() => setIsMenuOpen((value) => !value)}
        >
          <button type="button" role="menuitem" disabled={!canManage} onClick={openAffiliateProductsModal}>
            {labels.editAffiliateProducts}
          </button>
          <button type="button" role="menuitem" disabled={!canManage} onClick={() => moveAffiliateProductsBlock('up')}>
            {labels.moveUp}
          </button>
          <button type="button" role="menuitem" disabled={!canManage} onClick={() => moveAffiliateProductsBlock('down')}>
            {labels.moveDown}
          </button>
          <button
            type="button"
            role="menuitem"
            className="editorial-pte__image-menu-danger"
            disabled={!canManage}
            onClick={removeAffiliateProductsBlock}
          >
            {labels.removeAffiliateProducts}
          </button>
        </MediaBlockHeader>

        <article
          className="editorial-pte__affiliate-products-card"
          draggable={canManage}
          title={canManage ? labels.bodyImageDragHandle : undefined}
          onMouseDown={selectAffiliateProductsBlock}
          onDragStart={startAffiliateProductsDrag}
        >
          <span className="editorial-pte__affiliate-products-kicker">{labels.monetizationProducts}</span>

          {rows.length > 0 ? (
            <ul className="editorial-pte__affiliate-products-list">
              {rows.map(({ key, product }) => (
                <li
                  key={key}
                  className="editorial-pte__affiliate-products-item"
                  data-missing={product ? undefined : 'true'}
                >
                  <strong>{product?.name || labels.affiliateProductsMissingProduct}</strong>
                  {product ? (
                    <span className="editorial-pte__affiliate-products-meta">
                      {[product.productType, getAffiliateProductsOfferCountLabel(product.offersCount, labels)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  ) : (
                    <code>{key}</code>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="editorial-pte__affiliate-products-empty">{labels.affiliateProductsNoSelection}</p>
          )}
        </article>
      </div>

      {isModalOpen && (
        <AffiliateProductsBlockModal
          mode="edit"
          labels={labels}
          monetization={monetization}
          initialBlock={block}
          onApply={applyAffiliateProductsUpdate}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </div>
  );
}

function ObjectBlock({
  attributes,
  children,
  node,
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  monetization,
  canEditMonetization,
  ...props
}: any) {
  const type = typeof node?._type === 'string' ? node._type : '';

  if (type === 'image') {
    return (
      <ImageObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        saveEndpoint={saveEndpoint}
        assetPreviewUrls={assetPreviewUrls}
        onAssetPreview={onAssetPreview}
        {...props}
      >
        {children}
      </ImageObjectBlock>
    );
  }

  if (type === 'imageRow') {
    return (
      <ImageRowObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        saveEndpoint={saveEndpoint}
        assetPreviewUrls={assetPreviewUrls}
        onAssetPreview={onAssetPreview}
        {...props}
      >
        {children}
      </ImageRowObjectBlock>
    );
  }

  if (type === 'video') {
    return (
      <VideoObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        {...props}
      >
        {children}
      </VideoObjectBlock>
    );
  }

  if (type === 'videoRow') {
    return (
      <VideoRowObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        {...props}
      >
        {children}
      </VideoRowObjectBlock>
    );
  }

  if (type === 'divider') {
    return <DividerObjectBlock attributes={attributes} labels={labels} {...props}>{children}</DividerObjectBlock>;
  }

  if (type === 'quote') {
    return (
      <QuoteObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        language={language}
        currentArticleId={currentArticleId}
        saveEndpoint={saveEndpoint}
        assetPreviewUrls={assetPreviewUrls}
        onAssetPreview={onAssetPreview}
        {...props}
      >
        {children}
      </QuoteObjectBlock>
    );
  }

  if (type === 'asideBox') {
    return (
      <AsideBoxObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        language={language}
        currentArticleId={currentArticleId}
        saveEndpoint={saveEndpoint}
        assetPreviewUrls={assetPreviewUrls}
        onAssetPreview={onAssetPreview}
        {...props}
      >
        {children}
      </AsideBoxObjectBlock>
    );
  }

  if (type === 'affiliateProductsBlock') {
    return (
      <AffiliateProductsObjectBlock
        attributes={attributes}
        labels={labels}
        node={node}
        monetization={monetization}
        canEditMonetization={canEditMonetization}
        {...props}
      >
        {children}
      </AffiliateProductsObjectBlock>
    );
  }

  return (
    <div {...attributes} className="editorial-pte__object" contentEditable={false}>
      {children}
      <strong>{getObjectLabel(type, labels)}</strong>
      <span>{labels.preservedObject}</span>
    </div>
  );
}

function ReferenceAnnotationPicker({
  annotationName,
  label,
  activeAnnotation,
  currentArticleId,
  language,
  labels,
  onApply,
  onRemove,
}: {
  annotationName: ReferenceAnnotationName;
  label: string;
  activeAnnotation: PortableTextObject | null;
  currentArticleId: string;
  language: ArticleLanguage;
  labels: Labels;
  onApply: (value: Record<string, unknown>) => void;
  onRemove: () => void;
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EditableArticleReference[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const searchId = useId();
  const listboxId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const currentTarget = getActiveAnnotationTarget(activeAnnotation);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setStatus('loading');

      try {
        const params = new URLSearchParams({
          kind: annotationName,
          q: query,
          language,
          limit: '12',
          currentArticleId,
        });
        const response = await fetch(`/api/editor/references?${params.toString()}`, {
          headers: { accept: 'application/json' },
          signal: controller.signal,
        });
        const result = await response.json();

        if (!response.ok || !result?.ok || !Array.isArray(result.items)) {
          throw new Error(result?.error || 'reference_search_failed');
        }

        setItems(result.items);
        setStatus('idle');
      } catch (error) {
        if (controller.signal.aborted) return;
        setItems([]);
        setStatus('error');
      }
    }, 220);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [annotationName, currentArticleId, language, query]);

  const selectItem = (item: EditableArticleReference) => {
    onApply({
      reference: {
        _type: 'reference',
        _ref: item.id,
      },
    });
  };

  return (
    <>
      {currentTarget && (
        <p className="editorial-pte-modal__current">
          {labels.annotationCurrentTarget}: <code>{currentTarget}</code>
        </p>
      )}

      <label className="editorial-relation-picker__search" htmlFor={searchId}>
        <span className="sr-only">{label}</span>
        <input
          ref={searchInputRef}
          id={searchId}
          value={query}
          placeholder={labels.relationSearchPlaceholder}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div
        className="editorial-relation-picker__menu"
        id={listboxId}
        role="listbox"
        aria-label={label}
      >
        {status === 'loading' && (
          <p className="editorial-relation-picker__state">{labels.relationLoading}</p>
        )}
        {status === 'error' && (
          <p className="editorial-relation-picker__state" data-tone="error">
            {labels.relationSearchError}
          </p>
        )}
        {status !== 'loading' && status !== 'error' && items.length === 0 && (
          <p className="editorial-relation-picker__state">{labels.relationNoResults}</p>
        )}
        {status !== 'error' && items.map((item) => {
          const isSelected = currentTarget === item.id;

          return (
            <button
              type="button"
              className="editorial-relation-picker__option"
              key={item.id}
              onClick={() => selectItem(item)}
              aria-selected={isSelected}
              role="option"
            >
              <span>{item.label}</span>
              {item.secondaryLabel && <small>{item.secondaryLabel}</small>}
            </button>
          );
        })}
      </div>

      {activeAnnotation && (
        <button
          type="button"
          className="editorial-mini-button editorial-mini-button--danger"
          onClick={onRemove}
        >
          {labels.annotationRemove}
        </button>
      )}
    </>
  );
}

function PageLinkPicker({
  label,
  activeAnnotation,
  labels,
  onApply,
  onRemove,
}: {
  label: string;
  activeAnnotation: PortableTextObject | null;
  labels: Labels;
  onApply: (value: Record<string, unknown>) => void;
  onRemove: () => void;
}) {
  const currentTarget = getActiveAnnotationTarget(activeAnnotation);
  const firstButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    firstButtonRef.current?.focus();
  }, []);

  return (
    <>
      {currentTarget && (
        <p className="editorial-pte-modal__current">
          {labels.annotationCurrentTarget}: <code>{currentTarget}</code>
        </p>
      )}

      <div className="editorial-relation-picker__menu" role="listbox" aria-label={label}>
        <p className="editorial-relation-picker__state">{labels.pageLinkSelectPlaceholder}</p>
        {pageLinkOptions.map((item) => (
          <button
            ref={item.path === pageLinkOptions[0]?.path ? firstButtonRef : undefined}
            type="button"
            className="editorial-relation-picker__option"
            key={item.path}
            onClick={() => onApply({ path: item.path })}
            aria-selected={currentTarget === item.path}
            role="option"
          >
            <span>{item.label}</span>
            <small>{item.path}</small>
          </button>
        ))}
      </div>

      {activeAnnotation && (
        <button
          type="button"
          className="editorial-mini-button editorial-mini-button--danger"
          onClick={onRemove}
        >
          {labels.annotationRemove}
        </button>
      )}
    </>
  );
}

function ExternalLinkPicker({
  label,
  activeAnnotation,
  labels,
  onApply,
  onRemove,
}: {
  label: string;
  activeAnnotation: PortableTextObject | null;
  labels: Labels;
  onApply: (value: Record<string, unknown>) => void;
  onRemove: () => void;
}) {
  const currentTarget = getActiveAnnotationTarget(activeAnnotation);
  const [href, setHref] = useState(currentTarget || 'https://');
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const applyExternalLink = () => {
    const value = href.trim();

    try {
      const url = new URL(value);

      if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
        throw new Error('unsupported_protocol');
      }
    } catch {
      inputRef.current?.setCustomValidity(labels.linkPrompt);
      inputRef.current?.reportValidity();
      return;
    }

    inputRef.current?.setCustomValidity('');
    onApply({ href: value });
  };

  return (
    <>
      {currentTarget && (
        <p className="editorial-pte-modal__current">
          {labels.annotationCurrentTarget}: <code>{currentTarget}</code>
        </p>
      )}

      <label className="editorial-field" htmlFor={inputId}>
        <span>{label}</span>
        <input
          ref={inputRef}
          id={inputId}
          type="url"
          value={href}
          placeholder="https://"
          onChange={(event) => {
            event.currentTarget.setCustomValidity('');
            setHref(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              applyExternalLink();
            }
          }}
        />
      </label>

      <div className="editorial-exit-modal__actions">
        {activeAnnotation && (
          <button
            type="button"
            className="editorial-mini-button editorial-mini-button--danger"
            onClick={onRemove}
          >
            {labels.annotationRemove}
          </button>
        )}
        <button type="button" className="editorial-button" onClick={applyExternalLink}>
          {labels.annotationApply}
        </button>
      </div>
    </>
  );
}

function getAnnotationIcon(annotationName: AnnotationName) {
  if (annotationName === 'link') return '🔗';
  if (annotationName === 'pageLink') return '📃';

  return referenceAnnotationControls.find((control) => control.name === annotationName)?.icon || '';
}

const dialogFocusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isUsableFocusableElement(element: HTMLElement) {
  if (element.tabIndex < 0) return false;
  if (element.closest('[hidden], [inert], fieldset[disabled]')) return false;
  if (element.getAttribute('aria-hidden') === 'true') return false;

  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;

  return element.getClientRects().length > 0;
}

function getDialogFocusableElements(container: HTMLElement | null) {
  if (!container) return [];

  return Array.from(container.querySelectorAll<HTMLElement>(dialogFocusableSelector)).filter(isUsableFocusableElement);
}

function focusDialogElement(element: HTMLElement | null) {
  if (!element) return;

  element.focus({ preventScroll: true });
}

function useDialogFocusManagement(containerRef: RefObject<HTMLElement | null>) {
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      if (document.activeElement instanceof Node && container.contains(document.activeElement)) return;

      focusDialogElement(getDialogFocusableElements(container)[0] || container);
    }, 0);

    return () => {
      window.clearTimeout(timer);

      const previouslyFocusedElement = previouslyFocusedElementRef.current;
      if (previouslyFocusedElement?.isConnected) {
        focusDialogElement(previouslyFocusedElement);
      }
    };
  }, [containerRef]);

  return useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return;

    const container = containerRef.current;
    const focusableElements = getDialogFocusableElements(container);

    if (!container || focusableElements.length === 0) {
      event.preventDefault();
      focusDialogElement(container);
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement;

    if (event.shiftKey && activeElement === firstElement) {
      event.preventDefault();
      focusDialogElement(lastElement);
    } else if (!event.shiftKey && activeElement === lastElement) {
      event.preventDefault();
      focusDialogElement(firstElement);
    } else if (!(activeElement instanceof Node) || !container.contains(activeElement)) {
      event.preventDefault();
      focusDialogElement(event.shiftKey ? lastElement : firstElement);
    }
  }, [containerRef]);
}

function AnnotationModal({
  title,
  labels,
  children,
  onClose,
  panelClassName = '',
}: {
  title: string;
  labels: Labels;
  children: ReactNode;
  onClose: () => void;
  panelClassName?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const handleDialogKeyDown = useDialogFocusManagement(panelRef);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="editorial-pte-modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        className={`editorial-pte-modal__panel${panelClassName ? ` ${panelClassName}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="editorial-pte-modal__header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="editorial-pte-modal__close"
            aria-label={labels.annotationClose}
            title={labels.annotationClose}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="editorial-pte-modal__body">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

type ExitConfirmationCopy = {
  title: string;
  text: string;
  save: string;
  discard: string;
  cancel: string;
};

function getImageModalExitCopy(labels: Labels): ExitConfirmationCopy {
  return {
    title: labels.unsavedChangesTitle,
    text: labels.unsavedChangesText,
    save: labels.unsavedChangesSave,
    discard: labels.exitWithoutSaving,
    cancel: labels.exitCancel,
  };
}

type SelectedBodyImageFile = {
  file: File;
  previewUrl: string;
  width: number | null;
  height: number | null;
};

function getBodyImageFileValidationError(file: File | null | undefined, labels: Labels) {
  if (!file) return labels.bodyImageMissingFile;

  if (!allowedBodyImageMimeTypes.has(file.type)) {
    return labels.bodyImageInvalidType;
  }

  if (file.size <= 0 || file.size > featuredImageMaxFileSize) {
    return labels.featuredImageInvalidSize;
  }

  return '';
}

function getSelectedBodyImageMetadataLabel(selection: SelectedBodyImageFile | null) {
  if (!selection) return '';

  const parts = [
    selection.width && selection.height ? `${selection.width} × ${selection.height}px` : '',
    formatFileSize(selection.file.size),
    selection.file.type,
  ].filter(Boolean);

  return parts.join(' · ');
}

function BodyImageModal({
  mode,
  labels,
  saveEndpoint,
  initialImage = null,
  assetPreviewUrls = {},
  onAssetPreview,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  saveEndpoint: string;
  initialImage?: BodyImageBlock | null;
  assetPreviewUrls?: Record<string, string>;
  onAssetPreview?: (assetId: string, url: string) => void;
  onApply: (value: Record<string, unknown>, resetCropHotspot?: boolean) => void;
  onClose: () => void;
}) {
  const fileInputId = useId();
  const altId = useId();
  const captionId = useId();
  const displayModeId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<SelectedBodyImageFile | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState('');
  const [statusTone, setStatusTone] = useState<'success' | 'error' | ''>('');
  const [alt, setAlt] = useState(initialImage?.alt || '');
  const [caption, setCaption] = useState(initialImage?.caption || '');
  const [displayMode, setDisplayMode] = useState<ImageDisplayMode>(
    normalizeImageDisplayMode(initialImage?.displayMode, initialImage?.isWide)
  );
  const [isUnsavedChangesModalOpen, setIsUnsavedChangesModalOpen] = useState(false);
  const initialAlt = initialImage?.alt || '';
  const initialCaption = initialImage?.caption || '';
  const initialDisplayMode = normalizeImageDisplayMode(initialImage?.displayMode, initialImage?.isWide);
  const hasUnsavedChanges =
    selectedFile !== null ||
    alt !== initialAlt ||
    caption !== initialCaption ||
    displayMode !== initialDisplayMode;
  const currentPreviewUrl = getBodyImagePreviewUrl(initialImage, 720, assetPreviewUrls);
  const selectedMetadata = getSelectedBodyImageMetadataLabel(selectedFile);
  const currentMetadata = getBodyImageMetadataLabel(initialImage, labels);
  const title = mode === 'insert' ? labels.insertImage : labels.editImage;
  const submitLabel = mode === 'insert' ? labels.insertImage : labels.updateImage;

  useEffect(() => () => {
    if (selectedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }
  }, [selectedFile]);

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setStatus('');
    setStatusTone('');

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const selectFile = async (file: File | null | undefined) => {
    const error = getBodyImageFileValidationError(file, labels);

    if (error || !file) {
      setStatus(error);
      setStatusTone('error');
      return;
    }

    const dimensions = await getImageDimensions(file);

    setSelectedFile({
      file,
      previewUrl: URL.createObjectURL(file),
      width: dimensions.width,
      height: dimensions.height,
    });
    setStatus(labels.bodyImageReady);
    setStatusTone('success');
  };

  const uploadSelectedFile = async () => {
    if (!selectedFile) return null;

    const formData = new FormData();
    formData.set('file', selectedFile.file);

    const response = await fetch(getBodyImageUploadEndpoint(saveEndpoint), {
      method: 'POST',
      body: formData,
    });
    const result = await response.json();

    if (!response.ok || !result?.ok || !result.asset?.id) {
      throw new Error(result?.error || 'body_image_upload_failed');
    }

    return result.asset as EditableArticleBodyImageAsset;
  };

  const applyImage = async () => {
    if (isUploading) return;

    let assetId = getBodyImageAssetRef(initialImage);
    let resetCropHotspot = false;

    setIsUploading(true);
    setStatus(selectedFile ? labels.bodyImageUploading : '');
    setStatusTone('');

    try {
      if (selectedFile) {
        const uploadedAsset = await uploadSelectedFile();
        assetId = uploadedAsset?.id || '';
        if (assetId && uploadedAsset?.url) {
          onAssetPreview?.(assetId, uploadedAsset.url);
        }
        resetCropHotspot = Boolean(initialImage);
      }

      if (!assetId) {
        setStatus(labels.bodyImageMissingFile);
        setStatusTone('error');
        return;
      }

      onApply(
        createBodyImageBlockValue({
          assetId,
          alt,
          caption,
          displayMode,
        }),
        resetCropHotspot
      );
    } catch {
      setStatus(labels.bodyImageUploadFailed);
      setStatusTone('error');
    } finally {
      setIsUploading(false);
    }
  };

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setIsUnsavedChangesModalOpen(true);
      return;
    }

    onClose();
  };

  const discardChanges = () => {
    setIsUnsavedChangesModalOpen(false);
    onClose();
  };

  const saveChangesAndClose = async () => {
    setIsUnsavedChangesModalOpen(false);
    await applyImage();
  };

  return (
    <>
      <AnnotationModal
        title={title}
        labels={labels}
        onClose={requestClose}
        panelClassName="editorial-pte-modal__panel--image"
      >
        <div className="editorial-body-image-modal">
        {mode === 'edit' && (
          <div className="editorial-current-media editorial-current-media--body-image">
            <span>{labels.bodyImageCurrent}</span>
            <div className="editorial-current-media__frame editorial-current-media__frame--body-image">
              {currentPreviewUrl ? (
                <img src={currentPreviewUrl} alt={initialImage?.alt || ''} loading="lazy" decoding="async" />
              ) : (
                <div className="editorial-current-media__placeholder">{labels.bodyImageNoPreview}</div>
              )}
            </div>
            <p className="editorial-file-meta">{currentMetadata}</p>
          </div>
        )}

        <label
          className="editorial-dropzone editorial-dropzone--body-image"
          data-drag-active={isDragActive ? 'true' : undefined}
          htmlFor={fileInputId}
          onDragEnter={(event) => {
            event.preventDefault();
            setIsDragActive(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragActive(true);
          }}
          onDragLeave={() => setIsDragActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragActive(false);
            void selectFile(event.dataTransfer.files?.[0]);
          }}
        >
          <span>{mode === 'edit' ? labels.replaceImage : labels.bodyImageChooseFile}</span>
          <small>{labels.bodyImageDropFile}</small>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => void selectFile(event.currentTarget.files?.[0])}
          />
        </label>
        <p className="editorial-file-meta">{labels.bodyImageFormats}</p>

        {selectedFile && (
          <div className="editorial-local-preview editorial-local-preview--body-image">
            <span>{labels.bodyImageNew}</span>
            <div className="editorial-local-preview__frame editorial-local-preview__frame--body-image">
              <img src={selectedFile.previewUrl} alt="" />
            </div>
            {selectedMetadata && <p className="editorial-file-meta">{selectedMetadata}</p>}
          </div>
        )}

        <label className="editorial-field" htmlFor={altId}>
          <span>{labels.bodyImageAlt}</span>
          <AutoGrowTextField
            id={altId}
            value={alt}
            rows={2}
            maxRows={4}
            maxLength={120}
            ariaLabel={labels.bodyImageAlt}
            singleLine
            onChange={setAlt}
          />
        </label>
        <CharacterCounter value={alt} max={120} warning={labels.cardExcerptWarning} />
        {(selectedFile || initialImage) && !alt.trim() && (
          <p className="editorial-file-advice editorial-file-advice--subtle-warning">
            {labels.bodyImageAltWarning}
          </p>
        )}

        <label className="editorial-field" htmlFor={captionId}>
          <span>{labels.bodyImageCaption}</span>
          <AutoGrowTextField
            id={captionId}
            value={caption}
            rows={2}
            maxRows={4}
            maxLength={500}
            ariaLabel={labels.bodyImageCaption}
            singleLine
            onChange={setCaption}
          />
        </label>

        <label className="editorial-field" htmlFor={displayModeId}>
          <span>{labels.bodyImageDisplayMode}</span>
          <select
            id={displayModeId}
            value={displayMode}
            onChange={(event) => setDisplayMode(normalizeImageDisplayMode(event.target.value))}
          >
            {imageDisplayModes.map((modeOption) => (
              <option key={modeOption} value={modeOption}>
                {getImageDisplayModeLabel(modeOption, labels)}
              </option>
            ))}
          </select>
        </label>

        <p className="editorial-file-meta">{labels.bodyImageOrphanNotice}</p>

        {status && (
          <p className="editorial-file-advice" data-tone={statusTone || undefined} aria-live="polite">
            {status}
          </p>
        )}

        <div className="editorial-body-image-modal__actions">
          {selectedFile && (
            <button type="button" className="editorial-mini-button" onClick={clearSelectedFile} disabled={isUploading}>
              {labels.bodyImageCancelSelection}
            </button>
          )}
          <button type="button" className="editorial-mini-button" onClick={requestClose} disabled={isUploading}>
            {labels.annotationClose}
          </button>
          <button
            type="button"
            className="editorial-button editorial-body-image-modal__submit"
            onClick={applyImage}
            disabled={isUploading || (mode === 'insert' && !selectedFile)}
          >
            {isUploading ? labels.bodyImageUploading : submitLabel}
          </button>
        </div>
        </div>
      </AnnotationModal>

      {isUnsavedChangesModalOpen && (
        <ExitConfirmationModal
          labels={labels}
          copy={getImageModalExitCopy(labels)}
          isSaving={isUploading}
          onSaveAndClose={saveChangesAndClose}
          onDiscard={discardChanges}
          onCancel={() => setIsUnsavedChangesModalOpen(false)}
        />
      )}
    </>
  );
}

type ImageRowDraftItem = {
  key: string;
  source: ImageRowItem | null;
  image: BodyImageBlock | null;
  alt: string;
  caption: string;
  displayMode: ImageDisplayMode;
  selectedFile: SelectedBodyImageFile | null;
};

function getImageRowDraftItemSnapshot(item: ImageRowDraftItem) {
  return {
    key: item.key,
    assetRef: getBodyImageAssetRef(item.image),
    alt: item.alt,
    caption: item.caption,
    displayMode: item.displayMode,
    hasSelectedFile: Boolean(item.selectedFile),
  };
}

function createImageRowDraftItem(item: ImageRowItem): ImageRowDraftItem {
  const image = getImageRowItemImage(item);

  return {
    key: getImageRowItemKey(item),
    source: item,
    image,
    alt: typeof item.alt === 'string' ? item.alt : '',
    caption: typeof item.caption === 'string' ? item.caption : '',
    displayMode: normalizeImageDisplayMode(item.displayMode),
    selectedFile: null,
  };
}

function revokeImageRowDraftItemPreview(item: ImageRowDraftItem) {
  if (item.selectedFile?.previewUrl) {
    URL.revokeObjectURL(item.selectedFile.previewUrl);
  }
}

function getImageRowDraftItemPreviewUrl(
  item: ImageRowDraftItem,
  assetPreviewUrls: Record<string, string>
) {
  if (item.selectedFile?.previewUrl) return item.selectedFile.previewUrl;

  return getBodyImagePreviewUrl(item.image, 540, assetPreviewUrls);
}

function getImageRowDraftItemMetadataLabel(item: ImageRowDraftItem, labels: Labels) {
  if (item.selectedFile) return getSelectedBodyImageMetadataLabel(item.selectedFile);

  const image = item.image;
  const asset = image?.asset;

  if (asset && typeof asset === 'object' && ('dimensions' in asset || 'metadata' in asset)) {
    return getBodyImageMetadataLabel(image, labels);
  }

  return labels.featuredImageMetadataUnavailable;
}

function ImageRowModal({
  mode,
  labels,
  saveEndpoint,
  initialRow = null,
  assetPreviewUrls = {},
  onAssetPreview,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  saveEndpoint: string;
  initialRow?: ImageRowBlock | null;
  assetPreviewUrls?: Record<string, string>;
  onAssetPreview?: (assetId: string, url: string) => void;
  onApply: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const fileInputId = useId();
  const rowItemFieldId = useId();
  const layoutId = useId();
  const groupCaptionId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<ImageRowDraftItem[]>(() =>
    Array.isArray(initialRow?.images) ? initialRow.images.map(createImageRowDraftItem) : []
  );
  const itemsRef = useRef(items);
  const initialItemsSnapshotRef = useRef(items.map(getImageRowDraftItemSnapshot));
  const initialLayout = normalizeImageRowLayout(initialRow?.layout);
  const initialGroupCaption = typeof initialRow?.groupCaption === 'string' ? initialRow.groupCaption : '';
  const [layout, setLayout] = useState<ImageRowLayout>(initialLayout);
  const [groupCaption, setGroupCaption] = useState(initialGroupCaption);
  const [isDragActive, setIsDragActive] = useState(false);
  const [draggedItemKey, setDraggedItemKey] = useState<string | null>(null);
  const [dragOverItemKey, setDragOverItemKey] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState('');
  const [statusTone, setStatusTone] = useState<'success' | 'error' | ''>('');
  const [isUnsavedChangesModalOpen, setIsUnsavedChangesModalOpen] = useState(false);
  const title = mode === 'insert' ? labels.insertImageRow : labels.editImageRow;
  const submitLabel = mode === 'insert' ? labels.insertImageRow : labels.updateImageRow;
  const hasUnsavedChanges =
    JSON.stringify(items.map(getImageRowDraftItemSnapshot)) !== JSON.stringify(initialItemsSnapshotRef.current) ||
    layout !== initialLayout ||
    groupCaption !== initialGroupCaption;

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => () => {
    itemsRef.current.forEach(revokeImageRowDraftItemPreview);
  }, []);

  const resetFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const setItemAt = (index: number, patch: Partial<ImageRowDraftItem>) => {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      if (patch.selectedFile && item.selectedFile?.previewUrl) {
        URL.revokeObjectURL(item.selectedFile.previewUrl);
      }

      return {
        ...item,
        ...patch,
      };
    }));
  };

  const createDraftItemFromFile = async (file: File) => {
    const dimensions = await getImageDimensions(file);

    return {
      key: getKey(),
      source: null,
      image: null,
      alt: '',
      caption: '',
      displayMode: 'cover' as ImageDisplayMode,
      selectedFile: {
        file,
        previewUrl: URL.createObjectURL(file),
        width: dimensions.width,
        height: dimensions.height,
      },
    };
  };

  const addFiles = async (fileList: FileList | File[] | null | undefined) => {
    const files = Array.from(fileList || []);

    if (files.length === 0) return;
    if (items.length + files.length > imageRowMaxImages) {
      setStatus(labels.imageRowMaxCount);
      setStatusTone('error');
      resetFileInput();
      return;
    }

    for (const file of files) {
      const error = getBodyImageFileValidationError(file, labels);

      if (error) {
        setStatus(error);
        setStatusTone('error');
        resetFileInput();
        return;
      }
    }

    const nextItems = await Promise.all(files.map(createDraftItemFromFile));

    setItems((current) => [...current, ...nextItems]);
    setStatus(labels.imageRowReady);
    setStatusTone('success');
    resetFileInput();
  };

  const replaceItemFile = async (index: number, file: File | null | undefined) => {
    if (!items[index] || !file) return;

    const error = getBodyImageFileValidationError(file, labels);

    if (error) {
      setStatus(error);
      setStatusTone('error');
      resetFileInput();
      return;
    }

    const dimensions = await getImageDimensions(file);
    setItemAt(index, {
      selectedFile: {
        file,
        previewUrl: URL.createObjectURL(file),
        width: dimensions.width,
        height: dimensions.height,
      },
    });
    setStatus(labels.imageRowReady);
    setStatusTone('success');
    resetFileInput();
  };

  const removeItem = (index: number) => {
    if (items.length <= imageRowMinImages) {
      setStatus(labels.imageRowMinCount);
      setStatusTone('error');
      return;
    }

    setItems((current) => {
      const item = current[index];
      if (item) revokeImageRowDraftItemPreview(item);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
    setStatus('');
    setStatusTone('');
  };

  const moveItem = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;

    if (targetIndex < 0 || targetIndex >= items.length) return;

    setItems((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
  };

  const reorderItems = (sourceKey: string, targetKey: string) => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;

    setItems((current) => {
      const sourceIndex = current.findIndex((item) => item.key === sourceKey);
      const targetIndex = current.findIndex((item) => item.key === targetKey);

      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;

      const next = [...current];
      const [item] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
  };

  const handleItemDragStart = (event: DragEvent<HTMLDivElement>, itemKey: string) => {
    if (isUploading) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', itemKey);
    setDraggedItemKey(itemKey);
    setDragOverItemKey(null);
  };

  const handleItemDragOver = (event: DragEvent<HTMLElement>, itemKey: string) => {
    if (isUploading || !draggedItemKey || draggedItemKey === itemKey) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverItemKey(itemKey);
  };

  const handleItemDrop = (event: DragEvent<HTMLElement>, itemKey: string) => {
    event.preventDefault();

    const sourceKey = event.dataTransfer.getData('text/plain') || draggedItemKey;

    if (sourceKey) {
      reorderItems(sourceKey, itemKey);
    }

    setDraggedItemKey(null);
    setDragOverItemKey(null);
  };

  const handleItemDragEnd = () => {
    setDraggedItemKey(null);
    setDragOverItemKey(null);
  };

  const uploadItemFile = async (item: ImageRowDraftItem) => {
    if (!item.selectedFile) return null;

    const formData = new FormData();
    formData.set('file', item.selectedFile.file);

    const response = await fetch(getBodyImageUploadEndpoint(saveEndpoint), {
      method: 'POST',
      body: formData,
    });
    const result = await response.json();

    if (!response.ok || !result?.ok || !result.asset?.id) {
      throw new Error(result?.error || 'image_row_upload_failed');
    }

    return result.asset as EditableArticleBodyImageAsset;
  };

  const applyImageRow = async () => {
    if (isUploading) return;

    if (items.length < imageRowMinImages) {
      setStatus(labels.imageRowMissingImages);
      setStatusTone('error');
      return;
    }

    if (items.length > imageRowMaxImages) {
      setStatus(labels.imageRowMaxCount);
      setStatusTone('error');
      return;
    }

    setIsUploading(true);
    setStatus(labels.imageRowUploading);
    setStatusTone('');

    try {
      const nextImages: ImageRowItem[] = [];

      for (const item of items) {
        const uploadedAsset = await uploadItemFile(item);
        const assetId = uploadedAsset?.id || getBodyImageAssetRef(item.image);

        if (uploadedAsset?.id && uploadedAsset.url) {
          onAssetPreview?.(uploadedAsset.id, uploadedAsset.url);
        }

        if (!assetId) {
          setStatus(labels.imageRowMissingImages);
          setStatusTone('error');
          return;
        }

        nextImages.push(createImageRowImageValue({
          source: item.source || { _key: item.key, image: item.image || undefined },
          assetId,
          alt: item.alt,
          caption: item.caption,
          displayMode: item.displayMode,
          resetCropHotspot: Boolean(uploadedAsset),
        }));
      }

      onApply(createImageRowBlockValue({
        images: nextImages,
        groupCaption,
        layout,
      }));
    } catch {
      setStatus(labels.imageRowUploadFailed);
      setStatusTone('error');
    } finally {
      setIsUploading(false);
    }
  };

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setIsUnsavedChangesModalOpen(true);
      return;
    }

    onClose();
  };

  const discardChanges = () => {
    setIsUnsavedChangesModalOpen(false);
    onClose();
  };

  const saveChangesAndClose = async () => {
    setIsUnsavedChangesModalOpen(false);
    await applyImageRow();
  };

  return (
    <>
      <AnnotationModal
        title={title}
        labels={labels}
        onClose={requestClose}
        panelClassName="editorial-pte-modal__panel--image-row"
      >
        <div className="editorial-image-row-modal">
        <label
          className="editorial-dropzone editorial-dropzone--body-image"
          data-drag-active={isDragActive ? 'true' : undefined}
          htmlFor={fileInputId}
          onDragEnter={(event) => {
            event.preventDefault();
            setIsDragActive(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragActive(true);
          }}
          onDragLeave={() => setIsDragActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragActive(false);
            void addFiles(event.dataTransfer.files);
          }}
        >
          <span>{items.length > 0 ? labels.imageRowAddImages : labels.imageRowChooseFiles}</span>
          <small>{labels.imageRowDropFiles}</small>
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={(event) => void addFiles(event.currentTarget.files)}
          />
        </label>
        <p className="editorial-file-meta">{labels.imageRowFormats}</p>

        <section className="editorial-image-row-modal__section" aria-label={labels.imageRowSelectedImages}>
          <div className="editorial-image-row-modal__section-header">
            <span>{labels.imageRowSelectedImages}</span>
            <small>{items.length} / {imageRowMaxImages}</small>
          </div>

          {items.length > 0 ? (
            <div className="editorial-image-row-modal__items">
              {items.map((item, index) => {
                const previewUrl = getImageRowDraftItemPreviewUrl(item, assetPreviewUrls);
                const metadata = getImageRowDraftItemMetadataLabel(item, labels);
                const altFieldId = `${rowItemFieldId}-${item.key}-alt`;
                const captionFieldId = `${rowItemFieldId}-${item.key}-caption`;
                const displayModeFieldId = `${rowItemFieldId}-${item.key}-display-mode`;
                const replaceFieldId = `${rowItemFieldId}-${item.key}-replace`;

                return (
                  <article
                    className="editorial-image-row-modal__item"
                    data-dragging={draggedItemKey === item.key ? 'true' : undefined}
                    data-drag-over={dragOverItemKey === item.key ? 'true' : undefined}
                    key={item.key}
                    onDragOver={(event) => handleItemDragOver(event, item.key)}
                    onDrop={(event) => handleItemDrop(event, item.key)}
                  >
                    <div className="editorial-image-row-modal__item-heading">
                      <span>{labels.imageRowImageSettings}</span>
                      <small>{index + 1} / {items.length}</small>
                    </div>

                    <div
                      className="editorial-image-row-modal__item-preview"
                      draggable={!isUploading}
                      title={labels.bodyImageDragHandle}
                      onDragStart={(event) => handleItemDragStart(event, item.key)}
                      onDragEnd={handleItemDragEnd}
                    >
                      {previewUrl ? (
                        <img src={previewUrl} alt={item.alt || ''} loading="lazy" decoding="async" draggable={false} />
                      ) : (
                        <span>{labels.bodyImageNoPreview}</span>
                      )}
                    </div>

                    {metadata && <p className="editorial-file-meta">{metadata}</p>}

                    <label className="editorial-field" htmlFor={altFieldId}>
                      <span>{labels.bodyImageAlt}</span>
                      <AutoGrowTextField
                        id={altFieldId}
                        value={item.alt}
                        rows={2}
                        maxRows={4}
                        maxLength={120}
                        ariaLabel={labels.bodyImageAlt}
                        singleLine
                        onChange={(value) => setItemAt(index, { alt: value })}
                      />
                    </label>
                    <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                      {labels.bodyImageAltWarning}
                    </p>
                    <CharacterCounter value={item.alt} max={120} warning={labels.cardExcerptWarning} />

                    <label className="editorial-field" htmlFor={captionFieldId}>
                      <span>{labels.bodyImageCaption}</span>
                      <AutoGrowTextField
                        id={captionFieldId}
                        value={item.caption}
                        rows={2}
                        maxRows={4}
                        maxLength={500}
                        ariaLabel={labels.bodyImageCaption}
                        singleLine
                        onChange={(value) => setItemAt(index, { caption: value })}
                      />
                    </label>

                    <label className="editorial-field" htmlFor={displayModeFieldId}>
                      <span>{labels.bodyImageDisplayMode}</span>
                      <select
                        id={displayModeFieldId}
                        value={item.displayMode}
                        onChange={(event) => setItemAt(index, { displayMode: normalizeImageDisplayMode(event.target.value) })}
                      >
                        {imageDisplayModes.map((modeOption) => (
                          <option key={modeOption} value={modeOption}>
                            {getImageDisplayModeLabel(modeOption, labels)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="editorial-image-row-modal__item-actions">
                      <button
                        type="button"
                        className="editorial-image-row-modal__icon-button"
                        aria-label={labels.imageRowMoveLeft}
                        title={labels.imageRowMoveLeft}
                        onClick={() => moveItem(index, 'left')}
                        disabled={isUploading || index === 0}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        className="editorial-image-row-modal__icon-button"
                        aria-label={labels.imageRowMoveRight}
                        title={labels.imageRowMoveRight}
                        onClick={() => moveItem(index, 'right')}
                        disabled={isUploading || index === items.length - 1}
                      >
                        →
                      </button>
                      <label
                        className="editorial-mini-button editorial-image-row-modal__replace-control"
                        htmlFor={replaceFieldId}
                        data-disabled={isUploading ? 'true' : undefined}
                      >
                        <span>{labels.replaceImage}</span>
                        <input
                          id={replaceFieldId}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          disabled={isUploading}
                          onChange={(event) => {
                            void replaceItemFile(index, event.currentTarget.files?.[0]);
                            event.currentTarget.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="editorial-mini-button editorial-mini-button--danger"
                        onClick={() => removeItem(index)}
                        disabled={isUploading}
                      >
                        {labels.imageRowRemoveImage}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="editorial-file-meta">{labels.imageRowMissingImages}</p>
          )}
        </section>

        <label className="editorial-field" htmlFor={layoutId}>
          <span>{labels.imageRowLayout}</span>
          <select
            id={layoutId}
            value={layout}
            onChange={(event) => setLayout(normalizeImageRowLayout(event.target.value))}
          >
            {imageRowLayouts.map((layoutOption) => (
              <option key={layoutOption} value={layoutOption}>
                {getImageRowLayoutLabel(layoutOption, labels)}
              </option>
            ))}
          </select>
        </label>

        <label className="editorial-field" htmlFor={groupCaptionId}>
          <span>{labels.imageRowGroupCaption}</span>
          <AutoGrowTextField
            id={groupCaptionId}
            value={groupCaption}
            rows={2}
            maxRows={4}
            maxLength={800}
            ariaLabel={labels.imageRowGroupCaption}
            onChange={setGroupCaption}
          />
        </label>

        <p className="editorial-file-meta">{labels.bodyImageOrphanNotice}</p>

        {status && (
          <p className="editorial-file-advice" data-tone={statusTone || undefined} aria-live="polite">
            {status}
          </p>
        )}

        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={requestClose} disabled={isUploading}>
            {labels.annotationClose}
          </button>
          <button
            type="button"
            className="editorial-button editorial-body-image-modal__submit"
            onClick={applyImageRow}
            disabled={isUploading || items.length < imageRowMinImages || items.length > imageRowMaxImages}
          >
            {isUploading ? labels.imageRowUploading : submitLabel}
          </button>
        </div>
        </div>
      </AnnotationModal>

      {isUnsavedChangesModalOpen && (
        <ExitConfirmationModal
          labels={labels}
          copy={getImageModalExitCopy(labels)}
          isSaving={isUploading}
          onSaveAndClose={saveChangesAndClose}
          onDiscard={discardChanges}
          onCancel={() => setIsUnsavedChangesModalOpen(false)}
        />
      )}
    </>
  );
}

function VideoModal({
  mode,
  labels,
  initialVideo = null,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  initialVideo?: VideoBlock | null;
  onApply: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const urlId = useId();
  const titleId = useId();
  const [url, setUrl] = useState(typeof initialVideo?.url === 'string' ? initialVideo.url : '');
  const [title, setTitle] = useState(typeof initialVideo?.title === 'string' ? initialVideo.title : '');
  const [status, setStatus] = useState('');
  const modalTitle = mode === 'insert' ? labels.insertVideo : labels.editVideo;
  const submitLabel = mode === 'insert' ? labels.insertVideo : labels.updateVideo;

  const applyVideo = () => {
    const normalizedUrl = normalizeYouTubeVideoUrl(url);

    if (!url.trim()) {
      setStatus(labels.videoUrlRequired);
      return;
    }

    if (!normalizedUrl) {
      setStatus(labels.videoUrlInvalid);
      return;
    }

    onApply(createVideoBlockValue({
      url: normalizedUrl,
      title,
    }));
  };

  return (
    <AnnotationModal
      title={modalTitle}
      labels={labels}
      onClose={onClose}
      panelClassName="editorial-pte-modal__panel--video"
    >
      <div className="editorial-video-modal">
        <label className="editorial-field" htmlFor={urlId}>
          <span>{labels.videoUrl}</span>
          <input
            id={urlId}
            value={url}
            type="url"
            inputMode="url"
            placeholder="https://"
            onChange={(event) => {
              setUrl(event.target.value);
              setStatus('');
            }}
          />
        </label>

        <label className="editorial-field" htmlFor={titleId}>
          <span>{labels.videoTitle}</span>
          <AutoGrowTextField
            id={titleId}
            value={title}
            rows={2}
            maxRows={3}
            maxLength={160}
            ariaLabel={labels.videoTitle}
            singleLine
            onChange={setTitle}
          />
        </label>

        {status && (
          <p className="editorial-file-advice" data-tone="error" aria-live="polite">
            {status}
          </p>
        )}

        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={onClose}>
            {labels.annotationClose}
          </button>
          <button type="button" className="editorial-button editorial-body-image-modal__submit" onClick={applyVideo}>
            {submitLabel}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

type VideoRowDraftItem = {
  key: string;
  source: VideoRowItem | null;
  url: string;
  title: string;
  caption: string;
};

function createEmptyVideoRowDraftItem(): VideoRowDraftItem {
  return {
    key: getKey(),
    source: null,
    url: '',
    title: '',
    caption: '',
  };
}

function createVideoRowDraftItem(item: VideoRowItem): VideoRowDraftItem {
  return {
    key: getVideoRowItemKey(item),
    source: item,
    url: typeof item.url === 'string' ? item.url : '',
    title: typeof item.title === 'string' ? item.title : '',
    caption: typeof item.caption === 'string' ? item.caption : '',
  };
}

function VideoRowModal({
  mode,
  labels,
  initialRow = null,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  initialRow?: VideoRowBlock | null;
  onApply: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const rowItemFieldId = useId();
  const groupCaptionId = useId();
  const [items, setItems] = useState<VideoRowDraftItem[]>(() => {
    const initialItems = Array.isArray(initialRow?.videos)
      ? initialRow.videos.slice(0, videoRowMaxVideos).map(createVideoRowDraftItem)
      : [];

    return initialItems.length > 0 ? initialItems : [createEmptyVideoRowDraftItem()];
  });
  const [groupCaption, setGroupCaption] = useState(typeof initialRow?.groupCaption === 'string' ? initialRow.groupCaption : '');
  const [status, setStatus] = useState('');
  const title = mode === 'insert' ? labels.insertVideoRow : labels.editVideoRow;
  const submitLabel = mode === 'insert' ? labels.insertVideoRow : labels.updateVideoRow;

  const setItemAt = (index: number, patch: Partial<VideoRowDraftItem>) => {
    setItems((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, ...patch } : item
    )));
    setStatus('');
  };

  const addItem = () => {
    if (items.length >= videoRowMaxVideos) {
      setStatus(labels.videoRowMaxCount);
      return;
    }

    setItems((current) => [...current, createEmptyVideoRowDraftItem()]);
    setStatus('');
  };

  const removeItem = (index: number) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setStatus('');
  };

  const moveItem = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;

    if (targetIndex < 0 || targetIndex >= items.length) return;

    setItems((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
  };

  const applyVideoRow = () => {
    const completeItems = items
      .map((item) => ({
        ...item,
        url: normalizeYouTubeVideoUrl(item.url),
      }))
      .filter((item) => item.url);

    if (completeItems.length < videoRowMinVideos) {
      setStatus(labels.videoRowMissingVideos);
      return;
    }

    if (completeItems.length > videoRowMaxVideos) {
      setStatus(labels.videoRowMaxCount);
      return;
    }

    if (completeItems.length !== items.length) {
      setStatus(labels.videoUrlInvalid);
      return;
    }

    onApply(createVideoRowBlockValue({
      videos: completeItems,
      groupCaption,
    }));
  };

  return (
    <AnnotationModal
      title={title}
      labels={labels}
      onClose={onClose}
      panelClassName="editorial-pte-modal__panel--video-row"
    >
      <div className="editorial-video-row-modal">
        <section className="editorial-image-row-modal__section" aria-label={labels.videoRowItems}>
          <div className="editorial-image-row-modal__section-header">
            <span>{labels.videoRowItems}</span>
            <small>{items.length} / {videoRowMaxVideos}</small>
          </div>

          <div className="editorial-image-row-modal__items">
            {items.map((item, index) => {
              const urlFieldId = `${rowItemFieldId}-${item.key}-url`;
              const titleFieldId = `${rowItemFieldId}-${item.key}-title`;
              const captionFieldId = `${rowItemFieldId}-${item.key}-caption`;
              const thumbnailUrl = getYouTubeThumbnailUrl(item.url);

              return (
                <article className="editorial-image-row-modal__item editorial-video-row-modal__item" key={item.key}>
                  <div className="editorial-image-row-modal__item-heading">
                    <span>{labels.videoRowItemSettings}</span>
                    <small>{index + 1} / {items.length}</small>
                  </div>

                  <div className="editorial-image-row-modal__item-preview editorial-video-row-modal__item-preview">
                    {thumbnailUrl ? (
                      <img src={thumbnailUrl} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <span>{labels.videoPreview}</span>
                    )}
                  </div>

                  <label className="editorial-field" htmlFor={urlFieldId}>
                    <span>{labels.videoUrl}</span>
                    <input
                      id={urlFieldId}
                      value={item.url}
                      type="url"
                      inputMode="url"
                      placeholder="https://"
                      onChange={(event) => setItemAt(index, { url: event.target.value })}
                    />
                  </label>

                  <label className="editorial-field" htmlFor={titleFieldId}>
                    <span>{labels.videoTitle}</span>
                    <AutoGrowTextField
                      id={titleFieldId}
                      value={item.title}
                      rows={2}
                      maxRows={3}
                      maxLength={160}
                      ariaLabel={labels.videoTitle}
                      singleLine
                      onChange={(value) => setItemAt(index, { title: value })}
                    />
                  </label>

                  <label className="editorial-field" htmlFor={captionFieldId}>
                    <span>{labels.videoCaption}</span>
                    <AutoGrowTextField
                      id={captionFieldId}
                      value={item.caption}
                      rows={2}
                      maxRows={4}
                      maxLength={500}
                      ariaLabel={labels.videoCaption}
                      onChange={(value) => setItemAt(index, { caption: value })}
                    />
                  </label>

                  <div className="editorial-image-row-modal__item-actions">
                    <button
                      type="button"
                      className="editorial-image-row-modal__icon-button"
                      aria-label={labels.videoRowMoveLeft}
                      title={labels.videoRowMoveLeft}
                      onClick={() => moveItem(index, 'left')}
                      disabled={index === 0}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="editorial-image-row-modal__icon-button"
                      aria-label={labels.videoRowMoveRight}
                      title={labels.videoRowMoveRight}
                      onClick={() => moveItem(index, 'right')}
                      disabled={index === items.length - 1}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className="editorial-mini-button editorial-mini-button--danger"
                      onClick={() => removeItem(index)}
                      disabled={items.length <= videoRowMinVideos}
                    >
                      {labels.videoRowRemoveVideo}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <button
            type="button"
            className="editorial-mini-button"
            onClick={addItem}
            disabled={items.length >= videoRowMaxVideos}
          >
            {labels.videoRowAddVideo}
          </button>
        </section>

        <label className="editorial-field" htmlFor={groupCaptionId}>
          <span>{labels.videoRowGroupCaption}</span>
          <AutoGrowTextField
            id={groupCaptionId}
            value={groupCaption}
            rows={2}
            maxRows={4}
            maxLength={800}
            ariaLabel={labels.videoRowGroupCaption}
            onChange={setGroupCaption}
          />
        </label>

        {status && (
          <p className="editorial-file-advice" data-tone="error" aria-live="polite">
            {status}
          </p>
        )}

        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={onClose}>
            {labels.annotationClose}
          </button>
          <button
            type="button"
            className="editorial-button editorial-body-image-modal__submit"
            onClick={applyVideoRow}
            disabled={items.length < videoRowMinVideos || items.length > videoRowMaxVideos}
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

// Read the live value when applying: mutation events can be batched while typing.
function QuoteContentSnapshot({ readContentRef }: {
  readContentRef: RefObject<(() => PortableTextBlock[]) | null>;
}) {
  const editor = useEditor();
  useEffect(() => {
    readContentRef.current = () => selectors.getValue(editor.getSnapshot());
    return () => { readContentRef.current = null; };
  }, [editor, readContentRef]);
  return null;
}

function AsideContentEditor({
  textOnly = false,
  readContentRef,
  content,
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  onChange,
}: {
  textOnly?: boolean;
  readContentRef?: RefObject<(() => PortableTextBlock[]) | null>;
  content: PortableTextBlock[];
  labels: Labels;
  language: ArticleLanguage;
  currentArticleId: string;
  saveEndpoint: string;
  assetPreviewUrls: Record<string, string>;
  onAssetPreview: (assetId: string, url: string) => void;
  onChange: (content: PortableTextBlock[]) => void;
}) {
  const nestedNodes = useMemo(
    () => [
      defineBlockObject({
        type: 'image',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={language}
            currentArticleId={currentArticleId}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={assetPreviewUrls}
            onAssetPreview={onAssetPreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'imageRow',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={language}
            currentArticleId={currentArticleId}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={assetPreviewUrls}
            onAssetPreview={onAssetPreview}
          />
        ),
      }),
    ],
    [assetPreviewUrls, currentArticleId, labels, language, onAssetPreview, saveEndpoint]
  );

  return (
    <EditorProvider
      initialConfig={{
        schemaDefinition: textOnly ? quoteSchemaDefinition : asideSchemaDefinition,
        initialValue: content,
        keyGenerator: getKey,
      }}
    >
      {readContentRef && <QuoteContentSnapshot readContentRef={readContentRef} />}
      <EventListenerPlugin
        on={(event) => {
          if (event.type === 'mutation') {
            onChange(event.value || []);
          }
        }}
      />
      <NodePlugin nodes={textOnly ? [] : nestedNodes} />
      <Toolbar
        variant={textOnly ? "quote" : "aside"}
        labels={labels}
        language={language}
        currentArticleId={currentArticleId}
        saveEndpoint={saveEndpoint}
        assetPreviewUrls={assetPreviewUrls}
        onAssetPreview={onAssetPreview}
      />
      <PortableTextEditable
        className="editorial-pte editorial-pte--nested"
        aria-label={textOnly ? labels.quoteText : undefined}
        aria-required={textOnly || undefined}
        renderAnnotation={renderAnnotation}
        renderDecorator={renderDecorator}
        renderListItem={renderListItem}
        renderStyle={renderStyle}
        spellCheck
      />
    </EditorProvider>
  );
}

const QuoteTextEditor = memo(AsideContentEditor);

function QuoteModal({ mode, labels, language, currentArticleId, saveEndpoint,
  initialQuote = null, assetPreviewUrls = {}, onAssetPreview, onApply, onClose,
}: {
  mode: 'insert' | 'edit'; labels: Labels; language: ArticleLanguage;
  currentArticleId: string; saveEndpoint: string; initialQuote?: QuoteBlock | null;
  assetPreviewUrls?: Record<string, string>; onAssetPreview: (id: string, url: string) => void;
  onApply: (value: Record<string, unknown>) => void; onClose: () => void;
}) {
  const initialContent = useRef<PortableTextBlock[]>(initialQuote?.content || []);
  const [content, setContent] = useState<PortableTextBlock[]>(initialContent.current);
  const [attribution, setAttribution] = useState(initialQuote?.attribution || '');
  const [source, setSource] = useState(initialQuote?.source || '');
  const [confirmExit, setConfirmExit] = useState(false);
  const [error, setError] = useState(false);
  const onContentChange = useCallback((value: PortableTextBlock[]) => { setContent(value); setError(false); }, []);
  const textId = useId();
  const readContentRef = useRef<(() => PortableTextBlock[]) | null>(null);
  const initial = useRef(JSON.stringify({ content, attribution, source }));
  const dirty = initial.current !== JSON.stringify({ content, attribution, source });
  const hasText = (value: PortableTextBlock[]) => value.some(block => block._type === 'block' &&
    (block.children as any[] || []).some(span => String(span.text || '').trim()));
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const apply = () => {
    setConfirmExit(false);
    const currentContent = readContentRef.current?.() || content;
    if (!hasText(currentContent)) { setError(true); return; }
    onApply({ content: currentContent, ...(attribution.trim() ? { attribution } : {}), ...(source.trim() ? { source } : {}) });
  };
  const requestClose = () => {
    if (confirmExit) return;
    // Escape in a nested link dialog belongs to that dialog only.
    const dialogs = document.querySelectorAll('.editorial-pte-modal__panel');
    if (!dialogs[dialogs.length - 1]?.classList.contains('editorial-pte-modal__panel--quote')) return;
    const currentContent = readContentRef.current?.() || content;
    if (initial.current !== JSON.stringify({ content: currentContent, attribution, source })) setConfirmExit(true);
    else onClose();
  };
  return <>
    <AnnotationModal title={mode === 'insert' ? labels.insertQuote : labels.editQuote}
      labels={labels} onClose={requestClose} panelClassName="editorial-pte-modal__panel--aside editorial-pte-modal__panel--quote">
      <div className="editorial-aside-modal">
        <div className="editorial-field" role="group" aria-labelledby={textId}>
          <span id={textId}>{labels.quoteText}</span>
          <p>{labels.quoteHelp}</p>
          <QuoteTextEditor textOnly readContentRef={readContentRef} content={initialContent.current} labels={labels} language={language}
            currentArticleId={currentArticleId} saveEndpoint={saveEndpoint}
            assetPreviewUrls={assetPreviewUrls} onAssetPreview={onAssetPreview} onChange={onContentChange} />
          {error && <p role="alert">{labels.quoteRequired}</p>}
        </div>
        <label className="editorial-field"><span>{labels.quoteAttribution}</span>
          <AutoGrowTextField singleLine value={attribution} onChange={setAttribution} />
        </label>
        <label className="editorial-field"><span>{labels.quoteSource}</span>
          <AutoGrowTextField singleLine value={source} onChange={setSource} />
        </label>
        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={requestClose}>{labels.annotationClose}</button>
          <button type="button" className="editorial-button" onClick={apply}>
            {mode === 'insert' ? labels.insertQuote : labels.updateQuote}
          </button>
        </div>
      </div>
    </AnnotationModal>
    {confirmExit && <ExitConfirmationModal labels={labels} copy={getImageModalExitCopy(labels)} isSaving={false}
      onSaveAndClose={apply} onDiscard={onClose} onCancel={() => setConfirmExit(false)} />}
  </>;
}

function AsideBoxModal({
  mode,
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  initialAside = null,
  assetPreviewUrls = {},
  onAssetPreview,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  language: ArticleLanguage;
  currentArticleId: string;
  saveEndpoint: string;
  initialAside?: AsideBoxBlock | null;
  assetPreviewUrls?: Record<string, string>;
  onAssetPreview: (assetId: string, url: string) => void;
  onApply: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const toneId = useId();
  const [title, setTitle] = useState(typeof initialAside?.title === 'string' ? initialAside.title : '');
  const [tone, setTone] = useState<AsideTone>(normalizeAsideTone(initialAside?.tone));
  const [content, setContent] = useState<PortableTextBlock[]>(() => normalizeAsideContentForEditor(initialAside?.content));
  const modalTitle = mode === 'insert' ? labels.insertAsideBox : labels.editAsideBox;
  const submitLabel = mode === 'insert' ? labels.insertAsideBox : labels.updateAsideBox;

  const applyAsideBox = () => {
    onApply(createAsideBoxBlockValue({
      title,
      tone,
      content,
    }));
  };

  return (
    <AnnotationModal
      title={modalTitle}
      labels={labels}
      onClose={onClose}
      panelClassName="editorial-pte-modal__panel--aside"
    >
      <div className="editorial-aside-modal">
        <label className="editorial-field" htmlFor={titleId}>
          <span>{labels.asideTitle}</span>
          <AutoGrowTextField
            id={titleId}
            value={title}
            rows={2}
            maxRows={3}
            maxLength={160}
            ariaLabel={labels.asideTitle}
            singleLine
            onChange={setTitle}
          />
        </label>

        <label className="editorial-field" htmlFor={toneId}>
          <span>{labels.asideTone}</span>
          <select
            id={toneId}
            value={tone}
            onChange={(event) => setTone(normalizeAsideTone(event.target.value))}
          >
            {asideTones.map((toneOption) => (
              <option key={toneOption} value={toneOption}>
                {getAsideToneLabel(toneOption, labels)}
              </option>
            ))}
          </select>
        </label>

        <section className="editorial-aside-modal__content" aria-label={labels.asideContent}>
          <div className="editorial-aside-modal__heading">
            <span>{labels.asideContent}</span>
            <small>{labels.asideContentHelp}</small>
          </div>
          <AsideContentEditor
            content={content}
            labels={labels}
            language={language}
            currentArticleId={currentArticleId}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={assetPreviewUrls}
            onAssetPreview={onAssetPreview}
            onChange={setContent}
          />
        </section>

        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={onClose}>
            {labels.annotationClose}
          </button>
          <button type="button" className="editorial-button editorial-body-image-modal__submit" onClick={applyAsideBox}>
            {submitLabel}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

function AffiliateProductsBlockModal({
  mode,
  labels,
  monetization,
  initialBlock = null,
  onApply,
  onClose,
}: {
  mode: 'insert' | 'edit';
  labels: Labels;
  monetization?: EditableArticleMonetization | null;
  initialBlock?: AffiliateProductsBlock | null;
  onApply: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const productOptions = useMemo(
    () => getAffiliateProductOptions(monetization, labels),
    [labels, monetization]
  );
  const productOptionMap = useMemo(
    () => new Map(productOptions.map((product) => [product.key, product])),
    [productOptions]
  );
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() =>
    getAffiliateProductsBlockKeys(initialBlock)
  );
  const modalTitle = mode === 'insert'
    ? labels.insertAffiliateProducts
    : labels.editAffiliateProducts;
  const submitLabel = mode === 'insert'
    ? labels.insertAffiliateProducts
    : labels.updateAffiliateProducts;
  const validSelectedKeys = selectedKeys.filter((key) => productOptionMap.has(key));
  const missingSelectedKeys = selectedKeys.filter((key) => !productOptionMap.has(key));
  const canApply = validSelectedKeys.length > 0;

  const toggleProduct = (productKey: string) => {
    setSelectedKeys((currentKeys) => {
      if (currentKeys.includes(productKey)) {
        return currentKeys.filter((key) => key !== productKey);
      }

      return [...currentKeys, productKey];
    });
  };

  const applyBlock = () => {
    if (!canApply) return;

    onApply(createAffiliateProductsBlockValue(validSelectedKeys));
  };

  return (
    <AnnotationModal
      title={modalTitle}
      labels={labels}
      onClose={onClose}
      panelClassName="editorial-pte-modal__panel--affiliate-products"
    >
      <div className="editorial-affiliate-products-modal">
        {productOptions.length === 0 ? (
          <p className="editorial-affiliate-products-modal__notice">{labels.affiliateProductsEmpty}</p>
        ) : (
          <fieldset className="editorial-affiliate-products-modal__fieldset">
            <legend>{labels.affiliateProductsSelectLabel}</legend>

            <div className="editorial-affiliate-products-modal__options">
              {productOptions.map((product) => (
                <label className="editorial-affiliate-products-modal__option" key={product.key}>
                  <input
                    type="checkbox"
                    checked={selectedKeys.includes(product.key)}
                    onChange={() => toggleProduct(product.key)}
                  />
                  <span>
                    <strong>{product.name}</strong>
                    <small>
                      {[product.productType, getAffiliateProductsOfferCountLabel(product.offersCount, labels)]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {missingSelectedKeys.length > 0 && (
          <p className="editorial-affiliate-products-modal__notice" data-tone="warning">
            {labels.affiliateProductsMissingProduct}
          </p>
        )}

        {productOptions.length > 0 && validSelectedKeys.length === 0 && (
          <p className="editorial-affiliate-products-modal__notice">{labels.affiliateProductsNoSelection}</p>
        )}

        <div className="editorial-body-image-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={onClose}>
            {labels.annotationClose}
          </button>
          <button
            type="button"
            className="editorial-button editorial-body-image-modal__submit"
            disabled={!canApply}
            onClick={applyBlock}
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

type ToolbarMenu = 'structure' | 'text' | 'link' | 'insert' | 'document' | 'contextLink';
type SaveMode = 'manual' | 'autosave';
type WorkflowAction = 'submit' | 'request_changes' | 'approve';
type TypeChangeRequest = {
  nextType: ArticleType;
  cleanupItems: string[];
};

const AUTOSAVE_IDLE_DELAY_MS = 12000;

function createEmptyGameInfo(): EditableArticleGameInfo {
  return {
    releaseYear: null,
    mediaFormat: [],
    cover: null,
  };
}

function createEmptyRating(): EditableArticleRating {
  return {
    grafica: null,
    sonoro: null,
    giocabilita: null,
    longevita: null,
    overall: null,
    summary: '',
  };
}

function createDefaultMonetization(language: ArticleLanguage = 'it'): EditableArticleMonetization {
  const isEnglishArticle = language === 'en';

  return {
    isAffiliate: false,
    productType: '',
    affiliateUrl: '',
    affiliateLabel: isEnglishArticle ? 'View product' : 'Scopri di più',
    affiliateDescription: '',
    priceLabel: '',
    disclaimer: isEnglishArticle
      ? 'This article may contain affiliate links. If you buy through these links, Retro-Gamers.it may receive a small commission, at no additional cost to you.'
      : 'Questo articolo può contenere link affiliati: acquistando tramite questi link potremmo ricevere una piccola commissione, senza costi aggiuntivi per te.',
    priority: 'medium',
    products: [],
  };
}

function createDefaultMonetizationOffer(language: ArticleLanguage = 'it'): EditableArticleMonetizationOffer {
  const isEnglishArticle = language === 'en';

  return {
    _key: getKey(),
    label: '',
    retailer: '',
    affiliateUrl: '',
    affiliateLabel: isEnglishArticle ? 'View product' : 'Scopri di più',
    priceLabel: '',
    isPrimary: false,
    isActive: true,
  };
}

function createDefaultMonetizationProduct(language: ArticleLanguage = 'it'): EditableArticleMonetizationProduct {
  return {
    _key: getKey(),
    name: '',
    productType: '',
    description: '',
    offers: [createDefaultMonetizationOffer(language)],
  };
}

function toDateTimeLocalInputValue(value: string | null) {
  if (!value) return '';

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return '';

  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

  return localDate.toISOString().slice(0, 16);
}

function fromDateTimeLocalInputValue(value: string) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function getMonetizationProductTypeLabel(type: MonetizationProductType, labels: Labels) {
  const productTypeLabels: Record<MonetizationProductType, string> = {
    book: labels.monetizationProductTypeBook,
    hardware: labels.monetizationProductTypeHardware,
    accessory: labels.monetizationProductTypeAccessory,
    software: labels.monetizationProductTypeSoftware,
    gadget: labels.monetizationProductTypeGadget,
    service: labels.monetizationProductTypeService,
    other: labels.monetizationProductTypeOther,
  };

  return productTypeLabels[type];
}

type AffiliateProductOption = {
  key: string;
  name: string;
  productType: string;
  offersCount: number;
};

function getMonetizationProductKey(product: EditableArticleMonetizationProduct | null | undefined) {
  return typeof product?._key === 'string' ? product._key.trim() : '';
}

function normalizeAffiliateProductKeys(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .map((key) => String(key || '').trim())
    .filter(Boolean);
}

function dedupeAffiliateProductKeys(keys: string[]) {
  const seenKeys = new Set<string>();
  const uniqueKeys: string[] = [];

  keys.forEach((key) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    uniqueKeys.push(key);
  });

  return uniqueKeys;
}

function getAffiliateProductOptions(
  monetization: EditableArticleMonetization | null | undefined,
  labels: Labels
): AffiliateProductOption[] {
  if (!monetization?.isAffiliate || !Array.isArray(monetization.products)) return [];

  return monetization.products
    .map((product, index) => {
      const key = getMonetizationProductKey(product);

      if (!key) return null;

      const productType = product.productType
        ? getMonetizationProductTypeLabel(product.productType, labels)
        : '';

      return {
        key,
        name: product.name?.trim() || `${labels.monetizationProductTitle} ${index + 1}`,
        productType,
        offersCount: Array.isArray(product.offers) ? product.offers.length : 0,
      };
    })
    .filter((product): product is AffiliateProductOption => Boolean(product));
}

function getAffiliateProductsBlockKeys(block: AffiliateProductsBlock | null | undefined) {
  return dedupeAffiliateProductKeys(normalizeAffiliateProductKeys(block?.productKeys));
}

function createAffiliateProductsBlockValue(productKeys: string[]) {
  return {
    productKeys: dedupeAffiliateProductKeys(productKeys),
  };
}

function getAffiliateProductsBlockHeaderTitle(labels: Labels, count: number) {
  return count > 0
    ? `${labels.affiliateProductsBlockHeader} (${count})`
    : labels.affiliateProductsBlockHeader;
}

function getAffiliateProductsOfferCountLabel(count: number, labels: Labels) {
  return count === 1
    ? labels.affiliateProductsOfferCountSingular
    : labels.affiliateProductsOfferCountPlural.replace('{count}', String(count));
}

function getEditableArticleSnapshot(articleDraft: EditableArticle, contentValue: PortableTextBlock[]) {
  return JSON.stringify({
    title: articleDraft.title,
    subtitle: articleDraft.subtitle,
    cardExcerpt: articleDraft.cardExcerpt,
    excerpt: articleDraft.excerpt,
    seoTitle: articleDraft.seoTitle,
    aiTransparency: articleDraft.aiTransparency,
    aiTransparencyNote: articleDraft.aiTransparencyNote,
    lastUpdated: articleDraft.lastUpdated,
    promoteOnUpdate: articleDraft.promoteOnUpdate,
    featuredUntil: articleDraft.featuredUntil,
    monetization: articleDraft.monetization,
    type: articleDraft.type,
    language: articleDraft.language,
    slug: articleDraft.slug,
    featuredImageAlt: articleDraft.featuredImage?.alt || '',
    categories: articleDraft.categories,
    editorialSeries: articleDraft.editorialSeries,
    relatedArticles: articleDraft.relatedArticles,
    platforms: articleDraft.platforms,
    creators: articleDraft.creators,
    genres: articleDraft.genres,
    developers: articleDraft.developers,
    publishers: articleDraft.publishers,
    manufacturer: articleDraft.manufacturer,
    modes: articleDraft.modes,
    series: articleDraft.series,
    translationOf: articleDraft.translationOf,
    gameInfo: articleDraft.gameInfo,
    rating: articleDraft.rating,
    pros: articleDraft.pros,
    cons: articleDraft.cons,
    seriesOrder: articleDraft.seriesOrder,
    seriesLabel: articleDraft.seriesLabel,
    content: contentValue,
  });
}

function getWorkflowStatusLabel(
  workflowStatus: EditorialArticleWorkflow['workflowStatus'],
  labels: Labels
) {
  const statusLabels: Record<EditorialArticleWorkflow['workflowStatus'], string> = {
    draft: labels.workflowStatusDraft,
    submitted: labels.workflowStatusSubmitted,
    changes_requested: labels.workflowStatusChangesRequested,
    approved: labels.workflowStatusApproved,
    published: labels.workflowStatusPublished,
  };

  return statusLabels[workflowStatus] || workflowStatus;
}

function formatWorkflowDate(value: string | null, language: ArticleLanguage) {
  if (!value) return '';

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return '';

  return new Intl.DateTimeFormat(language === 'en' ? 'en' : 'it', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getEditorialCommentStatusLabel(status: EditorialComment['status'], labels: Labels) {
  return status === 'resolved'
    ? labels.editorialCommentsResolved
    : labels.editorialCommentsOpen;
}

function getEditorialCommentElementId(commentId: string) {
  return `editorial-comment-${commentId}`;
}

function getEditorialCommentIdFromHash(hash: string) {
  let decodedHash = '';

  try {
    decodedHash = decodeURIComponent(hash || '').trim();
  } catch {
    decodedHash = String(hash || '').trim();
  }

  const match = decodedHash.match(
    /^#editorial-comment-([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i
  );

  return match?.[1].toLowerCase() || '';
}

function getEditorialCommentGroups(comments: EditorialComment[]) {
  const commentsById = new Map(comments.map((comment) => [comment.id, comment]));
  const repliesByParentId = new Map<string, EditorialComment[]>();
  const roots: EditorialComment[] = [];

  for (const comment of comments) {
    if (comment.parentId && commentsById.has(comment.parentId)) {
      const replies = repliesByParentId.get(comment.parentId) || [];
      replies.push(comment);
      repliesByParentId.set(comment.parentId, replies);
    } else {
      roots.push(comment);
    }
  }

  return roots.map((comment) => ({
    comment,
    replies: repliesByParentId.get(comment.id) || [],
  }));
}

function isEditorialComment(value: unknown): value is EditorialComment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const comment = value as Partial<EditorialComment>;

  return (
    typeof comment.id === 'string' &&
    (typeof comment.parentId === 'string' || comment.parentId === null) &&
    typeof comment.body === 'string' &&
    (comment.status === 'open' || comment.status === 'resolved') &&
    typeof comment.createdAt === 'string' &&
    typeof comment.updatedAt === 'string' &&
    typeof comment.canResolve === 'boolean'
  );
}

function EditorialCommentAvatar({ author }: { author: EditorialCommentAuthor | null }) {
  const initial = author?.displayName?.trim().charAt(0).toUpperCase() || 'R';

  return (
    <span className="editorial-comments__avatar" aria-hidden="true">
      {author?.avatarUrl ? (
        <img src={author.avatarUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        initial
      )}
    </span>
  );
}

function EditorialCommentCard({
  comment,
  labels,
  lang,
  isReply = false,
  isReplyDisabled = false,
  isResolving = false,
  isHighlighted = false,
  resolveError = '',
  onReply,
  onResolve,
}: {
  comment: EditorialComment;
  labels: Labels;
  lang: ArticleLanguage;
  isReply?: boolean;
  isReplyDisabled?: boolean;
  isResolving?: boolean;
  isHighlighted?: boolean;
  resolveError?: string;
  onReply?: () => void;
  onResolve?: () => void;
}) {
  const authorLabel = comment.author?.displayName || labels.editorialCommentsFallbackAuthor;
  const canReply = Boolean(onReply && !isReply && comment.status === 'open');
  const canResolve = Boolean(onResolve && comment.status === 'open' && comment.canResolve);
  const showActions = canReply || canResolve || Boolean(resolveError);

  return (
    <article
      id={getEditorialCommentElementId(comment.id)}
      className="editorial-comments__item"
      tabIndex={-1}
      data-comment-id={comment.id}
      data-highlighted={isHighlighted ? 'true' : undefined}
      data-reply={isReply ? 'true' : undefined}
      data-status={comment.status}
    >
      <div className="editorial-comments__item-header">
        <EditorialCommentAvatar author={comment.author} />
        <div>
          <p>{authorLabel}</p>
          <span>{formatWorkflowDate(comment.createdAt, lang)}</span>
        </div>
        <span className="editorial-comments__status">
          {getEditorialCommentStatusLabel(comment.status, labels)}
        </span>
      </div>
      <p className="editorial-comments__body">{comment.body}</p>
      {showActions && (
        <div className="editorial-comments__item-actions">
          {canReply && (
            <button
              type="button"
              className="editorial-mini-button"
              onClick={onReply}
              disabled={isReplyDisabled || isResolving}
            >
              {labels.editorialCommentsReply}
            </button>
          )}
          {canResolve && (
            <button
              type="button"
              className="editorial-mini-button editorial-mini-button--primary"
              onClick={onResolve}
              disabled={isReplyDisabled || isResolving}
            >
              {isResolving ? labels.editorialCommentsResolving : labels.editorialCommentsResolve}
            </button>
          )}
          {resolveError && (
            <p className="editorial-message" data-tone="error">
              {resolveError}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

function EditorialCommentsReadOnly({
  comments,
  isLoading,
  error,
  labels,
  lang,
  replyParentId,
  replyValue,
  isReplySaving,
  replyError,
  resolvingCommentId,
  highlightedCommentId,
  resolveError,
  onReplyOpen,
  onReplyCancel,
  onReplyChange,
  onReplySubmit,
  onResolve,
}: {
  comments: EditorialComment[];
  isLoading: boolean;
  error: string;
  labels: Labels;
  lang: ArticleLanguage;
  replyParentId: string | null;
  replyValue: string;
  isReplySaving: boolean;
  replyError: string;
  resolvingCommentId: string | null;
  highlightedCommentId: string | null;
  resolveError: { commentId: string; message: string } | null;
  onReplyOpen: (commentId: string) => void;
  onReplyCancel: () => void;
  onReplyChange: (value: string) => void;
  onReplySubmit: () => void;
  onResolve: (commentId: string) => void;
}) {
  if (isLoading) {
    return <p className="editorial-file-meta">{labels.editorialCommentsLoading}</p>;
  }

  if (error) {
    return <p className="editorial-message" data-tone="error">{labels.editorialCommentsError}</p>;
  }

  if (comments.length === 0) {
    return <p className="editorial-file-meta">{labels.editorialCommentsEmpty}</p>;
  }

  return (
    <div className="editorial-comments">
      {getEditorialCommentGroups(comments).map(({ comment, replies }) => (
        <div className="editorial-comments__thread" key={comment.id}>
          <EditorialCommentCard
            comment={comment}
            labels={labels}
            lang={lang}
            isReplyDisabled={isReplySaving || Boolean(resolvingCommentId)}
            isResolving={resolvingCommentId === comment.id}
            isHighlighted={highlightedCommentId === comment.id}
            resolveError={resolveError?.commentId === comment.id ? resolveError.message : ''}
            onReply={() => onReplyOpen(comment.id)}
            onResolve={() => onResolve(comment.id)}
          />
          {replyParentId === comment.id && (
            <EditorialCommentComposer
              isOpen
              value={replyValue}
              isSaving={isReplySaving}
              error={replyError}
              labels={labels}
              placeholder={labels.editorialCommentsReplyPlaceholder}
              saveLabel={labels.editorialCommentsSaveReply}
              className="editorial-comments__composer--reply"
              onOpen={() => onReplyOpen(comment.id)}
              onCancel={onReplyCancel}
              onChange={onReplyChange}
              onSubmit={onReplySubmit}
            />
          )}
          {replies.length > 0 && (
            <div className="editorial-comments__replies" aria-label={labels.editorialCommentsReplies}>
              {replies.map((reply) => (
                <EditorialCommentCard
                  key={reply.id}
                  comment={reply}
                  labels={labels}
                  lang={lang}
                  isReply
                  isReplyDisabled={isReplySaving || Boolean(resolvingCommentId)}
                  isResolving={resolvingCommentId === reply.id}
                  isHighlighted={highlightedCommentId === reply.id}
                  resolveError={resolveError?.commentId === reply.id ? resolveError.message : ''}
                  onResolve={() => onResolve(reply.id)}
                />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function EditorialCommentComposer({
  isOpen,
  value,
  isSaving,
  error,
  labels,
  placeholder = labels.editorialCommentsPlaceholder,
  openLabel = labels.editorialCommentsAdd,
  saveLabel = labels.editorialCommentsSave,
  className = '',
  onOpen,
  onCancel,
  onChange,
  onSubmit,
}: {
  isOpen: boolean;
  value: string;
  isSaving: boolean;
  error: string;
  labels: Labels;
  placeholder?: string;
  openLabel?: string;
  saveLabel?: string;
  className?: string;
  onOpen: () => void;
  onCancel: () => void;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  if (!isOpen) {
    return (
      <div className="editorial-comments__composer-actions">
        <button type="button" className="editorial-mini-button editorial-mini-button--primary" onClick={onOpen}>
          {openLabel}
        </button>
      </div>
    );
  }

  return (
    <form
      className={`editorial-comments__composer${className ? ` ${className}` : ''}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <textarea
        value={value}
        rows={4}
        placeholder={placeholder}
        disabled={isSaving}
        onChange={(event) => onChange(event.target.value)}
      />

      {error && (
        <p className="editorial-message" data-tone="error">
          {error}
        </p>
      )}

      <div className="editorial-comments__composer-actions">
        <button type="button" className="editorial-mini-button" onClick={onCancel} disabled={isSaving}>
          {labels.editorialCommentsCancel}
        </button>
        <button type="submit" className="editorial-mini-button editorial-mini-button--primary" disabled={isSaving}>
          {isSaving ? labels.editorialCommentsSaving : saveLabel}
        </button>
      </div>
    </form>
  );
}

function getWorkflowActionLabel(action: WorkflowAction, labels: Labels) {
  if (action === 'submit') return labels.workflowSubmit;
  if (action === 'request_changes') return labels.workflowRequestChanges;

  return labels.workflowApprove;
}

function getWorkflowActionConfirmMessage(action: WorkflowAction, labels: Labels) {
  if (action === 'submit') return labels.workflowSubmitConfirm;
  if (action === 'request_changes') return labels.workflowRequestChangesConfirm;

  return labels.workflowApproveConfirm;
}

function getWorkflowActionSuccessMessage(action: WorkflowAction, labels: Labels) {
  if (action === 'submit') return labels.workflowSubmitSuccess;
  if (action === 'request_changes') return labels.workflowRequestChangesSuccess;

  return labels.workflowApproveSuccess;
}

function getWorkflowErrorMessage(error: string, labels: Labels) {
  if (error === 'workflow_conflict') return labels.workflowConflict;
  if (error === 'article_not_found') return labels.workflowNotFound;

  if (
    error === 'article_submit_forbidden' ||
    error === 'article_request_changes_forbidden' ||
    error === 'article_approve_forbidden' ||
    error === 'editorial_profile_required' ||
    error === 'editorial_profile_suspended' ||
    error === 'unauthorized'
  ) {
    return labels.workflowForbidden;
  }

  return labels.workflowGenericError;
}

function getAuthorChangeErrorMessage(error: string, labels: Labels) {
  if (error === 'revision_conflict') return labels.authorChangeConflict;
  if (error === 'author_change_requires_draft') return labels.authorChangeDraftRequired;
  if (error === 'author_change_partial_failure' || error === 'author_change_invariant_failed') {
    return labels.authorChangePartialFailure;
  }

  if (
    error === 'author_change_forbidden' ||
    error === 'editorial_profile_required' ||
    error === 'editorial_profile_suspended' ||
    error === 'unauthorized'
  ) {
    return labels.authorChangeForbidden;
  }

  return labels.authorChangeGenericError;
}

function ExitConfirmationModal({
  labels,
  isSaving,
  onSaveAndClose,
  onDiscard,
  onCancel,
  copy,
}: {
  labels: Labels;
  isSaving: boolean;
  onSaveAndClose: () => void;
  onDiscard: () => void;
  onCancel: () => void;
  copy?: ExitConfirmationCopy;
}) {
  const confirmationCopy = copy || {
    title: labels.exitConfirmTitle,
    text: labels.exitConfirmText,
    save: labels.exitSaveAndClose,
    discard: labels.exitWithoutSaving,
    cancel: labels.exitCancel,
  };

  return (
    <AnnotationModal
      title={confirmationCopy.title}
      labels={labels}
      onClose={onCancel}
      panelClassName="editorial-pte-modal__panel--exit"
    >
      <div className="editorial-exit-modal">
        <p>{confirmationCopy.text}</p>

        <div className="editorial-exit-modal__actions">
          <button type="button" className="editorial-button" onClick={onSaveAndClose} disabled={isSaving}>
            {isSaving ? labels.saving : confirmationCopy.save}
          </button>
          <button type="button" className="editorial-mini-button" onClick={onDiscard} disabled={isSaving}>
            {confirmationCopy.discard}
          </button>
          <button type="button" className="editorial-mini-button" onClick={onCancel} disabled={isSaving}>
            {confirmationCopy.cancel}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

function TypeChangeConfirmationModal({
  labels,
  cleanupItems,
  onConfirm,
  onCancel,
}: {
  labels: Labels;
  cleanupItems: string[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AnnotationModal
      title={labels.typeChangeConfirmTitle}
      labels={labels}
      onClose={onCancel}
      panelClassName="editorial-pte-modal__panel--exit"
    >
      <div className="editorial-exit-modal">
        <p>{labels.typeChangeConfirmText}</p>

        {cleanupItems.length > 0 && (
          <ul>
            {cleanupItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}

        <div className="editorial-exit-modal__actions">
          <button type="button" className="editorial-mini-button" onClick={onCancel}>
            {labels.typeChangeCancel}
          </button>
          <button type="button" className="editorial-mini-button editorial-mini-button--danger" onClick={onConfirm}>
            {labels.typeChangeConfirm}
          </button>
        </div>
      </div>
    </AnnotationModal>
  );
}

function Toolbar({
  labels,
  language,
  currentArticleId,
  saveEndpoint,
  assetPreviewUrls,
  onAssetPreview,
  monetization = null,
  articlesHref = '',
  previewHref = '',
  status = '',
  statusTone = '',
  inspectorId = '',
  isInspectorOpen = false,
  isSaving = false,
  isLocked = false,
  isWorkflowUpdating = false,
  workflowActions = [],
  canPublishRevision = false,
  hasUnsavedChanges = false,
  onToggleInspector,
  onSave,
  onRequestPreview,
  onRequestExit,
  onWorkflowAction,
  onPublishRevision,
  variant = 'body',
  capabilities,
}: {
  labels: Labels;
  language: ArticleLanguage;
  currentArticleId: string;
  saveEndpoint: string;
  assetPreviewUrls: Record<string, string>;
  onAssetPreview: (assetId: string, url: string) => void;
  monetization?: EditableArticleMonetization | null;
  articlesHref?: string;
  previewHref?: string;
  status?: string;
  statusTone?: 'success' | 'error' | '';
  inspectorId?: string;
  isInspectorOpen?: boolean;
  isSaving?: boolean;
  isLocked?: boolean;
  isWorkflowUpdating?: boolean;
  workflowActions?: WorkflowAction[];
  canPublishRevision?: boolean;
  hasUnsavedChanges?: boolean;
  onToggleInspector?: () => void;
  onSave?: () => void | Promise<boolean | void>;
  onRequestPreview?: () => void | Promise<void>;
  onRequestExit?: () => void;
  onWorkflowAction?: (action: WorkflowAction) => void | Promise<void>;
  onPublishRevision?: () => void | Promise<void>;
  variant?: 'body' | 'aside' | 'quote';
  capabilities?: EditorialArticleCapabilities;
}) {
  const editor = useEditor();
  const activeStyle = useEditorSelector(editor, selectors.getActiveStyle);
  const activeListItem = useEditorSelector(editor, selectors.getActiveListItem);
  const activeAnnotations = useEditorSelector(editor, selectors.getActiveAnnotations);
  const selection = useEditorSelector(editor, selectors.getSelection);
  const selectedText = useEditorSelector(editor, selectors.getSelectionText);
  const selectedTextBlocks = useEditorSelector(editor, selectors.getSelectedTextBlocks);
  const isBoldActive = useEditorSelector(editor, selectors.isActiveDecorator('strong'));
  const isItalicActive = useEditorSelector(editor, selectors.isActiveDecorator('em'));
  const isBlockquoteActive = useEditorSelector(editor, selectors.isActiveStyle('blockquote'));
  const isBodyToolbar = variant === 'body';
  const selectedSpans = useEditorSelector(editor, selectors.getSelectedSpans);
  const blockStyle = getToolbarStyle(activeStyle, selectedTextBlocks.length);
  const styleLabel = blockStyle === 'mixed' ? labels.mixedStyles
    : blockStyle === 'h2' ? labels.h2 : blockStyle === 'h3' ? labels.h3
    : blockStyle === 'blockquote' ? labels.quote : labels.normal;
  const [annotationModal, setAnnotationModal] = useState<{
    annotationName: AnnotationName;
    activeAnnotation: PortableTextObject | null;
    activePath: AnnotationPath | null;
    selection: EditorSelection;
    hasTextSelection: boolean;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [imageModal, setImageModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [imageRowModal, setImageRowModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [videoModal, setVideoModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [videoRowModal, setVideoRowModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [quoteModal, setQuoteModal] = useState<{ selection: EditorSelection; trigger: HTMLButtonElement | null } | null>(null);
  const [asideBoxModal, setAsideBoxModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const [affiliateProductsModal, setAffiliateProductsModal] = useState<{
    selection: EditorSelection;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const contextualToolbarRef = useRef<HTMLDivElement | null>(null);
  const contextualLinkTriggerRef = useRef<HTMLButtonElement | null>(null);
  const contextualLinkMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const hasTextSelection = String(selectedText || '').trim().length > 0;
  const [openMenu, setOpenMenu] = useState<ToolbarMenu | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const boldPressed = getDecoratorPressed(isBoldActive, hasTextSelection, selectedSpans, 'strong');
  const italicPressed = getDecoratorPressed(isItalicActive, hasTextSelection, selectedSpans, 'em');
  const [contextualToolbarPosition, setContextualToolbarPosition] = useState<{
    top: number;
    left: number;
    placement: 'above' | 'below';
  } | null>(null);
  const [contextualLinkMenuPosition, setContextualLinkMenuPosition] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    placement: 'above' | 'below';
  } | null>(null);
  const canUseContextualToolbar = Boolean(
    selection &&
    hasTextSelection &&
    !isLocked &&
    !annotationModal &&
    !imageModal &&
    !imageRowModal &&
    !videoModal &&
    !videoRowModal &&
    !asideBoxModal &&
    !quoteModal &&
    !affiliateProductsModal
  );

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;

      if (target instanceof Node && toolbarRef.current?.contains(target)) return;
      if (target instanceof Node && contextualToolbarRef.current?.contains(target)) return;
      if (target instanceof Node && contextualLinkMenuPanelRef.current?.contains(target)) return;

      setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpenMenu(null);
        menuTriggerRef.current?.focus();
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  // Keep mobile menus outside the scrolling action row and inside the visible viewport.
  useEffect(() => {
    if (!openMenu || !isBodyToolbar) return;
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const clearPlacement = () => {
      delete toolbar.dataset.mobileMenuPlacement;
      toolbar.style.removeProperty('--mobile-toolbar-menu-height');
    };
    const positionMenu = () => {
      if (!window.matchMedia('(max-width: 1199px)').matches) {
        clearPlacement();
        return;
      }
      const panel = toolbar.querySelector<HTMLElement>('.editorial-pte-toolbar__menu-panel:not([hidden])');
      if (!panel) return;
      const rect = toolbar.getBoundingClientRect();
      const stickyTop = Number.parseFloat(getComputedStyle(toolbar).top) || 0;
      const below = Math.max(0, window.innerHeight - rect.bottom - 14);
      const above = Math.max(0, rect.top - stickyTop - 6);
      const placeAbove = below < Math.min(panel.scrollHeight, 200) && above > below;
      toolbar.dataset.mobileMenuPlacement = placeAbove ? 'above' : 'below';
      toolbar.style.setProperty('--mobile-toolbar-menu-height', `${placeAbove ? above : below}px`);
    };
    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    return () => {
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
      clearPlacement();
    };
  }, [openMenu, isBodyToolbar]);

  useEffect(() => {
    if (isLocked || isWorkflowUpdating) {
      setOpenMenu(null);
      setContextualToolbarPosition(null);
      setContextualLinkMenuPosition(null);
    }
  }, [isLocked, isWorkflowUpdating]);

  const getContextualBounds = useCallback((viewportMargin = 12) => {
    const modalPanel = toolbarRef.current?.closest('.editorial-pte-modal__panel');
    const modalRect = modalPanel instanceof HTMLElement ? modalPanel.getBoundingClientRect() : null;
    const viewportBounds = {
      top: viewportMargin,
      right: window.innerWidth - viewportMargin,
      bottom: window.innerHeight - viewportMargin,
      left: viewportMargin,
    };

    return modalRect
      ? {
        top: Math.max(viewportBounds.top, modalRect.top + viewportMargin),
        right: Math.min(viewportBounds.right, modalRect.right - viewportMargin),
        bottom: Math.min(viewportBounds.bottom, modalRect.bottom - viewportMargin),
        left: Math.max(viewportBounds.left, modalRect.left + viewportMargin),
      }
      : viewportBounds;
  }, []);

  const updateContextualToolbarPosition = useCallback(() => {
    if (!canUseContextualToolbar || typeof window === 'undefined') {
      setContextualToolbarPosition(null);
      setContextualLinkMenuPosition(null);
      return;
    }

    const domSelection = window.getSelection();

    if (!domSelection || domSelection.rangeCount === 0 || domSelection.isCollapsed) {
      setContextualToolbarPosition(null);
      return;
    }

    const range = domSelection.getRangeAt(0);
    const boundingRect = range.getBoundingClientRect();
    const fallbackRect = Array.from(range.getClientRects()).find((rect) => rect.width > 0 || rect.height > 0);
    const targetRect = boundingRect.width > 0 || boundingRect.height > 0 ? boundingRect : fallbackRect;

    if (!targetRect) {
      setContextualToolbarPosition(null);
      return;
    }

    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    const toolbarWidth = contextualToolbarRef.current?.offsetWidth || 230;
    const toolbarHeight = contextualToolbarRef.current?.offsetHeight || 42;
    const viewportMargin = 12;
    const selectionGap = 8;
    const bounds = getContextualBounds(viewportMargin);
    const availableWidth = Math.max(0, bounds.right - bounds.left);
    const availableHeight = Math.max(0, bounds.bottom - bounds.top);
    const horizontalInset = Math.min(toolbarWidth / 2, availableWidth / 2);
    const minLeft = bounds.left + horizontalInset;
    const maxLeft = Math.max(minLeft, bounds.right - horizontalInset);
    const maxTop = Math.max(bounds.top, bounds.top + availableHeight - toolbarHeight);
    const spaceAbove = targetRect.top - bounds.top;
    const spaceBelow = bounds.bottom - targetRect.bottom;
    const requiredVerticalSpace = toolbarHeight + selectionGap;
    const placeAbove = spaceBelow < requiredVerticalSpace && spaceAbove >= spaceBelow;
    const rawTop = placeAbove ? targetRect.top - toolbarHeight - selectionGap : targetRect.bottom + selectionGap;
    const top = clamp(rawTop, bounds.top, maxTop);
    const selectionCenter = targetRect.left + targetRect.width / 2;
    const left = clamp(selectionCenter, minLeft, maxLeft);

    setContextualToolbarPosition({ top, left, placement: placeAbove ? 'above' : 'below' });
  }, [canUseContextualToolbar, getContextualBounds]);

  const updateContextualLinkMenuPosition = useCallback(() => {
    if (
      openMenu !== 'contextLink' ||
      !canUseContextualToolbar ||
      typeof window === 'undefined' ||
      !contextualLinkTriggerRef.current
    ) {
      setContextualLinkMenuPosition(null);
      return;
    }

    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    const triggerRect = contextualLinkTriggerRef.current.getBoundingClientRect();
    const toolbarRect = contextualToolbarRef.current?.getBoundingClientRect();
    const bounds = getContextualBounds(12);
    const availableWidth = Math.max(0, bounds.right - bounds.left);
    const availableHeight = Math.max(0, bounds.bottom - bounds.top);
    const menuWidth = Math.min(240, availableWidth);
    const menuHeight = contextualLinkMenuPanelRef.current?.offsetHeight || Math.min(260, availableHeight);
    const menuGap = 8;
    const anchorCenter = triggerRect.left + triggerRect.width / 2;
    const minLeft = bounds.left;
    const maxLeft = Math.max(minLeft, bounds.right - menuWidth);
    const spaceBelow = bounds.bottom - triggerRect.bottom;
    const aboveAnchorTop = toolbarRect?.top || triggerRect.top;
    const spaceAbove = aboveAnchorTop - bounds.top;
    const requiredVerticalSpace = menuHeight + menuGap;
    const placeAbove = spaceBelow < requiredVerticalSpace && spaceAbove >= spaceBelow;
    const rawTop = placeAbove ? aboveAnchorTop - menuHeight - menuGap : triggerRect.bottom + menuGap;
    const maxTop = Math.max(bounds.top, bounds.bottom - menuHeight);
    const top = clamp(rawTop, bounds.top, maxTop);
    const left = clamp(anchorCenter - menuWidth / 2, minLeft, maxLeft);

    setContextualLinkMenuPosition({
      top,
      left,
      width: menuWidth,
      maxHeight: Math.max(120, Math.min(260, availableHeight)),
      placement: placeAbove ? 'above' : 'below',
    });
  }, [canUseContextualToolbar, getContextualBounds, openMenu]);

  useEffect(() => {
    if (!canUseContextualToolbar) {
      setContextualToolbarPosition(null);
      setContextualLinkMenuPosition(null);
      if (openMenu === 'contextLink') {
        setOpenMenu(null);
      }
      return undefined;
    }

    let frameId = 0;
    const scheduleUpdate = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(updateContextualToolbarPosition);
    };

    scheduleUpdate();
    document.addEventListener('selectionchange', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      document.removeEventListener('selectionchange', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
    };
  }, [canUseContextualToolbar, openMenu, selectedText, updateContextualToolbarPosition]);

  useEffect(() => {
    if (openMenu !== 'contextLink') {
      setContextualLinkMenuPosition(null);
      return undefined;
    }

    let frameId = 0;
    const scheduleUpdate = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(updateContextualLinkMenuPosition);
    };

    scheduleUpdate();
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
    };
  }, [openMenu, contextualToolbarPosition, updateContextualLinkMenuPosition]);

  const focus = () => editor.send({ type: 'focus' });
  const send = (event: Parameters<typeof editor.send>[0]) => {
    editor.send(event);
    focus();
  };
  const toggleMenu = (menu: ToolbarMenu) => {
    if (isLocked) return;

    if (menu !== 'contextLink') {
      menuTriggerRef.current = toolbarRef.current?.querySelector<HTMLButtonElement>(`[data-toolbar-menu="${menu}"]`) ?? null;
    } else {
      menuTriggerRef.current = contextualLinkTriggerRef.current;
    }
    setOpenMenu((current) => current === menu ? null : menu);
  };
  const runToolbarAction = (action: () => void) => {
    if (isLocked) return;

    setOpenMenu(null);
    action();
  };
  const runDocumentAction = (action: WorkflowAction) => {
    if (isLocked || isWorkflowUpdating) return;

    setOpenMenu(null);
    onWorkflowAction?.(action);
  };
  const runPublishRevisionAction = () => {
    if (isLocked || isWorkflowUpdating) return;

    setOpenMenu(null);
    onPublishRevision?.();
  };
  const handlePreviewClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isLocked) {
      event.preventDefault();
      return;
    }

    if (hasUnsavedChanges && onRequestPreview) {
      event.preventDefault();
      void onRequestPreview();
    }
  };
  const runContextualTextAction = (action: () => void) => {
    if (!canUseContextualToolbar || !selection) return;

    setOpenMenu(null);
    restoreSelection(selection);
    action();
  };
  const openContextualAnnotationModal = (annotationName: AnnotationName, trigger: HTMLButtonElement) => {
    if (!canUseContextualToolbar || !selection) return;

    setOpenMenu(null);
    restoreSelection(selection);
    openAnnotationModal(annotationName, trigger);
  };
  const handleExitClick = () => {
    if (isLocked) return;

    if (onRequestExit) {
      onRequestExit();
      return;
    }

    if (articlesHref) {
      window.location.assign(articlesHref);
    }
  };
  const getActiveAnnotation = (annotationName: AnnotationName | 'link') =>
    activeAnnotations.find((annotation) => annotation._type === annotationName) || null;
  const getActiveAnnotationPath = (annotation: PortableTextObject | null): AnnotationPath | null => {
    const key = typeof annotation?._key === 'string' ? annotation._key : '';
    if (!key) return null;

    for (const block of selectedTextBlocks) {
      const markDefs = Array.isArray(block.node.markDefs) ? block.node.markDefs : [];
      if (markDefs.some((markDef) => markDef?._key === key)) {
        return [...block.path, 'markDefs', { _key: key }] as AnnotationPath;
      }
    }

    return null;
  };
  const restoreSelection = (selectionSnapshot: EditorSelection) => {
    if (selectionSnapshot) {
      editor.send({
        type: 'select',
        at: selectionSnapshot,
      });
    }
  };
  const openAnnotationModal = (annotationName: AnnotationName, trigger: HTMLButtonElement) => {
    const activeAnnotation = getActiveAnnotation(annotationName);
    const canOpen = hasTextSelection || Boolean(activeAnnotation);

    if (!canOpen) return;

    setAnnotationModal({
      annotationName,
      activeAnnotation,
      activePath: getActiveAnnotationPath(activeAnnotation),
      selection,
      hasTextSelection,
      trigger,
    });
  };
  const closeAnnotationModal = () => {
    const trigger = annotationModal?.trigger;
    setAnnotationModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const applyAnnotation = (value: Record<string, unknown>) => {
    if (!annotationModal) return;

    restoreSelection(annotationModal.selection);

    if (annotationModal.activePath) {
      send({
        type: 'annotation.set',
        at: annotationModal.activePath,
        props: value,
      });
    } else if (annotationModal.hasTextSelection && annotationModal.selection) {
      send({
        type: 'annotation.add',
        at: annotationModal.selection,
        annotation: {
          name: annotationModal.annotationName,
          value,
        },
      });
    }

    setAnnotationModal(null);
  };
  const removeAnnotation = () => {
    if (!annotationModal) return;

    restoreSelection(annotationModal.selection);
    send({
      type: 'annotation.remove',
      ...(annotationModal.selection ? { at: annotationModal.selection } : {}),
      annotation: {
        name: annotationModal.annotationName,
      },
    });
    setAnnotationModal(null);
  };
  const openImageModal = (trigger: HTMLButtonElement) => {
    setImageModal({
      selection,
      trigger,
    });
  };
  const closeImageModal = () => {
    const trigger = imageModal?.trigger;
    setImageModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openImageRowModal = (trigger: HTMLButtonElement) => {
    setImageRowModal({
      selection,
      trigger,
    });
  };
  const closeImageRowModal = () => {
    const trigger = imageRowModal?.trigger;
    setImageRowModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openVideoModal = (trigger: HTMLButtonElement) => {
    if (!isBodyToolbar) return;

    setVideoModal({
      selection,
      trigger,
    });
  };
  const closeVideoModal = () => {
    const trigger = videoModal?.trigger;
    setVideoModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openVideoRowModal = (trigger: HTMLButtonElement) => {
    if (!isBodyToolbar) return;

    setVideoRowModal({
      selection,
      trigger,
    });
  };
  const closeVideoRowModal = () => {
    const trigger = videoRowModal?.trigger;
    setVideoRowModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openQuoteModal = (trigger: HTMLButtonElement) => {
    if (!isBodyToolbar) return;

    setQuoteModal({
      selection,
      trigger,
    });
  };
  const closeQuoteModal = () => {
    const trigger = quoteModal?.trigger;
    setQuoteModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openAsideBoxModal = (trigger: HTMLButtonElement) => {
    if (!isBodyToolbar) return;

    setAsideBoxModal({
      selection,
      trigger,
    });
  };
  const closeAsideBoxModal = () => {
    const trigger = asideBoxModal?.trigger;
    setAsideBoxModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const openAffiliateProductsModal = (trigger: HTMLButtonElement) => {
    if (!isBodyToolbar || !capabilities?.canEditMonetization) return;

    setAffiliateProductsModal({
      selection,
      trigger,
    });
  };
  const closeAffiliateProductsModal = () => {
    const trigger = affiliateProductsModal?.trigger;
    setAffiliateProductsModal(null);

    window.setTimeout(() => {
      trigger?.focus();
    }, 0);
  };
  const insertImageBlock = (value: Record<string, unknown>) => {
    if (!imageModal) return;

    restoreSelection(imageModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'image',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setImageModal(null);
  };
  const insertImageRowBlock = (value: Record<string, unknown>) => {
    if (!imageRowModal) return;

    restoreSelection(imageRowModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'imageRow',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setImageRowModal(null);
  };
  const insertVideoBlock = (value: Record<string, unknown>) => {
    if (!videoModal || !isBodyToolbar) return;

    restoreSelection(videoModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'video',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setVideoModal(null);
  };
  const insertVideoRowBlock = (value: Record<string, unknown>) => {
    if (!videoRowModal || !isBodyToolbar) return;

    restoreSelection(videoRowModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'videoRow',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setVideoRowModal(null);
  };
  const insertQuoteBlock = (value: Record<string, unknown>) => {
    if (!quoteModal || !isBodyToolbar) return;

    restoreSelection(quoteModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'quote',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setQuoteModal(null);
  };
  const insertAsideBoxBlock = (value: Record<string, unknown>) => {
    if (!asideBoxModal || !isBodyToolbar) return;

    restoreSelection(asideBoxModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'asideBox',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setAsideBoxModal(null);
  };
  const insertAffiliateProductsBlock = (value: Record<string, unknown>) => {
    if (!affiliateProductsModal || !isBodyToolbar || !capabilities?.canEditMonetization) return;

    restoreSelection(affiliateProductsModal.selection);
    editor.send({
      type: 'insert.block object',
      placement: 'after',
      blockObject: {
        name: 'affiliateProductsBlock',
        value,
      },
    });
    editor.send({ type: 'focus' });
    setAffiliateProductsModal(null);
  };
  const insertMenuLabels = language === 'en'
    ? {
      image: 'Image',
      imageRow: 'Image series',
      video: 'Video',
      videoRow: 'Video series',
      asideBox: 'Info box',
      affiliateProducts: 'Affiliate products',
    }
    : {
      image: 'Immagine',
      imageRow: 'Serie immagini',
      video: 'Video',
      videoRow: 'Serie video',
      asideBox: 'Box informativo',
      affiliateProducts: 'Prodotti affiliati',
    };
  const contextualLinkMenuPanel = (
    openMenu === 'contextLink' &&
    canUseContextualToolbar &&
    contextualToolbarPosition &&
    typeof document !== 'undefined'
  )
    ? createPortal(
      <div
        ref={contextualLinkMenuPanelRef}
        className="editorial-pte-context-toolbar__menu-panel"
        data-placement={contextualLinkMenuPosition?.placement || contextualToolbarPosition.placement}
        style={contextualLinkMenuPosition ? {
          top: `${contextualLinkMenuPosition.top}px`,
          left: `${contextualLinkMenuPosition.left}px`,
          width: `${contextualLinkMenuPosition.width}px`,
          maxHeight: `${contextualLinkMenuPosition.maxHeight}px`,
        } : {
          top: '0px',
          left: '0px',
          visibility: 'hidden',
        }}
        role="menu"
        onMouseDown={(event) => event.preventDefault()}
      >
        {contextualLinkAnnotationOrder.map((annotationName) => {
          const label = getAnnotationLabel(annotationName, labels);
          const activeAnnotation = getActiveAnnotation(annotationName);
          const isOpen = annotationModal?.annotationName === annotationName;

          return (
            <button
              className="editorial-pte-toolbar__menu-item"
              type="button"
              role="menuitem"
              key={annotationName}
              aria-pressed={Boolean(activeAnnotation)}
              aria-expanded={isOpen}
              data-active={activeAnnotation ? 'true' : undefined}
              title={label}
              onClick={(event) => openContextualAnnotationModal(annotationName, event.currentTarget)}
            >
              {label}
            </button>
          );
        })}
      </div>,
      document.body
    )
    : null;
  const contextualToolbarPanel = (
    canUseContextualToolbar &&
    contextualToolbarPosition &&
    typeof document !== 'undefined'
  )
    ? createPortal(
      <div
        ref={contextualToolbarRef}
        className="editorial-pte-context-toolbar"
        data-placement={contextualToolbarPosition.placement}
        style={{
          top: `${contextualToolbarPosition.top}px`,
          left: `${contextualToolbarPosition.left}px`,
        }}
        role="toolbar"
        aria-label={labels.toolbarText}
        onMouseDown={(event) => event.preventDefault()}
      >
        <button
          className="editorial-pte-context-toolbar__button"
          type="button"
          aria-label={labels.bold}
          title={labels.bold}
          aria-pressed={boldPressed}
          data-active={isBoldActive ? 'true' : undefined}
          onClick={() => runContextualTextAction(() => send({ type: 'decorator.toggle', decorator: 'strong' }))}
        >
          <strong aria-hidden="true">B</strong>
        </button>
        <button
          className="editorial-pte-context-toolbar__button"
          type="button"
          aria-label={labels.italic}
          title={labels.italic}
          aria-pressed={italicPressed}
          data-active={isItalicActive ? 'true' : undefined}
          onClick={() => runContextualTextAction(() => send({ type: 'decorator.toggle', decorator: 'em' }))}
        >
          <em aria-hidden="true">I</em>
        </button>
        <div className="editorial-pte-context-toolbar__menu">
          <button
            ref={contextualLinkTriggerRef}
            className="editorial-pte-context-toolbar__button editorial-pte-context-toolbar__button--link"
            type="button"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'contextLink'}
            aria-label={labels.toolbarLink}
            title={labels.toolbarLink}
            data-active={contextualLinkAnnotationOrder.some((annotationName) => getActiveAnnotation(annotationName)) ? 'true' : undefined}
            onClick={() => toggleMenu('contextLink')}
          >
            {labels.toolbarLink}
            <span aria-hidden="true">▾</span>
          </button>
        </div>
      </div>,
      document.body
    )
    : null;

  return (
    <div
      className={`editorial-pte-toolbar editorial-pte-toolbar--${variant}`}
      role="toolbar"
      aria-label={labels.content}
      data-can-edit-workflow={capabilities?.canEditWorkflow ? 'true' : undefined}
      data-can-publish={capabilities?.canPublish ? 'true' : undefined}
      data-can-unpublish={capabilities?.canUnpublish ? 'true' : undefined}
      data-save-locked={isLocked ? 'true' : undefined}
      ref={toolbarRef}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        const trigger = target.closest<HTMLButtonElement>('[data-toolbar-menu]');
        if (trigger && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
          event.preventDefault();
          const menu = trigger.dataset.toolbarMenu as ToolbarMenu;
          menuTriggerRef.current = trigger;
          setOpenMenu(menu);
          requestAnimationFrame(() => {
            const items = trigger.parentElement?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
            (event.key === 'ArrowUp' ? items?.[items.length - 1] : items?.[0])?.focus();
          });
          return;
        }
        const panel = target.closest('[role="menu"]');
        if (!panel) return;
        if (event.key === 'Tab') { menuTriggerRef.current?.focus(); setOpenMenu(null); return; }
        const items = Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
        const next = getMenuFocusIndex(event.key, items.indexOf(target as HTMLButtonElement), items.length);
        if (next >= 0) { event.preventDefault(); items[next].focus(); }
      }}
    >
      <div className="editorial-pte-toolbar__content-tools">
        {variant !== 'quote' && (
        <div className="editorial-pte-toolbar__menu">
        <button
          className="editorial-pte-toolbar__menu-trigger"
          type="button"
          aria-haspopup="menu"
          data-toolbar-menu="structure"
          aria-expanded={openMenu === 'structure'}
          title={labels.toolbarStructure}
          disabled={isLocked}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu('structure')}
        >
          {styleLabel}
          <span aria-hidden="true">▾</span>
        </button>
        <div className="editorial-pte-toolbar__menu-panel" role="menu" hidden={openMenu !== 'structure'}>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={blockStyle === 'normal'}
            data-active={blockStyle === 'normal' ? 'true' : undefined}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runToolbarAction(() => send({ type: 'style.toggle', style: 'normal' }))}
          >
            {labels.normal}
          </button>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={blockStyle === 'h3'}
            data-active={blockStyle === 'h3' ? 'true' : undefined}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runToolbarAction(() => send({ type: 'style.toggle', style: 'h3' }))}
          >
            {labels.h3}
          </button>
          {isBodyToolbar && (
            <button
              className="editorial-pte-toolbar__menu-item"
              type="button"
              role="menuitem"
              aria-pressed={blockStyle === 'h2'}
              data-active={blockStyle === 'h2' ? 'true' : undefined}
              disabled={isLocked}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runToolbarAction(() => send({ type: 'style.toggle', style: 'h2' }))}
            >
              {labels.h2}
            </button>
          )}
        </div>
        </div>
        )}

        <div className="editorial-pte-toolbar__quick" role="group" aria-label={labels.toolbarText}>
          {(['strong', 'em'] as const).map((decorator) => {
            const pressed = decorator === 'strong' ? boldPressed : italicPressed;
            const label = decorator === 'strong' ? labels.bold : labels.italic;
            return <button key={decorator} type="button" className="editorial-pte-toolbar__quick-button"
              aria-label={label} title={label} aria-pressed={pressed} data-active={pressed !== false ? String(pressed) : undefined}
              disabled={isLocked} onMouseDown={(event) => event.preventDefault()}
              onClick={() => runToolbarAction(() => send({ type: 'decorator.toggle', decorator }))}>
              {decorator === 'strong' ? <strong aria-hidden="true">B</strong> : <em aria-hidden="true">I</em>}
              {pressed === 'mixed' && <span aria-hidden="true">−</span>}
            </button>;
          })}
        </div>

        <div className="editorial-pte-toolbar__menu">
        <button
          className="editorial-pte-toolbar__menu-trigger"
          type="button"
          aria-haspopup="menu"
          data-toolbar-menu="text"
          aria-expanded={openMenu === 'text'}
          title={labels.toolbarText}
          disabled={isLocked}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu('text')}
        >
          {labels.toolbarText}
          <span aria-hidden="true">▾</span>
        </button>
        <div className="editorial-pte-toolbar__menu-panel" role="menu" hidden={openMenu !== 'text'}>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={boldPressed}
            data-active={isBoldActive ? 'true' : undefined}
            title={labels.bold}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runToolbarAction(() => send({ type: 'decorator.toggle', decorator: 'strong' }))}
          >
            {labels.bold}
          </button>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={italicPressed}
            data-active={isItalicActive ? 'true' : undefined}
            title={labels.italic}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runToolbarAction(() => send({ type: 'decorator.toggle', decorator: 'em' }))}
          >
            {labels.italic}
          </button>
          {isBodyToolbar && isBlockquoteActive && (
            <button
              className="editorial-pte-toolbar__menu-item"
              type="button"
              role="menuitem"
              aria-pressed={isBlockquoteActive}
              data-active={isBlockquoteActive ? 'true' : undefined}
              title={labels.quote}
              disabled={isLocked}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runToolbarAction(() => send({ type: 'style.toggle', style: 'blockquote' }))}
          >
              {labels.quote}
            </button>
          )}
          {variant !== 'quote' && (
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={activeListItem === 'bullet'}
            data-active={activeListItem === 'bullet' ? 'true' : undefined}
            title={labels.bullet}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => runToolbarAction(() => send({ type: 'list item.toggle', listItem: 'bullet' }))}
          >
            {labels.bullet}
          </button>
          )}
          {isBodyToolbar && (
            <button
              className="editorial-pte-toolbar__menu-item"
              type="button"
              role="menuitem"
              aria-pressed={activeListItem === 'number'}
              data-active={activeListItem === 'number' ? 'true' : undefined}
              title={labels.number}
              disabled={isLocked}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runToolbarAction(() => send({ type: 'list item.toggle', listItem: 'number' }))}
            >
              {labels.number}
            </button>
          )}
        </div>
        </div>

        <div className="editorial-pte-toolbar__menu">
        <button
          className="editorial-pte-toolbar__menu-trigger"
          type="button"
          aria-haspopup="menu"
          data-toolbar-menu="link"
          aria-expanded={openMenu === 'link'}
          title={labels.toolbarLink}
          disabled={isLocked}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu('link')}
        >
          {labels.toolbarLink}
          <span aria-hidden="true">▾</span>
        </button>
        <div className="editorial-pte-toolbar__menu-panel" role="menu" hidden={openMenu !== 'link'}>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-pressed={Boolean(getActiveAnnotation('link'))}
            data-active={getActiveAnnotation('link') ? 'true' : undefined}
            title={labels.externalLink}
            disabled={isLocked || !(hasTextSelection || Boolean(getActiveAnnotation('link')))}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => runToolbarAction(() => openAnnotationModal('link', event.currentTarget))}
          >
            {labels.externalLink}
          </button>

          {referenceAnnotationControls.map((control) => {
            const label = getAnnotationLabel(control.name, labels);
            const activeAnnotation = getActiveAnnotation(control.name);
            const canOpen = hasTextSelection || Boolean(activeAnnotation);
            const isOpen = annotationModal?.annotationName === control.name;

            return (
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                key={control.name}
                aria-pressed={Boolean(activeAnnotation)}
                aria-expanded={isOpen}
                data-active={activeAnnotation ? 'true' : undefined}
                title={canOpen ? label : labels.annotationNoSelection}
                disabled={isLocked || !canOpen}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => {
                  if (isOpen) {
                    closeAnnotationModal();
                  } else {
                    openAnnotationModal(control.name, event.currentTarget);
                  }
                })}
              >
                {label}
              </button>
            );
          })}

          {(() => {
            const annotationName: AnnotationName = 'pageLink';
            const label = getAnnotationLabel(annotationName, labels);
            const activeAnnotation = getActiveAnnotation(annotationName);
            const canOpen = hasTextSelection || Boolean(activeAnnotation);
            const isOpen = annotationModal?.annotationName === annotationName;

            return (
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                aria-pressed={Boolean(activeAnnotation)}
                aria-expanded={isOpen}
                data-active={activeAnnotation ? 'true' : undefined}
                title={canOpen ? label : labels.annotationNoSelection}
                disabled={isLocked || !canOpen}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => {
                  if (isOpen) {
                    closeAnnotationModal();
                  } else {
                    openAnnotationModal(annotationName, event.currentTarget);
                  }
                })}
              >
                {label}
              </button>
            );
          })()}
        </div>
        </div>

        {variant !== 'quote' && (
        <div className="editorial-pte-toolbar__menu">
        <button
          className="editorial-pte-toolbar__menu-trigger"
          type="button"
          aria-haspopup="menu"
          data-toolbar-menu="insert"
          aria-expanded={openMenu === 'insert'}
          title={labels.toolbarInsert}
          disabled={isLocked}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => toggleMenu('insert')}
        >
          {labels.toolbarInsert}
          <span aria-hidden="true">▾</span>
        </button>
        <div className="editorial-pte-toolbar__menu-panel editorial-pte-toolbar__menu-panel--end" role="menu" hidden={openMenu !== 'insert'}>
          <div className="editorial-pte-toolbar__menu-heading" role="presentation">{labels.insertMedia}</div>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-expanded={Boolean(imageModal)}
            title={insertMenuLabels.image}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => runToolbarAction(() => openImageModal(event.currentTarget))}
          >
            {insertMenuLabels.image}
          </button>
          <button
            className="editorial-pte-toolbar__menu-item"
            type="button"
            role="menuitem"
            aria-expanded={Boolean(imageRowModal)}
            title={insertMenuLabels.imageRow}
            disabled={isLocked}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => runToolbarAction(() => openImageRowModal(event.currentTarget))}
          >
            {insertMenuLabels.imageRow}
          </button>
          {isBodyToolbar && (
            <>
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                aria-expanded={Boolean(videoModal)}
                title={insertMenuLabels.video}
                disabled={isLocked}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => openVideoModal(event.currentTarget))}
              >
                {insertMenuLabels.video}
              </button>
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                aria-expanded={Boolean(videoRowModal)}
                title={insertMenuLabels.videoRow}
                disabled={isLocked}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => openVideoRowModal(event.currentTarget))}
              >
                {insertMenuLabels.videoRow}
              </button>
              <div className="editorial-pte-toolbar__menu-heading" role="presentation">{labels.insertBlocks}</div>
              <button className="editorial-pte-toolbar__menu-item" type="button" role="menuitem"
                disabled={isLocked} onMouseDown={event => event.preventDefault()}
                onClick={() => runToolbarAction(() => send({
                  type: 'insert.block object', placement: 'after',
                  blockObject: { name: 'divider', value: { style: 'line' } },
                }))}>
                {labels.insertDivider}
              </button>
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                aria-expanded={Boolean(quoteModal)}
                title={labels.insertQuote}
                disabled={isLocked}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => openQuoteModal(event.currentTarget))}
              >
                {labels.insertQuote}
              </button>
              <button
                className="editorial-pte-toolbar__menu-item"
                type="button"
                role="menuitem"
                aria-expanded={Boolean(asideBoxModal)}
                title={insertMenuLabels.asideBox}
                disabled={isLocked}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => runToolbarAction(() => openAsideBoxModal(event.currentTarget))}
              >
                {insertMenuLabels.asideBox}
              </button>
              {capabilities?.canEditMonetization && (
                <button
                  className="editorial-pte-toolbar__menu-item"
                  type="button"
                  role="menuitem"
                  aria-expanded={Boolean(affiliateProductsModal)}
                  title={insertMenuLabels.affiliateProducts}
                  disabled={isLocked}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => runToolbarAction(() => openAffiliateProductsModal(event.currentTarget))}
                >
                  {insertMenuLabels.affiliateProducts}
                </button>
              )}
            </>
          )}
        </div>
        </div>
        )}
      </div>

      {isBodyToolbar && (
        <div className="editorial-pte-toolbar__document-actions">
          <p className="editorial-article-editor__state" data-tone={statusTone || undefined} aria-live="polite">
            <span aria-hidden="true">●</span>
            {status || labels.draftStatus}
          </p>
          <button
            className="editorial-article-editor__settings-toggle"
            type="button"
            aria-expanded={isInspectorOpen}
            aria-controls={inspectorId || undefined}
            data-active={isInspectorOpen ? 'true' : undefined}
            disabled={isLocked}
            onClick={onToggleInspector}
          >
            {isInspectorOpen ? labels.settingsButtonActive : labels.settingsButton}
          </button>
          <a
            className="editorial-article-editor__settings-toggle editorial-article-editor__preview-action"
            href={previewHref}
            aria-disabled={isLocked ? 'true' : undefined}
            onClick={handlePreviewClick}
          >
            {labels.preview}
          </a>
          <button className="editorial-button" type="button" onClick={onSave} disabled={isSaving || isLocked}>
            {isLocked ? labels.saving : labels.save}
          </button>
          {canPublishRevision && (
            <button
              className="editorial-button editorial-button--primary"
              type="button"
              onClick={runPublishRevisionAction}
              disabled={isLocked || isWorkflowUpdating}
            >
              {isWorkflowUpdating ? labels.publishRevisionUpdating : labels.publishRevision}
            </button>
          )}
          {workflowActions.length > 0 && (
            <div className="editorial-pte-toolbar__menu editorial-pte-toolbar__document-menu">
              <button
                className="editorial-pte-toolbar__menu-trigger editorial-pte-toolbar__menu-trigger--icon"
                type="button"
                aria-haspopup="menu"
                data-toolbar-menu="document"
                aria-expanded={openMenu === 'document'}
                aria-label={labels.documentActions}
                title={labels.documentActions}
                disabled={isLocked || isWorkflowUpdating}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggleMenu('document')}
              >
                <BlockOptionsIcon />
              </button>
              <div
                className="editorial-pte-toolbar__menu-panel editorial-pte-toolbar__menu-panel--end"
                role="menu"
                hidden={openMenu !== 'document'}
              >
                {workflowActions.map((action) => (
                  <button
                    className="editorial-pte-toolbar__menu-item"
                    type="button"
                    role="menuitem"
                    key={action}
                    disabled={isLocked || isWorkflowUpdating}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => runDocumentAction(action)}
                  >
                    {isWorkflowUpdating ? labels.workflowUpdating : getWorkflowActionLabel(action, labels)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            className="editorial-article-editor__exit"
            type="button"
            aria-label={labels.backToArticles}
            title={labels.backToArticles}
            data-dirty={hasUnsavedChanges ? 'true' : undefined}
            disabled={isLocked}
            onClick={handleExitClick}
          >
            ✕
          </button>
        </div>
      )}

      {contextualToolbarPanel}
      {contextualLinkMenuPanel}

      {annotationModal && (
        <AnnotationModal
          title={`${getAnnotationIcon(annotationModal.annotationName)} ${getAnnotationLabel(annotationModal.annotationName, labels)}`}
          labels={labels}
          onClose={closeAnnotationModal}
        >
          {annotationModal.annotationName === 'link' ? (
            <ExternalLinkPicker
              label={getAnnotationLabel(annotationModal.annotationName, labels)}
              activeAnnotation={annotationModal.activeAnnotation}
              labels={labels}
              onApply={applyAnnotation}
              onRemove={removeAnnotation}
            />
          ) : annotationModal.annotationName === 'pageLink' ? (
            <PageLinkPicker
              label={getAnnotationLabel(annotationModal.annotationName, labels)}
              activeAnnotation={annotationModal.activeAnnotation}
              labels={labels}
              onApply={applyAnnotation}
              onRemove={removeAnnotation}
            />
          ) : (
            <ReferenceAnnotationPicker
              annotationName={annotationModal.annotationName}
              label={getAnnotationLabel(annotationModal.annotationName, labels)}
              activeAnnotation={annotationModal.activeAnnotation}
              currentArticleId={currentArticleId}
              language={language}
              labels={labels}
              onApply={applyAnnotation}
              onRemove={removeAnnotation}
            />
          )}
        </AnnotationModal>
      )}

      {imageModal && (
        <BodyImageModal
          mode="insert"
          labels={labels}
          saveEndpoint={saveEndpoint}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={insertImageBlock}
          onClose={closeImageModal}
        />
      )}
      {imageRowModal && (
        <ImageRowModal
          mode="insert"
          labels={labels}
          saveEndpoint={saveEndpoint}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={insertImageRowBlock}
          onClose={closeImageRowModal}
        />
      )}
      {videoModal && isBodyToolbar && (
        <VideoModal
          mode="insert"
          labels={labels}
          onApply={insertVideoBlock}
          onClose={closeVideoModal}
        />
      )}
      {videoRowModal && isBodyToolbar && (
        <VideoRowModal
          mode="insert"
          labels={labels}
          onApply={insertVideoRowBlock}
          onClose={closeVideoRowModal}
        />
      )}
      {quoteModal && isBodyToolbar && (
        <QuoteModal
          mode="insert"
          labels={labels}
          language={language}
          currentArticleId={currentArticleId}
          saveEndpoint={saveEndpoint}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={insertQuoteBlock}
          onClose={closeQuoteModal}
        />
      )}
      {asideBoxModal && isBodyToolbar && (
        <AsideBoxModal
          mode="insert"
          labels={labels}
          language={language}
          currentArticleId={currentArticleId}
          saveEndpoint={saveEndpoint}
          assetPreviewUrls={assetPreviewUrls}
          onAssetPreview={onAssetPreview}
          onApply={insertAsideBoxBlock}
          onClose={closeAsideBoxModal}
        />
      )}
      {affiliateProductsModal && isBodyToolbar && (
        <AffiliateProductsBlockModal
          mode="insert"
          labels={labels}
          monetization={monetization}
          onApply={insertAffiliateProductsBlock}
          onClose={closeAffiliateProductsModal}
        />
      )}
    </div>
  );
}

function BlockOptionsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false">
      <circle cx="7" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="17" cy="12" r="1.8" />
    </svg>
  );
}

function countCharacters(value: string) {
  return [...String(value || '')].length;
}

function CharacterCounter({
  value,
  max,
  warning,
}: {
  value: string;
  max: number;
  warning: string;
}) {
  const count = countCharacters(value);
  const isWarning = count > max;

  return (
    <p className="editorial-character-count" data-warning={isWarning ? 'true' : 'false'}>
      {count} / {max}
      {isWarning ? ` · ${warning}` : ''}
    </p>
  );
}

function normalizeSingleLineValue(value: string, newlineReplacement: 'space' | 'remove') {
  const replacement = newlineReplacement === 'space' ? ' ' : '';

  return value.replace(/[\r\n]+/g, replacement);
}

function AutoGrowTextField({
  id,
  value,
  onChange,
  rows = 2,
  maxRows = 6,
  maxLength,
  ariaLabel,
  placeholder,
  singleLine = false,
  newlineReplacement = 'space',
  className = '',
  disabled = false,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxRows?: number;
  maxLength?: number;
  ariaLabel?: string;
  placeholder?: string;
  singleLine?: boolean;
  newlineReplacement?: 'space' | 'remove';
  className?: string;
  disabled?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';

    const styles = window.getComputedStyle(textarea);
    const lineHeight = Number.parseFloat(styles.lineHeight) || 24;
    const verticalChrome = textarea.offsetHeight - textarea.clientHeight;
    const maxHeight = (lineHeight * maxRows) + verticalChrome;
    const nextHeight = Math.min(textarea.scrollHeight, maxHeight);

    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [maxRows, value]);

  return (
    <textarea
      ref={textareaRef}
      id={id}
      className={`editorial-autogrow-field${className ? ` ${className}` : ''}`}
      value={value}
      rows={rows}
      maxLength={maxLength}
      aria-label={ariaLabel}
      placeholder={placeholder}
      disabled={disabled}
      onKeyDown={(event) => {
        if (singleLine && event.key === 'Enter') {
          event.preventDefault();
        }
      }}
      onChange={(event) => {
        const nextValue = singleLine
          ? normalizeSingleLineValue(event.target.value, newlineReplacement)
          : event.target.value;

        onChange(nextValue);
      }}
    />
  );
}

function ArticleSettingsDrawer({
  id,
  title,
  closeLabel,
  children,
  onClose,
  disabled = false,
}: {
  id: string;
  title: string;
  closeLabel: string;
  children: ReactNode;
  onClose: () => void;
  disabled?: boolean;
}) {
  const panelRef = useRef<HTMLElement | null>(null);
  const handleDialogKeyDown = useDialogFocusManagement(panelRef);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="editorial-article-editor__drawer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        ref={panelRef}
        className="editorial-article-editor__inspector"
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="editorial-article-editor__drawer-header">
          <div>
            <h2 id={`${id}-title`}>{title}</h2>
          </div>
          <button
            type="button"
            className="editorial-mini-button editorial-article-editor__drawer-close"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
          >
            ×
          </button>
        </div>
        <fieldset className="editorial-article-editor__drawer-fieldset" disabled={disabled}>
          {children}
        </fieldset>
      </aside>
    </div>,
    document.body
  );
}

type SelectedFeaturedImageFile = {
  file: File;
  previewUrl: string;
  width: number | null;
  height: number | null;
};

function formatFileSize(size: number | null | undefined) {
  if (!size || !Number.isFinite(size)) return '';

  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

function getImageDimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        width: image.naturalWidth || null,
        height: image.naturalHeight || null,
      });
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: null, height: null });
    };

    image.src = objectUrl;
  });
}

function getFileValidationError(file: File | null | undefined, labels: Labels) {
  if (!file) return labels.featuredImageMissingFile;

  if (!allowedFeaturedImageMimeTypes.has(file.type)) {
    return labels.featuredImageInvalidType;
  }

  if (file.size <= 0 || file.size > featuredImageMaxFileSize) {
    return labels.featuredImageInvalidSize;
  }

  return '';
}

function getAssetMetadataLabel(asset: EditableArticleFeaturedImageAsset | null, labels: Labels) {
  if (!asset) return labels.featuredImageMetadataUnavailable;

  const dimensions = asset.metadata.dimensions;
  const parts = [
    dimensions?.width && dimensions?.height ? `${dimensions.width} × ${dimensions.height}px` : '',
    formatFileSize(asset.size),
    asset.mimeType,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : labels.featuredImageMetadataUnavailable;
}

function getSelectedFileMetadataLabel(selection: SelectedFeaturedImageFile | null) {
  if (!selection) return '';

  const parts = [
    selection.width && selection.height ? `${selection.width} × ${selection.height}px` : '',
    formatFileSize(selection.file.size),
    selection.file.type,
  ].filter(Boolean);

  return parts.join(' · ');
}

function parseOptionalNumber(value: string) {
  if (!value.trim()) return null;

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function createUiKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function hasReviewData(article: EditableArticle) {
  return Boolean(
    article.gameInfo.releaseYear !== null ||
    article.gameInfo.mediaFormat.length > 0 ||
    article.gameInfo.cover?.asset ||
    article.gameInfo.cover?.alt.trim() ||
    ratingFields.some((field) => article.rating[field] !== null) ||
    article.rating.summary.trim() ||
    article.pros.some((item) => item.trim()) ||
    article.cons.some((item) => item.trim())
  );
}

function getTypeChangeCleanupItems(
  article: EditableArticle,
  nextType: ArticleType,
  labels: Labels,
  hasPendingGameCoverFile: boolean
) {
  const items = new Set<string>();

  if (nextType !== 'review') {
    if (
      article.gameInfo.releaseYear !== null ||
      article.gameInfo.mediaFormat.length > 0 ||
      article.gameInfo.cover?.asset ||
      article.gameInfo.cover?.alt.trim() ||
      hasPendingGameCoverFile
    ) {
      items.add(labels.gameData);
    }

    if (ratingFields.some((field) => article.rating[field] !== null) || article.rating.summary.trim()) {
      items.add(labels.ratingSection);
    }

    if (article.pros.some((item) => item.trim())) items.add(labels.pros);
    if (article.cons.some((item) => item.trim())) items.add(labels.cons);
    if (article.genres.length > 0) items.add(labels.genres);
    if (article.developers.length > 0) items.add(labels.developers);
    if (article.publishers.length > 0) items.add(labels.publishers);
    if (article.modes.length > 0) items.add(labels.modes);
    if (article.series.length > 0) items.add(labels.gameSeries);
  }

  if (nextType !== 'hardware' && article.manufacturer.length > 0) {
    items.add(labels.manufacturer);
  }

  return Array.from(items);
}

function applyTypeSpecificCleanup(article: EditableArticle, nextType: ArticleType): EditableArticle {
  return {
    ...article,
    type: nextType,
    ...(nextType !== 'review'
      ? {
          genres: [],
          developers: [],
          publishers: [],
          modes: [],
          series: [],
          gameInfo: createEmptyGameInfo(),
          rating: createEmptyRating(),
          pros: [],
          cons: [],
        }
      : {}),
    ...(nextType !== 'hardware' ? { manufacturer: [] } : {}),
  };
}

function getRatingLabel(field: RatingField, labels: Labels) {
  if (field === 'grafica') return labels.grafica;
  if (field === 'sonoro') return labels.sonoro;
  if (field === 'giocabilita') return labels.giocabilita;
  if (field === 'longevita') return labels.longevita;

  return labels.overall;
}

function getAnnotationLabel(annotationName: AnnotationName, labels: Labels) {
  if (annotationName === 'link') return labels.externalLink;
  if (annotationName === 'internalLink') return labels.internalLink;
  if (annotationName === 'platformLink') return labels.platformLink;
  if (annotationName === 'creatorLink') return labels.creatorLink;
  if (annotationName === 'companyLink') return labels.companyLink;
  if (annotationName === 'taxonomyLink') return labels.taxonomyLink;

  return labels.pageLink;
}

function getActiveAnnotationTarget(annotation: PortableTextObject | null | undefined) {
  if (!annotation) return '';

  if (annotation._type === 'link') {
    return typeof annotation.href === 'string' ? annotation.href : '';
  }

  if (annotation._type === 'pageLink') {
    return typeof annotation.path === 'string' ? annotation.path : '';
  }

  const reference = annotation.reference;
  if (reference && typeof reference === 'object' && '_ref' in reference) {
    return typeof reference._ref === 'string' ? reference._ref : '';
  }

  return '';
}

type MultiSelectOption<Value extends string> = {
  value: Value;
  label: string;
};

function getMultiSelectSummary<Value extends string>(
  values: Value[],
  options: MultiSelectOption<Value>[],
  placeholder: string
) {
  const labels = values
    .map((value) => options.find((option) => option.value === value)?.label || '')
    .filter(Boolean);

  if (labels.length === 0) return placeholder;
  if (labels.length <= 2) return labels.join(', ');

  return `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
}

function MultiSelect<Value extends string>({
  label,
  placeholder,
  values,
  options,
  onChange,
  removeLabel,
  disabled = false,
}: {
  label: string;
  placeholder: string;
  values: Value[];
  options: MultiSelectOption<Value>[];
  onChange: (values: Value[]) => void;
  removeLabel: string;
  disabled?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const summary = getMultiSelectSummary(values, options, placeholder);
  const selectedOptions = options.filter((option) => values.includes(option.value));

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
    }
  }, [disabled]);

  const selectValue = (value: Value) => {
    if (disabled) return;

    if (!values.includes(value)) {
      onChange([...values, value]);
    }
    setIsOpen(false);
  };

  const removeValue = (value: Value) => {
    if (disabled) return;

    onChange(values.filter((item) => item !== value));
  };

  return (
    <div className="editorial-multiselect" ref={rootRef}>
      <button
        type="button"
        className="editorial-multiselect__trigger"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={menuId}
        disabled={disabled}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span>{summary}</span>
        <span aria-hidden="true">▾</span>
      </button>

      {isOpen && (
        <div
          className="editorial-multiselect__menu"
          id={menuId}
          role="listbox"
          aria-label={label}
          aria-multiselectable="true"
        >
          {options.map((option) => {
            const isSelected = values.includes(option.value);

            return (
              <button
                type="button"
                className="editorial-multiselect__option"
                key={option.value}
                onClick={() => selectValue(option.value)}
                disabled={disabled || isSelected}
                aria-selected={isSelected}
                role="option"
              >
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {selectedOptions.length > 0 && (
        <div className="editorial-multiselect__chips" aria-label={label}>
          {selectedOptions.map((option) => (
            <button
              type="button"
              className="editorial-multiselect__chip"
              key={option.value}
              onClick={() => removeValue(option.value)}
              disabled={disabled}
              aria-label={`${removeLabel}: ${option.label}`}
            >
              <span>{option.label}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function getRootArticleId(value: string) {
  return value.startsWith('drafts.') ? value.slice('drafts.'.length) : value;
}

function RelationPicker({
  label,
  kind,
  values,
  onChange,
  language,
  currentArticleId,
  multiple = true,
  labels,
  disabled = false,
}: {
  label: string;
  kind: RelationKind;
  values: EditableArticleReference[];
  onChange: (values: EditableArticleReference[]) => void;
  language: ArticleLanguage;
  currentArticleId: string;
  multiple?: boolean;
  labels: Labels;
  disabled?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EditableArticleReference[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const searchId = useId();
  const selectedIds = useMemo(() => new Set(values.map((value) => value.id)), [values]);

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setStatus('loading');

      try {
        const referenceLimit = kind === 'platforms' && query.trim().length === 0 ? '30' : '12';
        const params = new URLSearchParams({
          kind,
          q: query,
          language,
          limit: referenceLimit,
          currentArticleId,
        });
        const response = await fetch(`/api/editor/references?${params.toString()}`, {
          headers: { accept: 'application/json' },
          signal: controller.signal,
        });
        const result = await response.json();

        if (!response.ok || !result?.ok || !Array.isArray(result.items)) {
          throw new Error(result?.error || 'reference_search_failed');
        }

        setItems(result.items);
        setStatus('idle');
      } catch (error) {
        if (controller.signal.aborted) return;
        setItems([]);
        setStatus('error');
      }
    }, 220);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [currentArticleId, isOpen, kind, language, query]);

  const summary = values.length > 0
    ? values.map((value) => value.label).slice(0, 2).join(', ') + (values.length > 2 ? ` +${values.length - 2}` : '')
    : labels.relationSearchPlaceholder;

  const selectItem = (item: EditableArticleReference) => {
    if (disabled) return;

    if (selectedIds.has(item.id)) {
      setIsOpen(false);
      return;
    }

    onChange(multiple ? [...values, item] : [item]);
    setIsOpen(false);
    setQuery('');
  };

  const removeItem = (id: string) => {
    if (disabled) return;

    onChange(values.filter((value) => value.id !== id));
  };

  return (
    <div className="editorial-relation-picker" ref={rootRef}>
      <button
        type="button"
        className="editorial-multiselect__trigger"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span>{summary}</span>
        <span aria-hidden="true">▾</span>
      </button>

      {values.length > 0 && (
        <div className="editorial-relation-picker__chips" aria-label={label}>
          {values.map((value) => (
            <button
              type="button"
              className="editorial-relation-picker__chip"
              key={value.id}
              onClick={() => removeItem(value.id)}
              disabled={disabled}
              aria-label={`${labels.relationRemoveValue}: ${value.label}`}
            >
              <span>{value.label}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      {isOpen && (
        <div className="editorial-relation-picker__panel">
          <label className="editorial-relation-picker__search" htmlFor={searchId}>
            <span className="sr-only">{label}</span>
            <input
              id={searchId}
              value={query}
              placeholder={labels.relationSearchPlaceholder}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div
            className="editorial-relation-picker__menu"
            id={listboxId}
            role="listbox"
            aria-label={label}
            aria-multiselectable={multiple ? 'true' : undefined}
          >
            {status === 'loading' && (
              <p className="editorial-relation-picker__state">{labels.relationLoading}</p>
            )}
            {status === 'error' && (
              <p className="editorial-relation-picker__state" data-tone="error">
                {labels.relationSearchError}
              </p>
            )}
            {status !== 'loading' && status !== 'error' && items.length === 0 && (
              <p className="editorial-relation-picker__state">{labels.relationNoResults}</p>
            )}
            {status !== 'error' && items.map((item) => {
              const isSelected = selectedIds.has(item.id);

              return (
                <button
                  type="button"
                  className="editorial-relation-picker__option"
                  key={item.id}
                  onClick={() => selectItem(item)}
                  disabled={disabled || isSelected}
                  aria-selected={isSelected}
                  role="option"
                >
                  <span>{item.label}</span>
                  {item.secondaryLabel && <small>{item.secondaryLabel}</small>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function AuthorPicker({
  label,
  value,
  labels,
  disabled = false,
  onChange,
}: {
  label: string;
  value: EditableArticleAuthor;
  labels: Labels;
  disabled?: boolean;
  onChange: (author: NonNullable<EditableArticleAuthor>) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<NonNullable<EditableArticleAuthor>[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const searchId = useId();
  const selectedId = value?._id || '';

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setStatus('loading');

      try {
        const params = new URLSearchParams({
          q: query,
          limit: '12',
        });
        const response = await fetch(`/api/editor/authors?${params.toString()}`, {
          headers: { accept: 'application/json' },
          signal: controller.signal,
        });
        const result = await response.json();

        if (!response.ok || !result?.ok || !Array.isArray(result.items)) {
          throw new Error(result?.error || 'author_search_failed');
        }

        setItems(result.items);
        setStatus('idle');
      } catch (error) {
        if (controller.signal.aborted) return;
        setItems([]);
        setStatus('error');
      }
    }, 220);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [isOpen, query]);

  const selectItem = (item: NonNullable<EditableArticleAuthor>) => {
    if (disabled) return;

    setIsOpen(false);
    setQuery('');

    if (item._id === selectedId) return;

    onChange(item);
  };

  return (
    <div className="editorial-relation-picker editorial-relation-picker--author" ref={rootRef}>
      <button
        type="button"
        className="editorial-multiselect__trigger"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span>{value?.label || labels.authorMissing}</span>
        <span aria-hidden="true">▾</span>
      </button>

      {value?.slug && (
        <div className="editorial-relation-picker__chips" aria-label={label}>
          <span className="editorial-relation-picker__chip">
            <span>{value.slug}</span>
          </span>
        </div>
      )}

      {isOpen && (
        <div className="editorial-relation-picker__panel">
          <label className="editorial-relation-picker__search" htmlFor={searchId}>
            <span className="sr-only">{label}</span>
            <input
              id={searchId}
              value={query}
              placeholder={labels.relationSearchPlaceholder}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div
            className="editorial-relation-picker__menu"
            id={listboxId}
            role="listbox"
            aria-label={label}
          >
            {status === 'loading' && (
              <p className="editorial-relation-picker__state">{labels.relationLoading}</p>
            )}
            {status === 'error' && (
              <p className="editorial-relation-picker__state" data-tone="error">
                {labels.relationSearchError}
              </p>
            )}
            {status !== 'loading' && status !== 'error' && items.length === 0 && (
              <p className="editorial-relation-picker__state">{labels.relationNoResults}</p>
            )}
            {status !== 'error' && items.map((item) => {
              const isSelected = item._id === selectedId;

              return (
                <button
                  type="button"
                  className="editorial-relation-picker__option"
                  key={item._id}
                  onClick={() => selectItem(item)}
                  disabled={disabled || isSelected}
                  aria-selected={isSelected}
                  role="option"
                >
                  <span>{item.label}</span>
                  {(item.role || item.slug) && <small>{[item.role, item.slug].filter(Boolean).join(' · ')}</small>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ReviewStringListEditor({
  title,
  values,
  labels,
  onChange,
  disabled = false,
}: {
  title: string;
  values: string[];
  labels: Labels;
  onChange: (values: string[]) => void;
  disabled?: boolean;
}) {
  const [itemKeys, setItemKeys] = useState(() => values.map(() => createUiKey()));

  useEffect(() => {
    setItemKeys((current) => values.map((_, index) => current[index] || createUiKey()));
  }, [values.length]);

  const updateItem = (index: number, value: string) => {
    if (disabled) return;

    const nextValues = [...values];
    nextValues[index] = value;
    onChange(nextValues);
  };

  const addItem = () => {
    if (disabled) return;

    onChange([...values, '']);
    setItemKeys((current) => [...current, createUiKey()]);
  };

  const removeItem = (index: number) => {
    if (disabled) return;

    onChange(values.filter((_, itemIndex) => itemIndex !== index));
    setItemKeys((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    if (disabled) return;

    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= values.length) return;

    const nextValues = [...values];
    const nextKeys = [...itemKeys];
    [nextValues[index], nextValues[nextIndex]] = [nextValues[nextIndex], nextValues[index]];
    [nextKeys[index], nextKeys[nextIndex]] = [nextKeys[nextIndex], nextKeys[index]];
    onChange(nextValues);
    setItemKeys(nextKeys);
  };

  return (
    <div className="editorial-review-list-editor">
      <div className="editorial-review-list-editor__header">
        <span>{title}</span>
        <button type="button" className="editorial-mini-button" onClick={addItem} disabled={disabled}>
          + {labels.addItem}
        </button>
      </div>

      <div className="editorial-review-list-editor__items">
        {values.map((value, index) => (
          <div className="editorial-review-list-editor__item" key={itemKeys[index] || index}>
            <AutoGrowTextField
              value={value}
              placeholder={labels.emptyListItem}
              ariaLabel={`${title} ${index + 1}`}
              rows={2}
              maxRows={4}
              singleLine
              disabled={disabled}
              onChange={(nextValue) => updateItem(index, nextValue)}
            />
            <div className="editorial-review-list-editor__actions">
              <button
                type="button"
                className="editorial-mini-button"
                onClick={() => moveItem(index, -1)}
                disabled={disabled || index === 0}
                aria-label={`${labels.moveUp}: ${title} ${index + 1}`}
                title={labels.moveUp}
              >
                ↑
              </button>
              <button
                type="button"
                className="editorial-mini-button"
                onClick={() => moveItem(index, 1)}
                disabled={disabled || index === values.length - 1}
                aria-label={`${labels.moveDown}: ${title} ${index + 1}`}
                title={labels.moveDown}
              >
                ↓
              </button>
              <button
                type="button"
                className="editorial-mini-button editorial-mini-button--danger"
                onClick={() => removeItem(index)}
                disabled={disabled}
                aria-label={`${labels.removeItem}: ${title} ${index + 1}`}
                title={labels.removeItem}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ArticlePortableTextEditor({
  article,
  lang,
  articlesHref,
  previewHref,
  saveEndpoint,
  workflow,
  workflowPermissions,
  capabilities,
  labels,
}: Props) {
  const [draft, setDraft] = useState<EditableArticle>(article);
  const [content, setContent] = useState<PortableTextBlock[]>(article.content || []);
  const [currentWorkflow, setCurrentWorkflow] = useState<EditorialArticleWorkflow>(workflow);
  const [currentWorkflowPermissions, setCurrentWorkflowPermissions] =
    useState<EditorialWorkflowTransitionPermissions>(workflowPermissions);
  const savedSnapshotRef = useRef(getEditableArticleSnapshot(article, article.content || []));
  const [status, setStatus] = useState('');
  const [statusTone, setStatusTone] = useState<'success' | 'error' | ''>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isManualSaveLocked, setIsManualSaveLocked] = useState(false);
  const [isWorkflowUpdating, setIsWorkflowUpdating] = useState(false);
  const isSavingRef = useRef(false);
  const lastAutosaveAttemptSignatureRef = useRef('');
  const [selectedFeaturedFile, setSelectedFeaturedFile] = useState<SelectedFeaturedImageFile | null>(null);
  const [featuredImageStatus, setFeaturedImageStatus] = useState('');
  const [featuredImageStatusTone, setFeaturedImageStatusTone] = useState<'success' | 'error' | ''>('');
  const [isFeaturedImageUploading, setIsFeaturedImageUploading] = useState(false);
  const [isFeaturedImageRemoving, setIsFeaturedImageRemoving] = useState(false);
  const [isFeaturedImageDragActive, setIsFeaturedImageDragActive] = useState(false);
  const [selectedGameCoverFile, setSelectedGameCoverFile] = useState<SelectedFeaturedImageFile | null>(null);
  const [gameCoverStatus, setGameCoverStatus] = useState('');
  const [gameCoverStatusTone, setGameCoverStatusTone] = useState<'success' | 'error' | ''>('');
  const [isGameCoverUploading, setIsGameCoverUploading] = useState(false);
  const [isGameCoverRemoving, setIsGameCoverRemoving] = useState(false);
  const [isGameCoverDragActive, setIsGameCoverDragActive] = useState(false);
  const [isAuthorChanging, setIsAuthorChanging] = useState(false);
  const [authorStatus, setAuthorStatus] = useState('');
  const [authorStatusTone, setAuthorStatusTone] = useState<'success' | 'error' | ''>('');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [editorialComments, setEditorialComments] = useState<EditorialComment[]>([]);
  const [isEditorialCommentsLoading, setIsEditorialCommentsLoading] = useState(false);
  const [editorialCommentsError, setEditorialCommentsError] = useState('');
  const [isEditorialCommentComposerOpen, setIsEditorialCommentComposerOpen] = useState(false);
  const [editorialCommentDraft, setEditorialCommentDraft] = useState('');
  const [isEditorialCommentSaving, setIsEditorialCommentSaving] = useState(false);
  const [editorialCommentComposerError, setEditorialCommentComposerError] = useState('');
  const [editorialCommentReplyParentId, setEditorialCommentReplyParentId] = useState<string | null>(null);
  const [editorialCommentReplyDraft, setEditorialCommentReplyDraft] = useState('');
  const [isEditorialCommentReplySaving, setIsEditorialCommentReplySaving] = useState(false);
  const [editorialCommentReplyError, setEditorialCommentReplyError] = useState('');
  const [resolvingEditorialCommentId, setResolvingEditorialCommentId] = useState<string | null>(null);
  const [editorialCommentResolveError, setEditorialCommentResolveError] =
    useState<{ commentId: string; message: string } | null>(null);
  const [targetEditorialCommentId, setTargetEditorialCommentId] = useState<string | null>(null);
  const [highlightedEditorialCommentId, setHighlightedEditorialCommentId] = useState<string | null>(null);
  const [editorialCommentNavigationMessage, setEditorialCommentNavigationMessage] = useState('');
  const [hasEditorialCommentsLoaded, setHasEditorialCommentsLoaded] = useState(false);
  const [editorialCommentNavigationToken, setEditorialCommentNavigationToken] = useState(0);
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [typeChangeRequest, setTypeChangeRequest] = useState<TypeChangeRequest | null>(null);
  const [pendingExitHref, setPendingExitHref] = useState<string | null>(null);
  const [bodyImagePreviewUrls, setBodyImagePreviewUrls] = useState<Record<string, string>>({});
  const allowEditorNavigationRef = useRef(false);
  const editorialCommentsSectionRef = useRef<HTMLDetailsElement | null>(null);
  const editorialCommentHighlightTimeoutRef = useRef<number | null>(null);
  const editorialCommentNavigationTokenRef = useRef(0);
  const inspectorId = useId();
  const rememberBodyImagePreview = useCallback((assetId: string, url: string) => {
    if (!assetId || !url) return;

    setBodyImagePreviewUrls((current) => ({
      ...current,
      [assetId]: url,
    }));
  }, []);
  const nodes = useMemo(
    () => [
      defineBlockObject({
        type: 'image',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'imageRow',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'video',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'videoRow',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'divider',
        render: props => <DividerObjectBlock {...props} labels={labels} />,
      }),
      defineBlockObject({
        type: 'quote',
        render: (props) => (
          <ObjectBlock
            {...props}
            readOnly={isManualSaveLocked}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'asideBox',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
          />
        ),
      }),
      defineBlockObject({
        type: 'affiliateProductsBlock',
        render: (props) => (
          <ObjectBlock
            {...props}
            labels={labels}
            language={draft.language}
            currentArticleId={getRootArticleId(draft._id)}
            saveEndpoint={saveEndpoint}
            assetPreviewUrls={bodyImagePreviewUrls}
            onAssetPreview={rememberBodyImagePreview}
            monetization={draft.monetization}
            canEditMonetization={capabilities.canEditMonetization}
          />
        ),
      }),
    ],
    [
      bodyImagePreviewUrls,
      isManualSaveLocked,
      capabilities.canEditMonetization,
      draft._id,
      draft.language,
      draft.monetization,
      labels,
      rememberBodyImagePreview,
      saveEndpoint,
    ]
  );
  const mediaFormatSelectOptions = useMemo<MultiSelectOption<MediaFormat>[]>(
    () => mediaFormatOptions.map((format) => ({
      value: format,
      label: mediaFormatLabels[lang][format],
    })),
    [lang]
  );
  const editorialCommentsEndpoint = useMemo(
    () => `${saveEndpoint.replace(/\/$/, '')}/comments`,
    [saveEndpoint]
  );
  const loadEditorialComments = useCallback(async (signal?: AbortSignal) => {
    setIsEditorialCommentsLoading(true);
    setEditorialCommentsError('');
    setHasEditorialCommentsLoaded(false);

    try {
      const response = await fetch(editorialCommentsEndpoint, {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
          accept: 'application/json',
        },
        signal,
      });
      const payload = await response.json().catch(() => null) as {
        ok?: boolean;
        comments?: unknown;
        error?: string;
      } | null;

      if (!response.ok || !payload?.ok || !Array.isArray(payload.comments)) {
        throw new Error(payload?.error || 'comments_fetch_failed');
      }

      if (signal?.aborted) return false;

      setEditorialComments(payload.comments.filter(isEditorialComment));
      setEditorialCommentsError('');
      setHasEditorialCommentsLoaded(true);

      return true;
    } catch (error) {
      if (signal?.aborted) return false;

      setEditorialCommentsError(error instanceof Error ? error.message : 'comments_fetch_failed');

      return false;
    } finally {
      if (!signal?.aborted) {
        setIsEditorialCommentsLoading(false);
      }
    }
  }, [editorialCommentsEndpoint]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const openEditorialCommentFromHash = () => {
      const commentId = getEditorialCommentIdFromHash(window.location.hash);

      if (!commentId) {
        setTargetEditorialCommentId(null);
        setHighlightedEditorialCommentId(null);
        setEditorialCommentNavigationMessage('');
        return;
      }

      setEditorialCommentNavigationMessage('');
      editorialCommentNavigationTokenRef.current += 1;
      setTargetEditorialCommentId(commentId);
      setEditorialCommentNavigationToken(editorialCommentNavigationTokenRef.current);
      setIsInspectorOpen(true);
    };

    openEditorialCommentFromHash();
    window.addEventListener('hashchange', openEditorialCommentFromHash);

    return () => window.removeEventListener('hashchange', openEditorialCommentFromHash);
  }, []);

  useEffect(() => () => {
    if (editorialCommentHighlightTimeoutRef.current !== null) {
      window.clearTimeout(editorialCommentHighlightTimeoutRef.current);
    }
  }, []);

  useEffect(() => () => {
    if (selectedFeaturedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFeaturedFile.previewUrl);
    }
  }, [selectedFeaturedFile]);

  useEffect(() => () => {
    if (selectedGameCoverFile?.previewUrl) {
      URL.revokeObjectURL(selectedGameCoverFile.previewUrl);
    }
  }, [selectedGameCoverFile]);

  useEffect(() => {
    if (draft.type !== 'review' && selectedGameCoverFile) {
      setSelectedGameCoverFile(null);
      setGameCoverStatus('');
      setGameCoverStatusTone('');
    }
  }, [draft.type, selectedGameCoverFile]);

  useEffect(() => {
    if (!isInspectorOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsInspectorOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInspectorOpen]);

  useEffect(() => {
    if (!isInspectorOpen) return;

    const controller = new AbortController();

    void loadEditorialComments(controller.signal);

    return () => {
      controller.abort();
    };
  }, [isInspectorOpen, loadEditorialComments]);

  useEffect(() => {
    if (
      !isInspectorOpen ||
      !targetEditorialCommentId ||
      isEditorialCommentsLoading ||
      editorialCommentsError ||
      !hasEditorialCommentsLoaded
    ) {
      return undefined;
    }

    if (!editorialComments.some((comment) => comment.id === targetEditorialCommentId)) {
      if (editorialCommentsSectionRef.current) {
        editorialCommentsSectionRef.current.open = true;
      }

      setHighlightedEditorialCommentId(null);
      setEditorialCommentNavigationMessage(labels.editorialCommentsTargetMissing);

      return undefined;
    }

    setEditorialCommentNavigationMessage('');

    if (editorialCommentsSectionRef.current) {
      editorialCommentsSectionRef.current.open = true;
    }

    const frameId = window.requestAnimationFrame(() => {
      const target = document.getElementById(getEditorialCommentElementId(targetEditorialCommentId));

      if (!(target instanceof HTMLElement)) return;

      target.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
      target.focus({ preventScroll: true });
      setHighlightedEditorialCommentId(targetEditorialCommentId);

      if (editorialCommentHighlightTimeoutRef.current !== null) {
        window.clearTimeout(editorialCommentHighlightTimeoutRef.current);
      }

      editorialCommentHighlightTimeoutRef.current = window.setTimeout(() => {
        setHighlightedEditorialCommentId((current) =>
          current === targetEditorialCommentId ? null : current
        );
        editorialCommentHighlightTimeoutRef.current = null;
      }, 2800);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    editorialCommentNavigationToken,
    editorialComments,
    editorialCommentsError,
    hasEditorialCommentsLoaded,
    isEditorialCommentsLoading,
    isInspectorOpen,
    labels.editorialCommentsTargetMissing,
    targetEditorialCommentId,
  ]);

  const openEditorialCommentComposer = () => {
    setIsEditorialCommentComposerOpen(true);
    setEditorialCommentComposerError('');
    setEditorialCommentReplyParentId(null);
    setEditorialCommentReplyDraft('');
    setEditorialCommentReplyError('');
    setEditorialCommentResolveError(null);
  };

  const cancelEditorialCommentComposer = () => {
    if (isEditorialCommentSaving) return;

    setIsEditorialCommentComposerOpen(false);
    setEditorialCommentDraft('');
    setEditorialCommentComposerError('');
  };

  const postEditorialComment = async (body: string, parentId: string | null) => {
    const response = await fetch(editorialCommentsEndpoint, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        body,
        parentId,
      }),
    });
    const payload = await response.json().catch(() => null) as {
      ok?: boolean;
      error?: string;
    } | null;

    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error || 'comment_create_failed');
    }
  };

  const submitEditorialComment = async () => {
    if (isEditorialCommentSaving) return;

    const body = editorialCommentDraft.trim();

    if (!body) {
      setEditorialCommentComposerError(labels.editorialCommentsBodyRequired);
      return;
    }

    setIsEditorialCommentSaving(true);
    setEditorialCommentComposerError('');

    try {
      await postEditorialComment(body, null);
      setEditorialCommentDraft('');
      setIsEditorialCommentComposerOpen(false);
      setEditorialCommentComposerError('');
      await loadEditorialComments();
    } catch {
      setEditorialCommentComposerError(labels.editorialCommentsCreateError);
    } finally {
      setIsEditorialCommentSaving(false);
    }
  };

  const openEditorialCommentReplyComposer = (commentId: string) => {
    if (isEditorialCommentReplySaving) return;

    setEditorialCommentReplyParentId(commentId);
    setEditorialCommentReplyDraft('');
    setEditorialCommentReplyError('');
    setEditorialCommentResolveError(null);
    setIsEditorialCommentComposerOpen(false);
    setEditorialCommentDraft('');
    setEditorialCommentComposerError('');
  };

  const cancelEditorialCommentReplyComposer = () => {
    if (isEditorialCommentReplySaving) return;

    setEditorialCommentReplyParentId(null);
    setEditorialCommentReplyDraft('');
    setEditorialCommentReplyError('');
  };

  const submitEditorialCommentReply = async () => {
    if (isEditorialCommentReplySaving || !editorialCommentReplyParentId) return;

    const body = editorialCommentReplyDraft.trim();

    if (!body) {
      setEditorialCommentReplyError(labels.editorialCommentsBodyRequired);
      return;
    }

    setIsEditorialCommentReplySaving(true);
    setEditorialCommentReplyError('');

    try {
      await postEditorialComment(body, editorialCommentReplyParentId);
      setEditorialCommentReplyParentId(null);
      setEditorialCommentReplyDraft('');
      setEditorialCommentReplyError('');
      await loadEditorialComments();
    } catch {
      setEditorialCommentReplyError(labels.editorialCommentsReplyError);
    } finally {
      setIsEditorialCommentReplySaving(false);
    }
  };

  const resolveEditorialComment = async (commentId: string) => {
    if (resolvingEditorialCommentId || !commentId) return;

    setResolvingEditorialCommentId(commentId);
    setEditorialCommentResolveError(null);

    try {
      const response = await fetch(`${editorialCommentsEndpoint}/${encodeURIComponent(commentId)}/resolve`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          accept: 'application/json',
        },
      });
      const payload = await response.json().catch(() => null) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error || 'comment_resolve_failed');
      }

      setEditorialCommentResolveError(null);
      await loadEditorialComments();
    } catch {
      setEditorialCommentResolveError({
        commentId,
        message: labels.editorialCommentsResolveError,
      });
    } finally {
      setResolvingEditorialCommentId(null);
    }
  };

  const updateField = <Field extends keyof EditableArticle>(field: Field, value: EditableArticle[Field]) => {
    if (isManualSaveLocked) return;

    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const applyTypeChange = (nextType: ArticleType) => {
    if (isManualSaveLocked) return;

    setDraft((current) => applyTypeSpecificCleanup(current, nextType));

    if (nextType !== 'review') {
      setSelectedGameCoverFile(null);
      setGameCoverStatus('');
      setGameCoverStatusTone('');
    }
  };

  const requestTypeChange = (nextType: ArticleType) => {
    if (isManualSaveLocked) return;

    if (nextType === draft.type) return;

    const cleanupItems = getTypeChangeCleanupItems(draft, nextType, labels, Boolean(selectedGameCoverFile));

    if (cleanupItems.length === 0) {
      applyTypeChange(nextType);
      return;
    }

    setTypeChangeRequest({
      nextType,
      cleanupItems,
    });
  };

  const confirmTypeChange = () => {
    if (!typeChangeRequest) return;

    applyTypeChange(typeChangeRequest.nextType);
    setTypeChangeRequest(null);
  };

  const updateFeaturedImageAlt = (value: string) => {
    if (isManualSaveLocked) return;

    const alt = value.slice(0, 120);

    setDraft((current) => ({
      ...current,
      featuredImage: current.featuredImage
        ? {
            ...current.featuredImage,
            alt,
          }
        : {
            _type: 'image',
            alt,
            crop: null,
            hotspot: null,
            asset: null,
          },
    }));
  };

  const updateGameCoverAlt = (value: string) => {
    if (isManualSaveLocked) return;

    const alt = value.slice(0, 120);

    setDraft((current) => ({
      ...current,
      gameInfo: {
        ...current.gameInfo,
        cover: current.gameInfo.cover
          ? {
              ...current.gameInfo.cover,
              alt,
            }
          : {
              _type: 'image',
              alt,
              crop: null,
              hotspot: null,
              asset: null,
            },
      },
    }));
  };

  const clearSelectedFeaturedFile = () => {
    if (isManualSaveLocked) return;

    setSelectedFeaturedFile(null);
    setFeaturedImageStatus('');
    setFeaturedImageStatusTone('');
  };

  const clearSelectedGameCoverFile = () => {
    if (isManualSaveLocked) return;

    setSelectedGameCoverFile(null);
    setGameCoverStatus('');
    setGameCoverStatusTone('');
  };

  const selectFeaturedFile = async (file: File | null | undefined) => {
    if (isManualSaveLocked) return;

    const error = getFileValidationError(file, labels);

    if (error || !file) {
      setFeaturedImageStatus(error);
      setFeaturedImageStatusTone('error');
      return;
    }

    const dimensions = await getImageDimensions(file);

    setSelectedFeaturedFile({
      file,
      previewUrl: URL.createObjectURL(file),
      width: dimensions.width,
      height: dimensions.height,
    });
    setFeaturedImageStatus(labels.featuredImageFileReady);
    setFeaturedImageStatusTone('success');
  };

  const selectGameCoverFile = async (file: File | null | undefined) => {
    if (isManualSaveLocked) return;

    const error = getFileValidationError(file, labels);

    if (error || !file) {
      setGameCoverStatus(error);
      setGameCoverStatusTone('error');
      return;
    }

    const dimensions = await getImageDimensions(file);

    setSelectedGameCoverFile({
      file,
      previewUrl: URL.createObjectURL(file),
      width: dimensions.width,
      height: dimensions.height,
    });
    setGameCoverStatus(labels.gameCoverFileReady);
    setGameCoverStatusTone('success');
  };

  const syncFeaturedImageArticle = (articleUpdate: EditableArticle) => {
    setDraft((current) => ({
      ...current,
      _rev: articleUpdate._rev,
      rootDocumentId: articleUpdate.rootDocumentId,
      documentSource: articleUpdate.documentSource,
      documentLifecycle: articleUpdate.documentLifecycle,
      featuredImage: articleUpdate.featuredImage,
    }));
  };

  const syncGameCoverArticle = (articleUpdate: EditableArticle) => {
    setDraft((current) => ({
      ...current,
      _rev: articleUpdate._rev,
      rootDocumentId: articleUpdate.rootDocumentId,
      documentSource: articleUpdate.documentSource,
      documentLifecycle: articleUpdate.documentLifecycle,
      gameInfo: {
        ...current.gameInfo,
        cover: articleUpdate.gameInfo.cover,
      },
    }));
  };

  const persistSelectedFeaturedImage = async (revisionId: string) => {
    if (!selectedFeaturedFile) return null;

    setIsFeaturedImageUploading(true);
    setFeaturedImageStatus(labels.featuredImageUploading);
    setFeaturedImageStatusTone('');

    try {
      const formData = new FormData();
      formData.set('action', 'replace');
      formData.set('_rev', revisionId);
      formData.set('alt', draft.featuredImage?.alt || '');
      formData.set('file', selectedFeaturedFile.file);
      const response = await fetch(`${saveEndpoint.replace(/\/$/, '')}/featured-image`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'featured_image_upload_failed');
      }

      syncFeaturedImageArticle(result.article);
      setSelectedFeaturedFile(null);
      setFeaturedImageStatus(labels.featuredImageUploaded);
      setFeaturedImageStatusTone('success');

      return result.article as EditableArticle;
    } catch (error) {
      const message = error instanceof Error && error.message === 'revision_conflict'
        ? labels.featuredImageConflict
        : labels.featuredImageGenericError;

      setFeaturedImageStatus(message);
      setFeaturedImageStatusTone('error');
      throw error;
    } finally {
      setIsFeaturedImageUploading(false);
    }
  };

  const persistSelectedGameCover = async (revisionId: string) => {
    if (!selectedGameCoverFile) return null;

    setIsGameCoverUploading(true);
    setGameCoverStatus(labels.gameCoverUploading);
    setGameCoverStatusTone('');

    try {
      const formData = new FormData();
      formData.set('action', 'replace');
      formData.set('_rev', revisionId);
      formData.set('alt', draft.gameInfo.cover?.alt || '');
      formData.set('file', selectedGameCoverFile.file);
      const response = await fetch(`${saveEndpoint.replace(/\/$/, '')}/game-cover`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'game_cover_upload_failed');
      }

      syncGameCoverArticle(result.article);
      setSelectedGameCoverFile(null);
      setGameCoverStatus(labels.gameCoverUploaded);
      setGameCoverStatusTone('success');

      return result.article as EditableArticle;
    } catch (error) {
      const message = error instanceof Error && error.message === 'revision_conflict'
        ? labels.featuredImageConflict
        : labels.gameCoverGenericError;

      setGameCoverStatus(message);
      setGameCoverStatusTone('error');
      throw error;
    } finally {
      setIsGameCoverUploading(false);
    }
  };

  const removeFeaturedImage = async () => {
    if (isManualSaveLocked) return;

    if (isFeaturedImageRemoving || !draft.featuredImage?.asset) return;

    if (!window.confirm(labels.featuredImageRemoveConfirm)) return;

    setIsFeaturedImageRemoving(true);
    setFeaturedImageStatus('');
    setFeaturedImageStatusTone('');

    try {
      const formData = new FormData();
      formData.set('action', 'remove');
      formData.set('_rev', draft._rev);
      const response = await fetch(`${saveEndpoint.replace(/\/$/, '')}/featured-image`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'featured_image_remove_failed');
      }

      syncFeaturedImageArticle(result.article);
      setSelectedFeaturedFile(null);
      setFeaturedImageStatus(labels.featuredImageRemoved);
      setFeaturedImageStatusTone('success');
    } catch (error) {
      const message = error instanceof Error && error.message === 'revision_conflict'
        ? labels.featuredImageConflict
        : labels.featuredImageGenericError;

      setFeaturedImageStatus(message);
      setFeaturedImageStatusTone('error');
    } finally {
      setIsFeaturedImageRemoving(false);
    }
  };

  const removeGameCover = async () => {
    if (isManualSaveLocked) return;

    if (isGameCoverRemoving || !draft.gameInfo.cover?.asset) return;

    if (!window.confirm(labels.gameCoverRemoveConfirm)) return;

    setIsGameCoverRemoving(true);
    setGameCoverStatus('');
    setGameCoverStatusTone('');

    try {
      const formData = new FormData();
      formData.set('action', 'remove');
      formData.set('_rev', draft._rev);
      const response = await fetch(`${saveEndpoint.replace(/\/$/, '')}/game-cover`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'game_cover_remove_failed');
      }

      syncGameCoverArticle(result.article);
      setSelectedGameCoverFile(null);
      setGameCoverStatus(labels.gameCoverRemoved);
      setGameCoverStatusTone('success');
    } catch (error) {
      const message = error instanceof Error && error.message === 'revision_conflict'
        ? labels.featuredImageConflict
        : labels.gameCoverGenericError;

      setGameCoverStatus(message);
      setGameCoverStatusTone('error');
    } finally {
      setIsGameCoverRemoving(false);
    }
  };

  const updateGameInfo = <Field extends keyof EditableArticleGameInfo>(
    field: Field,
    value: EditableArticleGameInfo[Field]
  ) => {
    if (isManualSaveLocked) return;

    setDraft((current) => ({
      ...current,
      gameInfo: {
        ...current.gameInfo,
        [field]: value,
      },
    }));
  };

  const updateRating = <Field extends keyof EditableArticleRating>(
    field: Field,
    value: EditableArticleRating[Field]
  ) => {
    if (isManualSaveLocked) return;

    setDraft((current) => ({
      ...current,
      rating: {
        ...current.rating,
        [field]: value,
      },
    }));
  };

  const updateMonetization = <Field extends keyof EditableArticleMonetization>(
    field: Field,
    value: EditableArticleMonetization[Field]
  ) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => ({
      ...current,
      monetization: {
        ...(current.monetization || createDefaultMonetization(current.language)),
        [field]: value,
      },
    }));
  };

  const addMonetizationProduct = () => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          isAffiliate: true,
          products: [
            ...(monetizationValue.products || []),
            createDefaultMonetizationProduct(current.language),
          ],
        },
      };
    });
  };

  const updateMonetizationProduct = <Field extends keyof EditableArticleMonetizationProduct>(
    productIndex: number,
    field: Field,
    value: EditableArticleMonetizationProduct[Field]
  ) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const product = products[productIndex];

      if (!product) return current;

      products[productIndex] = {
        ...product,
        [field]: value,
      };

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const removeMonetizationProduct = (productIndex: number) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = (monetizationValue.products || []).filter((_, index) => index !== productIndex);

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const moveMonetizationProduct = (productIndex: number, direction: 'up' | 'down') => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const targetIndex = direction === 'up' ? productIndex - 1 : productIndex + 1;

      if (targetIndex < 0 || targetIndex >= products.length) return current;

      [products[productIndex], products[targetIndex]] = [products[targetIndex], products[productIndex]];

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const addMonetizationOffer = (productIndex: number) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const product = products[productIndex];

      if (!product) return current;

      products[productIndex] = {
        ...product,
        offers: [
          ...(product.offers || []),
          createDefaultMonetizationOffer(current.language),
        ],
      };

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const updateMonetizationOffer = <Field extends keyof EditableArticleMonetizationOffer>(
    productIndex: number,
    offerIndex: number,
    field: Field,
    value: EditableArticleMonetizationOffer[Field]
  ) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const product = products[productIndex];

      if (!product) return current;

      const offers = [...(product.offers || [])];
      const offer = offers[offerIndex];

      if (!offer) return current;

      offers[offerIndex] = {
        ...offer,
        [field]: value,
      };

      if (field === 'isPrimary' && value === true) {
        offers.forEach((currentOffer, currentIndex) => {
          if (currentIndex !== offerIndex && currentOffer.isPrimary) {
            offers[currentIndex] = {
              ...currentOffer,
              isPrimary: false,
            };
          }
        });
      }

      products[productIndex] = {
        ...product,
        offers,
      };

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const removeMonetizationOffer = (productIndex: number, offerIndex: number) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const product = products[productIndex];

      if (!product) return current;

      products[productIndex] = {
        ...product,
        offers: (product.offers || []).filter((_, index) => index !== offerIndex),
      };

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const moveMonetizationOffer = (
    productIndex: number,
    offerIndex: number,
    direction: 'up' | 'down'
  ) => {
    if (isManualSaveLocked || !capabilities.canEditMonetization) return;

    setDraft((current) => {
      const monetizationValue = current.monetization || createDefaultMonetization(current.language);
      const products = [...(monetizationValue.products || [])];
      const product = products[productIndex];

      if (!product) return current;

      const offers = [...(product.offers || [])];
      const targetIndex = direction === 'up' ? offerIndex - 1 : offerIndex + 1;

      if (targetIndex < 0 || targetIndex >= offers.length) return current;

      [offers[offerIndex], offers[targetIndex]] = [offers[targetIndex], offers[offerIndex]];

      products[productIndex] = {
        ...product,
        offers,
      };

      return {
        ...current,
        monetization: {
          ...monetizationValue,
          products,
        },
      };
    });
  };

  const updateRelationField = (
    field: Exclude<RelationKind, 'translationOf'>,
    value: EditableArticleReference[]
  ) => {
    if (isManualSaveLocked) return;

    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === 'editorialSeries' ? { hasEditorialSeries: value.length > 0 } : {}),
    }));
  };

  const updateTranslationOf = (value: EditableArticleReference[]) => {
    if (isManualSaveLocked) return;

    setDraft((current) => ({
      ...current,
      translationOf: value[0] || null,
    }));
  };

  const showReviewSection = draft.type === 'review' || hasReviewData(draft);
  const isReviewEditoriallyActive =
    draft.type === 'review' && ['inProgress', 'done'].includes(draft.reviewStatus);
  const showSeriesFields =
    draft.editorialSeries.length > 0 ||
    draft.seriesOrder !== null ||
    Boolean(draft.seriesLabel.trim());
  const hasReviewRelations = [
    draft.genres,
    draft.developers,
    draft.publishers,
    draft.modes,
    draft.series,
  ].some((values) => values.length > 0);
  const showReviewRelations = draft.type === 'review' || hasReviewRelations;
  const showHardwareRelations = draft.type === 'hardware' || draft.manufacturer.length > 0;
  const monetization = draft.monetization || createDefaultMonetization(draft.language);
  const featuredImage = draft.featuredImage;
  const featuredImageAsset = featuredImage?.asset || null;
  const hasFeaturedImage = Boolean(featuredImageAsset?._id || featuredImageAsset?.url);
  const featuredImageAlt = featuredImage?.alt || '';
  const selectedFeaturedFileMetadata = getSelectedFileMetadataLabel(selectedFeaturedFile);
  const gameCover = draft.gameInfo.cover;
  const gameCoverAsset = gameCover?.asset || null;
  const hasGameCover = Boolean(gameCoverAsset?._id || gameCoverAsset?.url);
  const gameCoverAlt = gameCover?.alt || '';
  const selectedGameCoverFileMetadata = getSelectedFileMetadataLabel(selectedGameCoverFile);
  const hasPendingGameCoverFile = draft.type === 'review' && Boolean(selectedGameCoverFile);
  const currentSnapshot = useMemo(() => getEditableArticleSnapshot(draft, content), [draft, content]);
  const hasUnsavedChanges =
    Boolean(selectedFeaturedFile) ||
    hasPendingGameCoverFile ||
    currentSnapshot !== savedSnapshotRef.current;
  const autosaveSignature = useMemo(() => JSON.stringify({
    currentSnapshot,
    selectedFeaturedFile: selectedFeaturedFile
      ? {
          name: selectedFeaturedFile.file.name,
          size: selectedFeaturedFile.file.size,
          lastModified: selectedFeaturedFile.file.lastModified,
        }
      : null,
    selectedGameCoverFile: hasPendingGameCoverFile && selectedGameCoverFile
      ? {
          name: selectedGameCoverFile.file.name,
          size: selectedGameCoverFile.file.size,
          lastModified: selectedGameCoverFile.file.lastModified,
        }
      : null,
  }), [currentSnapshot, hasPendingGameCoverFile, selectedFeaturedFile, selectedGameCoverFile]);

  const getArticleSavePayload = (articleDraft: EditableArticle) => ({
    _rev: articleDraft._rev,
    title: articleDraft.title,
    subtitle: articleDraft.subtitle,
    cardExcerpt: articleDraft.cardExcerpt,
    excerpt: articleDraft.excerpt,
    seoTitle: articleDraft.seoTitle,
    aiTransparency: articleDraft.aiTransparency,
    aiTransparencyNote: articleDraft.aiTransparencyNote,
    ...(capabilities.canPublish ? {
      lastUpdated: articleDraft.lastUpdated,
      promoteOnUpdate: articleDraft.promoteOnUpdate,
      featuredUntil: articleDraft.featuredUntil,
    } : {}),
    ...(capabilities.canEditMonetization ? {
      monetization: articleDraft.monetization,
    } : {}),
    type: articleDraft.type,
    language: articleDraft.language,
    slug: articleDraft.slug,
    featuredImageAlt: articleDraft.featuredImage?.alt || '',
    ...(articleDraft.type === 'review' ? { gameCoverAlt: articleDraft.gameInfo.cover?.alt || '' } : {}),
    categories: articleDraft.categories,
    editorialSeries: articleDraft.editorialSeries,
    relatedArticles: articleDraft.relatedArticles,
    platforms: articleDraft.platforms,
    creators: articleDraft.creators,
    genres: articleDraft.genres,
    developers: articleDraft.developers,
    publishers: articleDraft.publishers,
    manufacturer: articleDraft.manufacturer,
    modes: articleDraft.modes,
    series: articleDraft.series,
    translationOf: articleDraft.translationOf,
    gameInfo: articleDraft.gameInfo,
    rating: articleDraft.rating,
    pros: articleDraft.pros,
    cons: articleDraft.cons,
    seriesOrder: articleDraft.seriesOrder,
    seriesLabel: articleDraft.seriesLabel,
    content,
  });

  const saveArticle = async (mode: SaveMode = 'manual') => {
    if (isSavingRef.current) return false;

    const isAutosave = mode === 'autosave';
    const isManualSave = mode === 'manual';

    isSavingRef.current = true;
    setIsSaving(true);
    setIsManualSaveLocked(isManualSave);
    setStatus(isAutosave ? labels.autosaveSaving : labels.saving);
    setStatusTone('');

    try {
      let articleForSave = draft;

      if (selectedFeaturedFile) {
        const articleAfterImageSave = await persistSelectedFeaturedImage(articleForSave._rev);

        if (articleAfterImageSave) {
          articleForSave = {
            ...articleForSave,
            _rev: articleAfterImageSave._rev,
            featuredImage: articleAfterImageSave.featuredImage,
          };
        }
      }

      if (articleForSave.type === 'review' && selectedGameCoverFile) {
        const articleAfterGameCoverSave = await persistSelectedGameCover(articleForSave._rev);

        if (articleAfterGameCoverSave) {
          articleForSave = {
            ...articleForSave,
            _rev: articleAfterGameCoverSave._rev,
            gameInfo: {
              ...articleForSave.gameInfo,
              cover: articleAfterGameCoverSave.gameInfo.cover,
            },
          };
        }
      }

      const response = await fetch(saveEndpoint, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify(getArticleSavePayload(articleForSave)),
      });
      const result = await response.json();

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'article_save_failed');
      }

      const savedContent = result.article.content || [];

      setDraft(result.article);
      setContent(savedContent);
      savedSnapshotRef.current = getEditableArticleSnapshot(result.article, savedContent);
      lastAutosaveAttemptSignatureRef.current = '';
      setStatus(isAutosave ? labels.autosaveSaved : labels.saved);
      setStatusTone('success');
      return true;
    } catch (error) {
      const message = error instanceof Error && error.message === 'revision_conflict'
        ? labels.conflict
        : error instanceof Error && error.message === 'invalid_quote_content'
          ? labels.quoteRequired
          : labels.genericError;

      setStatus(isAutosave ? labels.autosaveError : message);
      setStatusTone('error');
      return false;
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
      setIsManualSaveLocked(false);
    }
  };

  const workflowActions = useMemo<WorkflowAction[]>(() => {
    const actions: WorkflowAction[] = [];

    if (currentWorkflowPermissions.canSubmit) {
      actions.push('submit');
    }

    if (currentWorkflowPermissions.canRequestChanges) {
      actions.push('request_changes');
    }

    if (currentWorkflowPermissions.canApprove) {
      actions.push('approve');
    }

    return actions;
  }, [currentWorkflowPermissions]);

  const canPublishRevision = Boolean(
    capabilities.canPublishArticleRevision &&
      currentWorkflow.workflowStatus === 'published' &&
      draft.documentLifecycle === 'revision_draft'
  );

  const publishArticleRevision = async () => {
    if (isWorkflowUpdating || isManualSaveLocked) return;

    if (hasUnsavedChanges) {
      setStatus(labels.workflowDirtyBlocked);
      setStatusTone('error');
      return;
    }

    if (!window.confirm(labels.publishRevisionConfirm)) {
      return;
    }

    setIsWorkflowUpdating(true);
    setStatus(labels.publishRevisionUpdating);
    setStatusTone('');

    try {
      const response = await fetch(`${saveEndpoint}/publish`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || 'publish_revision_failed');
      }

      if (result.workflow) {
        setCurrentWorkflow(result.workflow);
      }

      if (result.permissions) {
        setCurrentWorkflowPermissions(result.permissions);
      }

      setDraft((current) => ({
        ...current,
        documentSource: 'published',
        documentLifecycle: 'published',
      }));
      setStatus(labels.publishRevisionSuccess);
      setStatusTone('success');

      if (articlesHref) {
        window.setTimeout(() => {
          window.location.assign(articlesHref);
        }, 350);
      }
    } catch (error) {
      setStatus(labels.publishRevisionGenericError);
      setStatusTone('error');
    } finally {
      setIsWorkflowUpdating(false);
    }
  };

  const runWorkflowAction = async (action: WorkflowAction) => {
    if (isWorkflowUpdating) return;

    if (hasUnsavedChanges) {
      setStatus(labels.workflowDirtyBlocked);
      setStatusTone('error');
      return;
    }

    if (!window.confirm(getWorkflowActionConfirmMessage(action, labels))) {
      return;
    }

    setIsWorkflowUpdating(true);
    setStatus(labels.workflowUpdating);
    setStatusTone('');

    try {
      const response = await fetch(`${saveEndpoint}/workflow`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({ action }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.ok || !result.workflow) {
        throw new Error(result?.error || 'workflow_update_failed');
      }

      setCurrentWorkflow(result.workflow);

      if (result.permissions) {
        setCurrentWorkflowPermissions(result.permissions);
      }

      setStatus(getWorkflowActionSuccessMessage(action, labels));
      setStatusTone('success');
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : 'workflow_update_failed';

      setStatus(getWorkflowErrorMessage(errorCode, labels));
      setStatusTone('error');
    } finally {
      setIsWorkflowUpdating(false);
    }
  };

  const changeArticleAuthor = async (nextAuthor: NonNullable<EditableArticleAuthor>) => {
    if (isManualSaveLocked || isAuthorChanging) return;
    if (!capabilities.canChangeAuthor) {
      setAuthorStatus(labels.authorChangeForbidden);
      setAuthorStatusTone('error');
      return;
    }
    if (!nextAuthor?._id || nextAuthor._id === draft.author?._id) return;

    if (hasUnsavedChanges) {
      setAuthorStatus(labels.authorChangeSaveFirst);
      setAuthorStatusTone('error');
      setStatus(labels.authorChangeSaveFirst);
      setStatusTone('error');
      return;
    }

    setIsAuthorChanging(true);
    setIsManualSaveLocked(true);
    setAuthorStatus(labels.authorChangeUpdating);
    setAuthorStatusTone('');
    setStatus(labels.authorChangeUpdating);
    setStatusTone('');

    try {
      const response = await fetch(`${saveEndpoint.replace(/\/$/, '')}/author`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          _rev: draft._rev,
          authorId: nextAuthor._id,
        }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.ok || !result.article) {
        throw new Error(result?.error || 'author_change_failed');
      }

      const savedContent = result.article.content || [];

      setDraft(result.article);
      setContent(savedContent);
      savedSnapshotRef.current = getEditableArticleSnapshot(result.article, savedContent);
      lastAutosaveAttemptSignatureRef.current = '';
      setAuthorStatus(labels.authorChangeSaved);
      setAuthorStatusTone('success');
      setStatus(labels.authorChangeSaved);
      setStatusTone('success');
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : 'author_change_failed';
      const message = getAuthorChangeErrorMessage(errorCode, labels);

      setAuthorStatus(message);
      setAuthorStatusTone('error');
      setStatus(message);
      setStatusTone('error');
    } finally {
      setIsAuthorChanging(false);
      setIsManualSaveLocked(false);
    }
  };

  useEffect(() => {
    // A published snapshot stays local until an explicit save starts its revision.
    // Existing drafts and saved revisions retain the normal autosave behavior.
    if (!hasUnsavedChanges || draft.documentSource === 'published') {
      lastAutosaveAttemptSignatureRef.current = '';
      return undefined;
    }

    if (isSaving || lastAutosaveAttemptSignatureRef.current === autosaveSignature) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      lastAutosaveAttemptSignatureRef.current = autosaveSignature;
      void saveArticle('autosave');
    }, AUTOSAVE_IDLE_DELAY_MS);

    return () => window.clearTimeout(timerId);
  }, [autosaveSignature, draft.documentSource, hasUnsavedChanges, isSaving]);

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowEditorNavigationRef.current) return;

      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const navigateFromEditor = (href: string) => {
    if (!href) return;

    allowEditorNavigationRef.current = true;
    window.location.assign(href);
  };

  const getExitHref = () => pendingExitHref || articlesHref;

  const requestPreview = async () => {
    if (!previewHref) return;

    if (!hasUnsavedChanges) {
      navigateFromEditor(previewHref);
      return;
    }

    const saved = await saveArticle('manual');

    if (saved) {
      navigateFromEditor(previewHref);
    }
  };

  const requestExit = () => {
    setPendingExitHref(articlesHref || null);

    if (hasUnsavedChanges) {
      setIsExitModalOpen(true);
      return;
    }

    navigateFromEditor(articlesHref);
  };

  const saveAndExit = async () => {
    const saved = await saveArticle('manual');

    if (saved) {
      navigateFromEditor(getExitHref());
    }
  };

  const discardAndExit = () => {
    navigateFromEditor(getExitHref());
  };

  const cancelExit = () => {
    setPendingExitHref(null);
    setIsExitModalOpen(false);
  };

  useEffect(() => {
    if (!hasUnsavedChanges || isExitModalOpen) return undefined;

    const handleInternalNavigationClick = (event: globalThis.MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;

      if (!(target instanceof Element)) return;

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;

      if (!anchor || anchor.download) return;
      if (anchor.closest('.editorial-article-editor__preview-action')) return;

      const targetAttribute = anchor.getAttribute('target');

      if (targetAttribute && targetAttribute.toLowerCase() !== '_self') return;

      let url: URL;

      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      event.preventDefault();
      setPendingExitHref(url.href);
      setIsExitModalOpen(true);
    };

    document.addEventListener('click', handleInternalNavigationClick);

    return () => {
      document.removeEventListener('click', handleInternalNavigationClick);
    };
  }, [hasUnsavedChanges, isExitModalOpen]);

  return (
    <div
      className="editorial-article-editor"
      data-editorial-article-editor
      aria-busy={isManualSaveLocked ? 'true' : undefined}
      data-save-locked={isManualSaveLocked ? 'true' : undefined}
      data-can-change-author={capabilities.canChangeAuthor ? 'true' : undefined}
      data-can-edit-monetization={capabilities.canEditMonetization ? 'true' : undefined}
      data-can-edit-legacy={capabilities.canEditLegacy ? 'true' : undefined}
      data-can-edit-editor-notes={capabilities.canEditEditorNotes ? 'true' : undefined}
    >
      <p className="editorial-mobile-editing-notice">{labels.mobileEditingNotice}</p>

      <div className="editorial-article-editor__shell">
        <main className="editorial-article-editor__canvas">
          <EditorProvider
            initialConfig={{
              schemaDefinition,
              initialValue: content,
              keyGenerator: getKey,
            }}
          >
            <EventListenerPlugin
              on={(event) => {
                if (event.type === 'mutation') {
                  if (isManualSaveLocked) return;

                  setContent(event.value || []);
                }
              }}
            />
            <NodePlugin nodes={nodes} />
            <Toolbar
              labels={labels}
              language={draft.language}
              currentArticleId={getRootArticleId(draft._id)}
              saveEndpoint={saveEndpoint}
              assetPreviewUrls={bodyImagePreviewUrls}
              onAssetPreview={rememberBodyImagePreview}
              monetization={draft.monetization}
              articlesHref={articlesHref}
              previewHref={previewHref}
              status={status}
              statusTone={statusTone}
              inspectorId={inspectorId}
              isInspectorOpen={isInspectorOpen}
              isSaving={isSaving}
              isLocked={isManualSaveLocked}
              isWorkflowUpdating={isWorkflowUpdating}
              workflowActions={workflowActions}
              canPublishRevision={canPublishRevision}
              hasUnsavedChanges={hasUnsavedChanges}
              onToggleInspector={() => setIsInspectorOpen((value) => !value)}
              onSave={() => saveArticle('manual')}
              onRequestPreview={requestPreview}
              onRequestExit={requestExit}
              onWorkflowAction={runWorkflowAction}
              onPublishRevision={publishArticleRevision}
              capabilities={capabilities}
            />

            <section className="editorial-document-header editorial-pte-card">
              <label className="editorial-field editorial-field--title">
                <span>{labels.title}</span>
                <AutoGrowTextField
                  value={draft.title}
                  rows={1}
                  maxRows={4}
                  singleLine
                  ariaLabel={labels.title}
                  placeholder={labels.title}
                  className="editorial-document-header__title-input"
                  disabled={isManualSaveLocked}
                  onChange={(value) => updateField('title', value)}
                />
              </label>

              <label className="editorial-field editorial-field--subtitle">
                <span>{labels.subtitle}</span>
                <AutoGrowTextField
                  value={draft.subtitle}
                  rows={2}
                  maxRows={8}
                  ariaLabel={labels.subtitle}
                  placeholder={labels.subtitle}
                  className="editorial-document-header__subtitle-input"
                  disabled={isManualSaveLocked}
                  onChange={(value) => updateField('subtitle', value)}
                />
              </label>
            </section>

            <section className="editorial-pte-card" aria-labelledby="editorial-pte-title">
              <div className="editorial-pte-card__header">
                <h2 id="editorial-pte-title">{labels.content}</h2>
              </div>

              <PortableTextEditable
                className="editorial-pte"
                renderAnnotation={renderAnnotation}
                renderDecorator={renderDecorator}
                renderListItem={renderListItem}
                renderStyle={renderStyle}
                readOnly={isManualSaveLocked}
                spellCheck
              />
            </section>
          </EditorProvider>

          {showReviewSection && (
            <section className="editorial-pte-card editorial-review-main-card" aria-labelledby="editorial-review-main-title">
              <div className="editorial-pte-card__header">
                <div>
                  <p className="editorial-kicker">{labels.inspectorReview}</p>
                  <h2 id="editorial-review-main-title">{labels.ratingSummary}</h2>
                </div>
              </div>

              <label className="editorial-field">
                <span>{labels.ratingSummary}</span>
                <textarea
                  value={draft.rating.summary}
                  rows={5}
                  disabled={isManualSaveLocked}
                  onChange={(event) => updateRating('summary', event.target.value)}
                />
              </label>

              <div className="editorial-review-main-card__lists">
                <ReviewStringListEditor
                  title={labels.pros}
                  values={draft.pros}
                  labels={labels}
                  disabled={isManualSaveLocked}
                  onChange={(values) => updateField('pros', values)}
                />
                <ReviewStringListEditor
                  title={labels.cons}
                  values={draft.cons}
                  labels={labels}
                  disabled={isManualSaveLocked}
                  onChange={(values) => updateField('cons', values)}
                />
              </div>
            </section>
          )}
        </main>
      </div>

      {isInspectorOpen && (
        <ArticleSettingsDrawer
          id={inspectorId}
          title={labels.sidebar}
          closeLabel={labels.closeSettings}
          onClose={() => setIsInspectorOpen(false)}
          disabled={isManualSaveLocked}
        >

          <details className="editorial-inspector-section" open>
            <summary>{labels.inspectorArticle}</summary>

            <label className="editorial-field">
              <span>{labels.type}</span>
              <select
                value={draft.type}
                onChange={(event) => requestTypeChange(event.target.value as ArticleType)}
              >
                {articleTypes.map((type) => (
                  <option value={type} key={type}>{type}</option>
                ))}
              </select>
            </label>

            <label className="editorial-field">
              <span>{labels.language}</span>
              <select
                value={draft.language}
                onChange={(event) => updateField('language', event.target.value as ArticleLanguage)}
              >
                {languages.map((language) => (
                  <option value={language} key={language}>{language.toUpperCase()}</option>
                ))}
              </select>
            </label>

            <label className="editorial-field">
              <span>{labels.aiTransparency}</span>
              <select
                value={draft.aiTransparency}
                onChange={(event) => updateField('aiTransparency', event.target.value as AiTransparency)}
              >
                <option value="none">{labels.aiTransparencyNone}</option>
                <option value="aiTranslation">{labels.aiTransparencyTranslation}</option>
                <option value="aiAssistedSections">{labels.aiTransparencySections}</option>
                <option value="legacyAiAssisted">{labels.aiTransparencyLegacy}</option>
              </select>
            </label>

            {draft.aiTransparency !== 'none' && (
              <label className="editorial-field">
                <span>{labels.aiTransparencyNote}</span>
                <textarea
                  value={draft.aiTransparencyNote}
                  rows={3}
                  maxLength={600}
                  onChange={(event) => updateField('aiTransparencyNote', event.target.value)}
                />
              </label>
            )}

            <label className="editorial-field">
              <span>{labels.slug}</span>
              <AutoGrowTextField
                value={draft.slug}
                rows={2}
                maxRows={4}
                singleLine
                newlineReplacement="remove"
                onChange={(value) => updateField('slug', value)}
              />
            </label>

            {capabilities.canChangeAuthor ? (
              <div
                className="editorial-field editorial-field--author"
                data-capability="change-author"
              >
                <span>{labels.author}</span>
                <AuthorPicker
                  label={labels.author}
                  value={draft.author}
                  labels={labels}
                  disabled={isManualSaveLocked || isAuthorChanging}
                  onChange={changeArticleAuthor}
                />
                {authorStatus && (
                  <p className="editorial-file-meta" data-tone={authorStatusTone || undefined}>
                    {authorStatus}
                  </p>
                )}
              </div>
            ) : (
              <div className="editorial-readonly-field">
                <span>{labels.author}</span>
                <p>{draft.author?.label || labels.authorMissing}</p>
                {draft.author?.slug && <code>{draft.author.slug}</code>}
              </div>
            )}
          </details>

          {capabilities.canPublish && (
            <details className="editorial-inspector-section" open>
              <summary>{labels.inspectorPublishing}</summary>

              <label className="editorial-field">
                <span>{labels.lastUpdated}</span>
                <input
                  type="datetime-local"
                  value={toDateTimeLocalInputValue(draft.lastUpdated)}
                  disabled={isManualSaveLocked}
                  onChange={(event) => updateField(
                    'lastUpdated',
                    fromDateTimeLocalInputValue(event.target.value)
                  )}
                />
                <p className="editorial-file-meta">{labels.lastUpdatedHelp}</p>
              </label>

              {(draft.lastUpdated || draft.promoteOnUpdate) && (
                <div className="editorial-field">
                  <div className="editorial-checkbox-list">
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.promoteOnUpdate}
                        disabled={isManualSaveLocked}
                        onChange={(event) => updateField('promoteOnUpdate', event.target.checked)}
                      />
                      <span>{labels.promoteOnUpdate}</span>
                    </label>
                  </div>
                  <p className="editorial-file-meta">{labels.promoteOnUpdateHelp}</p>
                </div>
              )}

              {(draft.type === 'news' || draft.featuredUntil) && (
                <label className="editorial-field">
                  <span>{labels.featuredUntil}</span>
                  <input
                    type="date"
                    value={draft.featuredUntil || ''}
                    disabled={isManualSaveLocked}
                    onChange={(event) => updateField('featuredUntil', event.target.value || null)}
                  />
                  <p className="editorial-file-meta">{labels.featuredUntilHelp}</p>
                </label>
              )}
            </details>
          )}

          {capabilities.canEditMonetization && (
            <details className="editorial-inspector-section" open>
              <summary>{labels.inspectorMonetization}</summary>

              <div className="editorial-field">
                <div className="editorial-checkbox-list">
                  <label>
                    <input
                      type="checkbox"
                      checked={monetization.isAffiliate}
                      disabled={isManualSaveLocked}
                      onChange={(event) => updateMonetization('isAffiliate', event.target.checked)}
                    />
                    <span>{labels.monetizationIsAffiliate}</span>
                  </label>
                </div>
                <p className="editorial-file-meta">{labels.monetizationIsAffiliateHelp}</p>
              </div>

              {monetization.isAffiliate && (
                <div className="editorial-inspector-subsection">
                  <div>
                    <h3>{labels.monetizationProducts}</h3>
                    <p className="editorial-file-meta">{labels.monetizationProductsHelp}</p>
                  </div>

                  {(monetization.products || []).map((product, productIndex) => (
                    <article
                      className="editorial-monetization-card"
                      key={product._key || `monetization-product-${productIndex}`}
                    >
                      <header className="editorial-monetization-card__header">
                        <h3>{labels.monetizationProductTitle} {productIndex + 1}</h3>

                        <div className="editorial-monetization-card__actions">
                          <button
                            type="button"
                            className="editorial-mini-button editorial-mini-button--subtle"
                            disabled={isManualSaveLocked || productIndex === 0}
                            onClick={() => moveMonetizationProduct(productIndex, 'up')}
                          >
                            {labels.monetizationMoveUp}
                          </button>

                          <button
                            type="button"
                            className="editorial-mini-button editorial-mini-button--subtle"
                            disabled={
                              isManualSaveLocked ||
                              productIndex >= (monetization.products || []).length - 1
                            }
                            onClick={() => moveMonetizationProduct(productIndex, 'down')}
                          >
                            {labels.monetizationMoveDown}
                          </button>

                          <button
                            type="button"
                            className="editorial-mini-button editorial-mini-button--danger"
                            disabled={isManualSaveLocked}
                            onClick={() => removeMonetizationProduct(productIndex)}
                          >
                            {labels.monetizationRemoveProduct}
                          </button>
                        </div>
                      </header>

                      <div className="editorial-monetization-card__body">
                        <label className="editorial-field">
                          <span>{labels.monetizationProductName}</span>
                          <input
                            value={product.name}
                            placeholder={labels.monetizationProductNamePlaceholder}
                            disabled={isManualSaveLocked}
                            onChange={(event) => updateMonetizationProduct(productIndex, 'name', event.target.value)}
                          />
                        </label>

                        <label className="editorial-field">
                          <span>{labels.monetizationProductType}</span>
                          <select
                            value={product.productType}
                            disabled={isManualSaveLocked}
                            onChange={(event) => updateMonetizationProduct(
                              productIndex,
                              'productType',
                              event.target.value as MonetizationProductType | ''
                            )}
                          >
                            <option value="">{labels.monetizationProductTypePlaceholder}</option>
                            {monetizationProductTypes.map((type) => (
                              <option value={type} key={type}>
                                {getMonetizationProductTypeLabel(type, labels)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="editorial-field">
                          <span>{labels.monetizationProductDescription}</span>
                          <textarea
                            value={product.description}
                            rows={3}
                            disabled={isManualSaveLocked}
                            onChange={(event) => updateMonetizationProduct(
                              productIndex,
                              'description',
                              event.target.value
                            )}
                          />
                        </label>
                      </div>

                      <section className="editorial-inspector-subsection editorial-inspector-subsection--nested">
                        <div className="editorial-monetization-card__header">
                          <h3>{labels.monetizationOffers}</h3>

                          <button
                            type="button"
                            className="editorial-mini-button editorial-mini-button--primary"
                            disabled={isManualSaveLocked}
                            onClick={() => addMonetizationOffer(productIndex)}
                          >
                            {labels.monetizationAddOffer}
                          </button>
                        </div>

                        {(product.offers || []).map((offer, offerIndex) => (
                          <div
                            className="editorial-monetization-offer"
                            key={offer._key || `monetization-offer-${productIndex}-${offerIndex}`}
                          >
                            <header className="editorial-monetization-card__header">
                              <h3>{labels.monetizationOfferTitle} {offerIndex + 1}</h3>

                              <div className="editorial-monetization-card__actions">
                                <button
                                  type="button"
                                  className="editorial-mini-button editorial-mini-button--subtle"
                                  disabled={isManualSaveLocked || offerIndex === 0}
                                  onClick={() => moveMonetizationOffer(productIndex, offerIndex, 'up')}
                                >
                                  {labels.monetizationMoveUp}
                                </button>

                                <button
                                  type="button"
                                  className="editorial-mini-button editorial-mini-button--subtle"
                                  disabled={isManualSaveLocked || offerIndex >= (product.offers || []).length - 1}
                                  onClick={() => moveMonetizationOffer(productIndex, offerIndex, 'down')}
                                >
                                  {labels.monetizationMoveDown}
                                </button>

                                <button
                                  type="button"
                                  className="editorial-mini-button editorial-mini-button--danger"
                                  disabled={isManualSaveLocked}
                                  onClick={() => removeMonetizationOffer(productIndex, offerIndex)}
                                >
                                  {labels.monetizationRemoveOffer}
                                </button>
                              </div>
                            </header>

                            <div className="editorial-monetization-offer__grid">
                              <label className="editorial-field">
                                <span>{labels.monetizationOfferLabel}</span>
                                <input
                                  value={offer.label}
                                  placeholder={labels.monetizationOfferLabelPlaceholder}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'label',
                                    event.target.value
                                  )}
                                />
                              </label>

                              <label className="editorial-field">
                                <span>{labels.monetizationRetailer}</span>
                                <input
                                  value={offer.retailer}
                                  placeholder={labels.monetizationRetailerPlaceholder}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'retailer',
                                    event.target.value
                                  )}
                                />
                              </label>

                              <label className="editorial-field">
                                <span>{labels.monetizationOfferUrl}</span>
                                <input
                                  type="url"
                                  value={offer.affiliateUrl}
                                  placeholder="https://…"
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'affiliateUrl',
                                    event.target.value
                                  )}
                                />
                                <p className="editorial-file-meta">{labels.monetizationOfferUrlHelp}</p>
                              </label>

                              <label className="editorial-field">
                                <span>{labels.monetizationOfferCta}</span>
                                <input
                                  value={offer.affiliateLabel}
                                  placeholder={labels.monetizationOfferCtaPlaceholder}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'affiliateLabel',
                                    event.target.value
                                  )}
                                />
                              </label>

                              <label className="editorial-field">
                                <span>{labels.monetizationOfferPriceLabel}</span>
                                <input
                                  value={offer.priceLabel}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'priceLabel',
                                    event.target.value
                                  )}
                                />
                              </label>
                            </div>

                            <div className="editorial-checkbox-list editorial-monetization-offer__toggles">
                              <label>
                                <input
                                  type="checkbox"
                                  checked={offer.isPrimary}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'isPrimary',
                                    event.target.checked
                                  )}
                                />
                                <span>{labels.monetizationOfferPrimary}</span>
                              </label>

                              <label>
                                <input
                                  type="checkbox"
                                  checked={offer.isActive}
                                  disabled={isManualSaveLocked}
                                  onChange={(event) => updateMonetizationOffer(
                                    productIndex,
                                    offerIndex,
                                    'isActive',
                                    event.target.checked
                                  )}
                                />
                                <span>{labels.monetizationOfferActive}</span>
                              </label>
                            </div>
                          </div>
                        ))}
                      </section>
                    </article>
                  ))}

                  <button
                    type="button"
                    className="editorial-mini-button editorial-mini-button--primary"
                    disabled={isManualSaveLocked}
                    onClick={addMonetizationProduct}
                  >
                    {labels.monetizationAddProduct}
                  </button>
                </div>
              )}
            </details>
          )}

          {capabilities.canEditWorkflow && (
            <details className="editorial-inspector-section" open>
              <summary>{labels.inspectorWorkflow}</summary>

              <div className="editorial-inspector-subsection">
                <div className="editorial-readonly-field">
                  <span>{labels.workflowStatus}</span>
                  <p>{getWorkflowStatusLabel(currentWorkflow.workflowStatus, labels)}</p>
                </div>

                {currentWorkflow.submittedAt && (
                  <div className="editorial-readonly-field">
                    <span>{labels.workflowSubmittedAt}</span>
                    <p>{formatWorkflowDate(currentWorkflow.submittedAt, lang)}</p>
                  </div>
                )}

                {currentWorkflow.reviewedAt && (
                  <div className="editorial-readonly-field">
                    <span>{labels.workflowReviewedAt}</span>
                    <p>{formatWorkflowDate(currentWorkflow.reviewedAt, lang)}</p>
                  </div>
                )}
              </div>
            </details>
          )}

          <details className="editorial-inspector-section" open ref={editorialCommentsSectionRef}>
            <summary>{labels.inspectorEditorialComments}</summary>

            {editorialCommentNavigationMessage && (
              <p className="editorial-file-meta">{editorialCommentNavigationMessage}</p>
            )}

            <EditorialCommentsReadOnly
              comments={editorialComments}
              isLoading={isEditorialCommentsLoading}
              error={editorialCommentsError}
              labels={labels}
              lang={lang}
              replyParentId={editorialCommentReplyParentId}
              replyValue={editorialCommentReplyDraft}
              isReplySaving={isEditorialCommentReplySaving}
              replyError={editorialCommentReplyError}
              resolvingCommentId={resolvingEditorialCommentId}
              highlightedCommentId={highlightedEditorialCommentId}
              resolveError={editorialCommentResolveError}
              onReplyOpen={openEditorialCommentReplyComposer}
              onReplyCancel={cancelEditorialCommentReplyComposer}
              onReplyChange={(value) => {
                setEditorialCommentReplyDraft(value);
                setEditorialCommentReplyError('');
              }}
              onReplySubmit={submitEditorialCommentReply}
              onResolve={resolveEditorialComment}
            />

            <EditorialCommentComposer
              isOpen={isEditorialCommentComposerOpen}
              value={editorialCommentDraft}
              isSaving={isEditorialCommentSaving}
              error={editorialCommentComposerError}
              labels={labels}
              onOpen={openEditorialCommentComposer}
              onCancel={cancelEditorialCommentComposer}
              onChange={(value) => {
                setEditorialCommentDraft(value);
                setEditorialCommentComposerError('');
              }}
              onSubmit={submitEditorialComment}
            />
          </details>

          <details className="editorial-inspector-section" open>
            <summary>{labels.inspectorSeo}</summary>

            <label className="editorial-field">
              <span>{labels.cardExcerpt}</span>
              <textarea
                value={draft.cardExcerpt}
                rows={4}
                onChange={(event) => updateField('cardExcerpt', event.target.value)}
              />
              <CharacterCounter
                value={draft.cardExcerpt}
                max={220}
                warning={labels.cardExcerptWarning}
              />
            </label>

            <label className="editorial-field">
              <span>{labels.excerpt}</span>
              <textarea
                value={draft.excerpt}
                rows={4}
                onChange={(event) => updateField('excerpt', event.target.value)}
              />
              <CharacterCounter
                value={draft.excerpt}
                max={160}
                warning={labels.excerptWarning}
              />
            </label>

            <label className="editorial-field">
              <span>{labels.seoTitle}</span>
              <AutoGrowTextField
                value={draft.seoTitle}
                rows={2}
                maxRows={4}
                singleLine
                onChange={(value) => updateField('seoTitle', value)}
              />
              <p className="editorial-character-count">{labels.seoTitleHint}</p>
            </label>
          </details>

          <details className="editorial-inspector-section" open>
            <summary>{labels.inspectorRelations}</summary>

            <div className="editorial-inspector-subsection">
              <h3>{labels.classificationSection}</h3>

              <label className="editorial-field">
                <span>{labels.categories}</span>
                <RelationPicker
                  label={labels.categories}
                  kind="categories"
                  values={draft.categories}
                  onChange={(values) => updateRelationField('categories', values)}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
              </label>

              <label className="editorial-field">
                <span>{labels.editorialSeries}</span>
                <RelationPicker
                  label={labels.editorialSeries}
                  kind="editorialSeries"
                  values={draft.editorialSeries}
                  onChange={(values) => updateRelationField('editorialSeries', values)}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
              </label>

              {showSeriesFields && (
                <>
                  <label className="editorial-field">
                    <span>{labels.seriesOrder}</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={draft.seriesOrder ?? ''}
                      onChange={(event) => updateField('seriesOrder', parseOptionalNumber(event.target.value))}
                    />
                  </label>
                  <label className="editorial-field">
                    <span>{labels.seriesLabel}</span>
                    <input
                      value={draft.seriesLabel}
                      onChange={(event) => updateField('seriesLabel', event.target.value)}
                    />
                  </label>
                </>
              )}
            </div>

            <div className="editorial-inspector-subsection">
              <h3>{labels.relationsSection}</h3>

              <label className="editorial-field">
                <span>{labels.relatedArticles}</span>
                <RelationPicker
                  label={labels.relatedArticles}
                  kind="relatedArticles"
                  values={draft.relatedArticles}
                  onChange={(values) => updateRelationField('relatedArticles', values)}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
              </label>

              <label className="editorial-field">
                <span>{labels.platforms}</span>
                <RelationPicker
                  label={labels.platforms}
                  kind="platforms"
                  values={draft.platforms}
                  onChange={(values) => updateRelationField('platforms', values)}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
                {['review', 'hardware', 'guide'].includes(draft.type) && draft.platforms.length === 0 && (
                  <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                    {labels.platformsRecommended}
                  </p>
                )}
              </label>

              <label className="editorial-field">
                <span>{labels.creators}</span>
                <RelationPicker
                  label={labels.creators}
                  kind="creators"
                  values={draft.creators}
                  onChange={(values) => updateRelationField('creators', values)}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
                {draft.type === 'interview' && draft.creators.length === 0 && (
                  <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                    {labels.creatorsRecommended}
                  </p>
                )}
              </label>

              <label className="editorial-field">
                <span>{labels.translationOf}</span>
                <RelationPicker
                  label={labels.translationOf}
                  kind="translationOf"
                  values={draft.translationOf ? [draft.translationOf] : []}
                  onChange={updateTranslationOf}
                  language={draft.language}
                  currentArticleId={getRootArticleId(draft._id)}
                  multiple={false}
                  labels={labels}
                  disabled={isManualSaveLocked}
                />
              </label>

              {showHardwareRelations && (
                <label className="editorial-field">
                  <span>{labels.manufacturer}</span>
                  <RelationPicker
                    label={labels.manufacturer}
                    kind="manufacturer"
                    values={draft.manufacturer}
                    onChange={(values) => updateRelationField('manufacturer', values)}
                    language={draft.language}
                    currentArticleId={getRootArticleId(draft._id)}
                    labels={labels}
                    disabled={isManualSaveLocked}
                  />
                  {draft.type === 'hardware' && draft.manufacturer.length === 0 && (
                    <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                      {labels.manufacturerRecommended}
                    </p>
                  )}
                </label>
              )}

              {showReviewRelations && (
                <div className="editorial-inspector-subsection editorial-inspector-subsection--nested">
                  <h3>{labels.inspectorReview}</h3>

                  <label className="editorial-field">
                    <span>{labels.genres}</span>
                    <RelationPicker
                      label={labels.genres}
                      kind="genres"
                      values={draft.genres}
                      onChange={(values) => updateRelationField('genres', values)}
                      language={draft.language}
                      currentArticleId={getRootArticleId(draft._id)}
                      labels={labels}
                      disabled={isManualSaveLocked}
                    />
                  </label>

                  <label className="editorial-field">
                    <span>{labels.developers}</span>
                    <RelationPicker
                      label={labels.developers}
                      kind="developers"
                      values={draft.developers}
                      onChange={(values) => updateRelationField('developers', values)}
                      language={draft.language}
                      currentArticleId={getRootArticleId(draft._id)}
                      labels={labels}
                      disabled={isManualSaveLocked}
                    />
                    {draft.type === 'review' && draft.developers.length === 0 && (
                      <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                        {labels.developersRecommended}
                      </p>
                    )}
                  </label>

                  <label className="editorial-field">
                    <span>{labels.publishers}</span>
                    <RelationPicker
                      label={labels.publishers}
                      kind="publishers"
                      values={draft.publishers}
                      onChange={(values) => updateRelationField('publishers', values)}
                      language={draft.language}
                      currentArticleId={getRootArticleId(draft._id)}
                      labels={labels}
                      disabled={isManualSaveLocked}
                    />
                    {draft.type === 'review' && draft.publishers.length === 0 && (
                      <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                        {labels.publishersRecommended}
                      </p>
                    )}
                  </label>

                  <label className="editorial-field">
                    <span>{labels.modes}</span>
                    <RelationPicker
                      label={labels.modes}
                      kind="modes"
                      values={draft.modes}
                      onChange={(values) => updateRelationField('modes', values)}
                      language={draft.language}
                      currentArticleId={getRootArticleId(draft._id)}
                      labels={labels}
                      disabled={isManualSaveLocked}
                    />
                  </label>

                  <label className="editorial-field">
                    <span>{labels.gameSeries}</span>
                    <RelationPicker
                      label={labels.gameSeries}
                      kind="series"
                      values={draft.series}
                      onChange={(values) => updateRelationField('series', values)}
                      language={draft.language}
                      currentArticleId={getRootArticleId(draft._id)}
                      labels={labels}
                      disabled={isManualSaveLocked}
                    />
                  </label>
                </div>
              )}
            </div>
          </details>

          <details className="editorial-inspector-section" open>
            <summary>{labels.inspectorFeaturedImage}</summary>

            <div className="editorial-featured-image-control">
              {selectedFeaturedFile && (
                <div className="editorial-local-preview editorial-local-preview--featured">
                  <span>{labels.featuredImageNewPreview}</span>
                  <div className="editorial-local-preview__frame editorial-local-preview__frame--featured">
                    <img src={selectedFeaturedFile.previewUrl} alt="" aria-hidden="true" />
                  </div>
                  {selectedFeaturedFileMetadata && (
                    <p className="editorial-file-meta">{selectedFeaturedFileMetadata}</p>
                  )}
                </div>
              )}

              {(!selectedFeaturedFile && hasFeaturedImage) && (
                <div className="editorial-current-media editorial-current-media--featured">
                  <span>{labels.featuredImageCurrent}</span>
                  <div className="editorial-current-media__frame editorial-current-media__frame--featured">
                    <img
                      src={featuredImageAsset?.url || ''}
                      alt={featuredImageAlt || labels.inspectorFeaturedImage}
                    />
                  </div>
                  <p className="editorial-file-meta">
                    {getAssetMetadataLabel(featuredImageAsset, labels)}
                  </p>
                </div>
              )}

              {(hasFeaturedImage || selectedFeaturedFile) && (
                <label className="editorial-field">
                  <span>{labels.featuredImageAlt}</span>
                  <AutoGrowTextField
                    value={featuredImageAlt}
                    maxLength={120}
                    rows={2}
                    maxRows={4}
                    singleLine
                    onChange={updateFeaturedImageAlt}
                  />
                  <CharacterCounter
                    value={featuredImageAlt}
                    max={120}
                    warning={labels.cardExcerptWarning}
                  />
                  {hasFeaturedImage && !featuredImageAlt.trim() && (
                    <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                      {labels.featuredImageAltWarning}
                    </p>
                  )}
                </label>
              )}

              {selectedFeaturedFile && featuredImageStatus && (
                <p
                  className="editorial-message"
                  data-tone={featuredImageStatusTone || undefined}
                  aria-live="polite"
                >
                  {featuredImageStatus}
                </p>
              )}

              <div className="editorial-featured-image-control__actions">
                {!selectedFeaturedFile && (
                  <>
                    <label
                      className="editorial-dropzone editorial-dropzone--compact"
                      data-drag-active={isFeaturedImageDragActive ? 'true' : 'false'}
                      onDragOver={(event) => {
                        event.preventDefault();
                        if (isManualSaveLocked) return;
                        setIsFeaturedImageDragActive(true);
                      }}
                      onDragLeave={() => setIsFeaturedImageDragActive(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setIsFeaturedImageDragActive(false);
                        if (isManualSaveLocked) return;
                        selectFeaturedFile(event.dataTransfer.files?.[0]);
                      }}
                    >
                      <span>
                        {hasFeaturedImage ? labels.featuredImageReplace : labels.featuredImageChooseFile}
                      </span>
                      <small>{labels.featuredImageDropFile}</small>
                      <input
                        key={selectedFeaturedFile?.previewUrl || 'featured-image-input'}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={isManualSaveLocked}
                        onChange={(event) => selectFeaturedFile(event.target.files?.[0])}
                      />
                    </label>

                    <p className="editorial-file-meta">{labels.featuredImageFormats}</p>
                  </>
                )}

                <div className="editorial-featured-image-control__buttons">
                  {selectedFeaturedFile && (
                    <button
                      type="button"
                      className="editorial-mini-button"
                      onClick={clearSelectedFeaturedFile}
                      disabled={isManualSaveLocked || isFeaturedImageUploading || isFeaturedImageRemoving}
                    >
                      {labels.featuredImageCancelSelection}
                    </button>
                  )}

                  {hasFeaturedImage && !selectedFeaturedFile && (
                    <button
                      type="button"
                      className="editorial-mini-button editorial-mini-button--danger"
                      onClick={removeFeaturedImage}
                      disabled={isManualSaveLocked || isFeaturedImageUploading || isFeaturedImageRemoving}
                    >
                      {isFeaturedImageRemoving ? labels.featuredImageRemoving : labels.featuredImageRemove}
                    </button>
                  )}
                </div>

                {!selectedFeaturedFile && featuredImageStatus && (
                  <p
                    className="editorial-message"
                    data-tone={featuredImageStatusTone || undefined}
                    aria-live="polite"
                  >
                    {featuredImageStatus}
                  </p>
                )}
              </div>
            </div>
          </details>

          {showReviewSection && (
            <details className="editorial-inspector-section" open>
              <summary>{labels.inspectorReview}</summary>

              <div className="editorial-inspector-subsection">
                <h3>{labels.gameData}</h3>
                {draft.type === 'review' && (
                  <div className="editorial-field">
                    <span>{labels.inspectorGameCover}</span>
                    <div className="editorial-featured-image-control">
                      {selectedGameCoverFile && (
                        <div className="editorial-local-preview editorial-local-preview--featured">
                          <span>{labels.gameCoverNewPreview}</span>
                          <div className="editorial-local-preview__frame editorial-local-preview__frame--featured">
                            <img src={selectedGameCoverFile.previewUrl} alt="" aria-hidden="true" />
                          </div>
                          {selectedGameCoverFileMetadata && (
                            <p className="editorial-file-meta">{selectedGameCoverFileMetadata}</p>
                          )}
                        </div>
                      )}

                      {(!selectedGameCoverFile && hasGameCover) && (
                        <div className="editorial-current-media editorial-current-media--featured">
                          <span>{labels.gameCoverCurrent}</span>
                          <div className="editorial-current-media__frame editorial-current-media__frame--featured">
                            <img
                              src={gameCoverAsset?.url || ''}
                              alt={gameCoverAlt || labels.inspectorGameCover}
                            />
                          </div>
                          <p className="editorial-file-meta">
                            {getAssetMetadataLabel(gameCoverAsset, labels)}
                          </p>
                        </div>
                      )}

                      {(!selectedGameCoverFile && !hasGameCover) && (
                        <p className="editorial-file-meta">{labels.gameCoverEmpty}</p>
                      )}

                      {(hasGameCover || selectedGameCoverFile) && (
                        <label className="editorial-field">
                          <span>{labels.gameCoverAlt}</span>
                          <AutoGrowTextField
                            value={gameCoverAlt}
                            maxLength={120}
                            rows={2}
                            maxRows={4}
                            singleLine
                            onChange={updateGameCoverAlt}
                          />
                          <CharacterCounter
                            value={gameCoverAlt}
                            max={120}
                            warning={labels.cardExcerptWarning}
                          />
                          {hasGameCover && !gameCoverAlt.trim() && (
                            <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                              {labels.gameCoverAltWarning}
                            </p>
                          )}
                        </label>
                      )}

                      {selectedGameCoverFile && gameCoverStatus && (
                        <p
                          className="editorial-message"
                          data-tone={gameCoverStatusTone || undefined}
                          aria-live="polite"
                        >
                          {gameCoverStatus}
                        </p>
                      )}

                      <div className="editorial-featured-image-control__actions">
                        {!selectedGameCoverFile && (
                          <>
                            <label
                              className="editorial-dropzone editorial-dropzone--compact"
                              data-drag-active={isGameCoverDragActive ? 'true' : 'false'}
                              onDragOver={(event) => {
                                event.preventDefault();
                                if (isManualSaveLocked) return;
                                setIsGameCoverDragActive(true);
                              }}
                              onDragLeave={() => setIsGameCoverDragActive(false)}
                              onDrop={(event) => {
                                event.preventDefault();
                                setIsGameCoverDragActive(false);
                                if (isManualSaveLocked) return;
                                selectGameCoverFile(event.dataTransfer.files?.[0]);
                              }}
                            >
                              <span>
                                {hasGameCover ? labels.gameCoverReplace : labels.gameCoverChooseFile}
                              </span>
                              <small>{labels.gameCoverDropFile}</small>
                              <input
                                key={selectedGameCoverFile?.previewUrl || 'game-cover-input'}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                disabled={isManualSaveLocked}
                                onChange={(event) => selectGameCoverFile(event.target.files?.[0])}
                              />
                            </label>

                            <p className="editorial-file-meta">{labels.gameCoverFormats}</p>
                          </>
                        )}

                        <div className="editorial-featured-image-control__buttons">
                          {selectedGameCoverFile && (
                            <button
                              type="button"
                              className="editorial-mini-button"
                              onClick={clearSelectedGameCoverFile}
                              disabled={isManualSaveLocked || isGameCoverUploading || isGameCoverRemoving}
                            >
                              {labels.gameCoverCancelSelection}
                            </button>
                          )}

                          {hasGameCover && !selectedGameCoverFile && (
                            <button
                              type="button"
                              className="editorial-mini-button editorial-mini-button--danger"
                              onClick={removeGameCover}
                              disabled={isManualSaveLocked || isGameCoverUploading || isGameCoverRemoving}
                            >
                              {isGameCoverRemoving ? labels.gameCoverRemoving : labels.gameCoverRemove}
                            </button>
                          )}
                        </div>

                        {!selectedGameCoverFile && gameCoverStatus && (
                          <p
                            className="editorial-message"
                            data-tone={gameCoverStatusTone || undefined}
                            aria-live="polite"
                          >
                            {gameCoverStatus}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <label className="editorial-field">
                  <span>{labels.releaseYear}</span>
                  <select
                    value={draft.gameInfo.releaseYear ?? ''}
                    onChange={(event) => updateGameInfo('releaseYear', parseOptionalNumber(event.target.value))}
                  >
                    <option value="">—</option>
                    {releaseYearSelectValues.map((year) => (
                      <option value={year} key={year}>{year}</option>
                    ))}
                  </select>
                </label>

                <div className="editorial-field">
                  <span>{labels.mediaFormat}</span>
                  <MultiSelect
                    label={labels.mediaFormat}
                    placeholder={labels.multiSelectPlaceholder}
                    values={draft.gameInfo.mediaFormat}
                    options={mediaFormatSelectOptions}
                    removeLabel={labels.multiSelectRemoveValue}
                    disabled={isManualSaveLocked}
                    onChange={(values) => updateGameInfo('mediaFormat', values)}
                  />
                </div>
              </div>

              <div className="editorial-inspector-subsection">
                <h3>{labels.ratingSection}</h3>
                <div className="editorial-rating-grid">
                  {ratingFields.map((field) => (
                    <label className="editorial-field" key={field}>
                      <span>{getRatingLabel(field, labels)}</span>
                      <select
                        value={draft.rating[field] ?? ''}
                        onChange={(event) => updateRating(field, parseOptionalNumber(event.target.value))}
                      >
                        <option value="">—</option>
                        {ratingSelectValues.map((rating) => (
                          <option value={rating} key={rating}>
                            {lang === 'it' ? String(rating).replace('.', ',') : rating}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {isReviewEditoriallyActive && draft.rating.overall === null && (
                  <p className="editorial-file-advice editorial-file-advice--subtle-warning">
                    {labels.overallWarning}
                  </p>
                )}
              </div>

            </details>
          )}
        </ArticleSettingsDrawer>
      )}

      {isExitModalOpen && (
        <ExitConfirmationModal
          labels={labels}
          isSaving={isSaving}
          onSaveAndClose={saveAndExit}
          onDiscard={discardAndExit}
          onCancel={cancelExit}
        />
      )}

      {typeChangeRequest && (
        <TypeChangeConfirmationModal
          labels={labels}
          cleanupItems={typeChangeRequest.cleanupItems}
          onConfirm={confirmTypeChange}
          onCancel={() => setTypeChangeRequest(null)}
        />
      )}
    </div>
  );
}
