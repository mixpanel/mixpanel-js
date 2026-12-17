import type { RulesLogic } from 'json-logic-js';

export type Persistence = "cookie" | "localStorage";

export type ApiPayloadFormat = "base64" | "json";

export type PushItem = Array<string | Dict | ((this: Mixpanel) => void)>;

export type Query = string | Element | Element[];

export type RemoteSettingType = "disabled" | "fallback" | "strict";

/**
 * What the SDK does before the visitor decides. "no_consent_required" tracks until
 * opt_out_tracking(). Until opt_in_tracking(), "require_consent" stores and sends nothing, and
 * "exempt" (CNIL's audience-measurement exemption) stores nothing and sends only anonymous page
 * views, clicks, scrolls and page exits. With either, opt_out_tracking_persistence_type and
 * opt_out_persistence_by_default are ignored, and opt_out_tracking_cookie_prefix still names the
 * stored flag. Unset means "no_consent_required"; opt_out_tracking_by_default applies only then.
 */
export type ConsentMode = "no_consent_required" | "require_consent" | "exempt" | null;


export interface EventTriggerProps {
    percentage: number;
    property_filters?: RulesLogic;
}

export interface RecordingEventTriggers {
    [eventName: string]: EventTriggerProps;
}

export interface Dict {
  [key: string]: any;
}

export interface RequestOptions {
  transport?: "xhr" | "sendBeacon" | undefined;
  send_immediately?: boolean | undefined;
}

export interface XhrHeadersDef {
  [header: string]: any;
}

export interface HasOptedInOutOptions {
  persistence_type: Persistence;
  cookie_prefix: string;
}

export interface ClearOptOutInOutOptions extends HasOptedInOutOptions {
  cookie_expiration: number;
  cross_subdomain_cookie: boolean;
  secure_cookie: boolean;
}

export interface InTrackingOptions extends ClearOptOutInOutOptions {
  track: () => void;
  track_event_name: string;
  track_properties: Dict;
}

export interface OutTrackingOptions extends ClearOptOutInOutOptions {
  delete_user: boolean;
}

export type RageClickConfig =
  | boolean
  | {
      /** Distance threshold in pixels for clicks to be considered within the same area (default: 30) */
      threshold_px?: number;
      /** Time window in milliseconds for clicks to be considered rapid (default: 1000) */
      timeout_ms?: number;
      /** Number of clicks required to trigger a rage click event (default: 3) */
      click_count?: number;
      /** Whether to only track rage clicks on interactive elements like buttons, links, inputs (default: false) */
      interactive_elements_only?: boolean;
    };

export type DeadClickConfig =
  | boolean
  | {
      /** Time in milliseconds to wait after a click before qualifying it as dead (default: 500) */
      timeout_ms?: number;
    };

export interface RegisterOptions {
  persistent: boolean;
}

export type TrackPageView =
  | boolean
  | "url-with-path"
  | "url-with-path-and-query-string"
  | "full-url";

export interface AutocaptureConfig {
  /**
   * When set to `true`, Mixpanel will track element clicks. It will not track textContent unless `capture_text_content` is also set to `true`.
   * @default true
   */
  click?: boolean;
  /**
   * When set to `true`, Mixpanel will track when an input is provided. It will not capture input content.
   * @default true
   */
  input?: boolean;
  /**
   * When set, Mixpanel will collect pageviews when some components of the URL change — including UTM parameters.
   * @default 'full-url'
   */
  pageview?: TrackPageView;
  /**
   * When set to `true`, Mixpanel will track rage clicks (multiple clicks in a short time on the same element).
   * Can also be configured as an object to customize rage click detection parameters.
   * @default true
   */
  rage_click?: RageClickConfig;
  /**
   * When set to `true`, Mixpanel will track dead clicks (clicks that produce no response).
   * Can also be configured as an object to customize dead click detection parameters.
   * @default true
   */
  dead_click?: DeadClickConfig;
  /**
   * When set, Mixpanel will collect page scrolls at specified scroll intervals.
   * @default true
   */
  scroll?: boolean;
  /**
   * When set to `true`, Mixpanel will track form submissions (but not submission content).
   * @default true
   */
  submit?: boolean;
  /**
   * When set to `true`, Mixpanel will capture the textContent of any element.
   * @default false
   */
  capture_text_content?: boolean;
  /** Enables specification of additional attributes to track. */
  capture_extra_attrs?: string[];
  /**
   * Establishes the scroll depth intervals which trigger `Page Scroll` event.
   * @default [25, 50, 75, 100]
   */
  scroll_depth_percent_checkpoints?: number[];
  /**
   * When set to true, overrides `scroll_depth_percentage_checkpoints` and captures all scroll events.
   * @default false
   */
  scroll_capture_all?: boolean;
  /** Opts out specific pages from Autocapture. */
  block_url_regexes?: RegExp[];
  /** Opts in specific pages to Autocapture. */
  allow_url_regexes?: RegExp[];
  /** Opts out specific classes from Autocapture. */
  block_selectors?: string[];
  /** Opts in specific classes to Autocapture. */
  allow_selectors?: string[];
  /** Opts out specific attributes from Autocapture. */
  block_attrs?: string[];
  /**
   * A user-provided function that determines whether a specific element should be
   * tracked via Autocapture or not. The function receives the element as its first
   * argument, and the DOM event as its second argument, and should return `true` if
   * the element should be tracked (otherwise the element will NOT be tracked).
   */
  allow_element_callback?: (element: Element, event: Event) => boolean;
  /**
   * A user-provided function that determines whether a specific element should be
   * blocked from tracking via Autocapture or not. The function receives the element
   * as its first argument, and the DOM event as its second argument, and should
   * return `true` if the element should be blocked.
   */
  block_element_callback?: (element: Element, event: Event) => boolean;
}

/**
 * Network-only variant lookup - no persistence. Default behavior.
 */
export interface NetworkOnlyFlagsPolicy {
  variantLookupPolicy: "networkOnly";
}

/**
 * Network-first variant lookup - prioritizes freshness.
 * Attempts network fetch first, falls back to persisted variants on failure.
 */
export interface NetworkFirstFlagsPolicy {
  variantLookupPolicy: "networkFirst";
  /**
   * Time-to-live in milliseconds. Persisted variants older than this are discarded.
   * Defaults to 24 hours.
   */
  persistenceTtlMs?: number;
}

/**
 * Serves persisted variants immediately while a network fetch runs in the background.
 * Once the fetch succeeds, its result replaces the cached variants for the rest of the session.
 */
export interface PersistenceUntilNetworkSuccessFlagsPolicy {
  variantLookupPolicy: "persistenceUntilNetworkSuccess";
  /**
   * Time-to-live in milliseconds. Persisted variants older than this are discarded.
   * Defaults to 24 hours.
   */
  persistenceTtlMs?: number;
}

export type FlagsPersistencePolicy =
  | NetworkOnlyFlagsPolicy
  | NetworkFirstFlagsPolicy
  | PersistenceUntilNetworkSuccessFlagsPolicy;

export interface FlagsConfig {
  context?: Dict;
  persistence?: FlagsPersistencePolicy;
}

export interface BeforeSendHookPayload {
  event: string;
  properties: Record<string, any>;
}

export interface Config {
  api_host: string;
  api_routes: {
    track?: string;
    engage?: string;
    groups?: string;
    record?: string;
    flags?: string;
  };
  api_method: string;
  api_transport: string;
  app_host: string;
  api_payload_format: ApiPayloadFormat;
  autotrack: boolean;
  batch_autostart: boolean;
  batch_requests: boolean;
  cdn: string;
  cookie_domain: string;
  cross_site_cookie: boolean;
  cross_subdomain_cookie: boolean;
  error_reporter: (msg: string, err?: Error) => void;
  flags: boolean | FlagsConfig;
  persistence: Persistence;
  persistence_name: string;
  cookie_name: string;
  loaded: (mixpanel: Mixpanel) => void;
  store_google: boolean;
  stop_utm_persistence: boolean;
  save_referrer: boolean;
  test: boolean;
  verbose: boolean;
  /**
   * Enables no-code visual experiments: the SDK replays a matched variant's
   * visual changes (scoped to the authored page) and exposes the
   * `mixpanel.experiments` namespace the Mixpanel extension drives during
   * authoring.
   * Production variants and shared preview links also require `flags: true`
   * (or a flags configuration object) to enable fetching. With flags disabled,
   * the local authoring API remains available without fetching variants.
   * @example
   * mixpanel.init('YOUR_TOKEN', { flags: true, visual_experiments: true });
   * @default false
   */
  visual_experiments: boolean;
  /**
   * Failsafe timeout (ms) for the visual-experiments anti-flicker: the maximum
   * time page content stays hidden while a matched variant loads before it is
   * revealed automatically. Only has effect when `visual_experiments` is enabled.
   * @default 2000
   */
  visual_experiments_hide_timeout_ms: number;
  img: boolean;
  /**
   * @default false
   * @see https://github.com/mixpanel/mixpanel-js/blob/master/doc/readme.io/javascript-full-api-reference.md#mixpanelset_config
   */
  debug: boolean;
  track_links_timeout: number;
  track_pageview: TrackPageView;
  autocapture: boolean | AutocaptureConfig;
  skip_first_touch_marketing: boolean;
  cookie_expiration: number;
  upgrade: boolean;
  disable_persistence: boolean;
  disable_cookie: boolean;
  disable_notifications: boolean;
  secure_cookie: boolean;
  ip: boolean;
  property_blacklist: string[];
  xhr_headers: XhrHeadersDef;
  opt_out_tracking_by_default: boolean;
  opt_out_persistence_by_default: boolean;
  opt_out_tracking_persistence_type: Persistence;
  opt_out_tracking_cookie_prefix: string;
  consent_mode: ConsentMode;
  inapp_protocol: string;
  inapp_link_new_window: boolean;
  ignore_dnt: boolean;
  batch_size: number;
  batch_flush_interval_ms: number;
  batch_request_timeout_ms: number;
  recorder_src: string;
  record_block_class: string | RegExp;
  record_block_selector: string;
  record_console: boolean;
  record_network: boolean;
  record_network_options: NetworkRecordOptions;
  record_collect_fonts: boolean;
  record_idle_timeout_ms: number;
  record_inline_images: boolean;
  record_mask_text_class: string | RegExp;
  record_mask_text_selector: string | string[];
  record_unmask_text_selector: string | string[];
  record_mask_all_text: boolean;
  record_mask_input_selector: string | string[];
  record_unmask_input_selector: string | string[];
  record_mask_all_inputs: boolean;
  record_min_ms: number;
  record_max_ms: number;
  record_allowed_iframe_origins: string[];
  record_canvas: boolean;
  recording_event_triggers: RecordingEventTriggers;
  record_heatmap_data: boolean;
  remote_settings_mode: RemoteSettingType;
  record_sessions_percent: number;
  hooks: {
    before_identify?: (new_distinct_id: string) => string | null;
    before_register?: (
      props: Dict,
      days_or_options?: number | Partial<RegisterOptions>
    ) => Dict | Array<Dict | number | Partial<RegisterOptions>> | null;
    before_register_once?: (
      props: Dict,
      default_value?: any,
      days_or_options?: number | Partial<RegisterOptions>
    ) => Dict | Array<any | Dict | number | Partial<RegisterOptions>> | null;
    before_send_events?: (
      event: BeforeSendHookPayload
    ) => BeforeSendHookPayload | null;
    before_track?: (
      event_name: string,
      properties: Dict
    ) => string | Array<string | Dict> | null;
    before_unregister?: (
      property: string,
      options?: Partial<RegisterOptions>
    ) => string | Partial<RegisterOptions> | null;
    on_track?: (
      event_name: string,
      properties: Dict
    ) => string | Array<string | Dict> | null;
  };
}


export type VerboseResponse =
  | {
      status: 1;
      error: null;
    }
  | {
      status: 0;
      error: string;
    };

export type NormalResponse = 1 | 0;

export type Response = VerboseResponse | NormalResponse;

export type Callback = (response: Response) => void;

/** @hidden */
export interface People {
  set(prop: string, to: any, callback?: Callback): void;
  set(prop: Dict, callback?: Callback): void;
  set_once(prop: string, to: any, callback?: Callback): void;
  set_once(prop: Dict, callback?: Callback): void;
  unset(prop: string[] | string, callback?: Callback): void;
  increment(prop: string | Dict, callback?: Callback): void;
  increment(prop: string, by: number, callback?: Callback): void;
  remove(prop: string, value: any, callback?: Callback): void;
  remove(prop: Dict, callback?: Callback): void;
  append(prop: string, value: any, callback?: Callback): void;
  append(prop: Dict, callback?: Callback): void;
  union(prop: string, value: any, callback?: Callback): void;
  union(prop: Dict, callback?: Callback): void;
  track_charge(
    amount: number,
    propertiesOrCallback?: Dict | Callback,
    callback?: Callback
  ): void;
  clear_charges(callback?: Callback): void;
  delete_user(): void;
}

/** @hidden */
export interface Group {
  remove(list_name: string, value: string, callback?: Callback): Group;
  set<Prop extends string | Dict>(
    prop: Prop,
    to?: Prop extends string ? string : undefined,
    callback?: Callback
  ): Group;
  set_once<Prop extends string | Dict>(
    prop: Prop,
    to?: Prop extends string ? string : undefined,
    callback?: Callback
  ): Group;
  union(
    list_name: string,
    values: Array<string | number>,
    callback?: Callback
  ): Group;
  unset(prop: string, callback?: Callback): void;
}

/**
 * Where a variant came from. Coarse-grained — see {@link FlagsFallbackReason}
 * for the specific reason behind a fallback.
 */
export type FlagsVariantSource = 'network' | 'persistence' | 'fallback';

/**
 * Why the SDK returned the developer fallback. Only meaningful when
 * `variant_source === 'fallback'`. Matches the constant set used by
 * mixpanel-php so the OpenFeature wrapper can map each reason to the
 * spec-correct error code.
 */
export type FlagsFallbackReason =
  | 'FLAG_NOT_FOUND'
  | 'NOT_READY'
  | 'BACKEND_ERROR';

export interface FlagsVariant {
  key: string;
  value: any;
  experiment_id?: string;
  is_experiment_active?: boolean;
  is_qa_tester?: boolean;
  /** Shared preview; excluded from exposure tracking and persisted assignments. */
  is_preview?: boolean;
  variant_source?: FlagsVariantSource;
  /** Undefined on success; set when `variant_source === 'fallback'`. */
  fallback_reason?: FlagsFallbackReason;
  persisted_at_in_ms?: number;
}

export interface FlagsUpdateContextOptions {
  replace?: boolean;
}

/**
 * Per-call options for `get_variant_sync`. Used by the Mixpanel OpenFeature
 * provider to tag the `$experiment_started` exposure with
 * `$openfeature_provider: true`.
 */
export interface FlagsGetVariantOptions {
  openfeature_provider?: boolean;
}

export interface FlagsManager {
  are_flags_ready(): boolean;
  load_flags(): Promise<void>;
  get_variant(
    featureName: string,
    fallback: FlagsVariant
  ): Promise<FlagsVariant>;
  get_variant_sync(
    featureName: string,
    fallback: FlagsVariant,
    options?: FlagsGetVariantOptions
  ): FlagsVariant;
  get_variant_value(featureName: string, fallbackValue: any): Promise<any>;
  get_variant_value_sync(featureName: string, fallbackValue: any): any;
  get_all_variants(): Promise<Map<string, FlagsVariant>>;
  get_all_variants_sync(): Map<string, FlagsVariant>;
  is_enabled(featureName: string, fallbackValue?: boolean): Promise<boolean>;
  is_enabled_sync(featureName: string, fallbackValue?: boolean): boolean;
  update_context(
    context: Dict,
    options?: FlagsUpdateContextOptions
  ): Promise<void>;
  when_ready(): Promise<void>;
}

/**
 * A single visual-experiment mutation. Text edits use `setText`, which sets
 * textContent; there is no innerHTML mutation.
 */
export type VisualChangeMutation =
  | { type: "setAttribute"; selector: string; attribute: string; value: string }
  | { type: "setText"; selector: string; value: string }
  | { type: "setStyle"; selector: string; property: string; value: string }
  | { type: "setClasses"; selector: string; add: string[]; remove: string[] }
  | { type: "setAttributes"; selector: string; attributes: Record<string, string> }
  | { type: "hide"; selector: string };

/**
 * `mixpanel.experiments`: the visual-experiments authoring surface, present only
 * when the `visual_experiments` init option is enabled. The Mixpanel extension
 * (and page scripts) drive live preview through these methods.
 */
export interface ExperimentsManager {
  /** Replace the editor preview while preserving unrelated live experiments. An empty list clears the preview. */
  applyVisualChanges(mutations: VisualChangeMutation[]): void;
  /** Clear the editor preview while preserving unrelated live experiments. */
  revertVisualChanges(): void;
  /** Suppress this experiment's live changes while authoring a preview on the current page. */
  startEditorSession(experiment_id: string): void;
  /** Clear the preview and restore the current page's delivered experiment changes. */
  endEditorSession(experiment_id: string): void;
}

/** @hidden */
export interface Mixpanel {
  readonly SDK_VERSION: string;
  add_group(group_key: string, group_id: string, callback?: Callback): void;
  alias(alias: string, original?: string): void;
  clear_opt_in_out_tracking(options?: Partial<ClearOptOutInOutOptions>): void;
  disable(events?: string[]): void;
  /**
   * Present only when the `visual_experiments` init option is enabled; otherwise
   * undefined.
   */
  experiments?: ExperimentsManager;
  flags: FlagsManager;
  get_config(prop_name?: string): any;
  get_distinct_id(): any;
  get_group(group_key: string, group_id: string): Group;
  get_property(property_name: string): any;
  get_session_replay_url(): string;
  has_opted_in_tracking(options?: Partial<HasOptedInOutOptions>): boolean;
  has_opted_out_tracking(options?: Partial<HasOptedInOutOptions>): boolean;
  identify(unique_id?: string): any;
  init(token: string, config: Partial<Config>, name?: string): Mixpanel;
  opt_in_tracking(options?: Partial<InTrackingOptions>): void;
  opt_out_tracking(options?: Partial<OutTrackingOptions>): void;
  object_to_tracking(options?: Partial<OutTrackingOptions>): void;
  push(item: PushItem): void;
  register(
    props: Dict,
    days_or_options?: number | Partial<RegisterOptions>
  ): void;
  register_once(
    props: Dict,
    default_value?: any,
    days_or_options?: number | Partial<RegisterOptions>
  ): void;
  remove_group(
    group_key: string,
    group_ids: string | string[] | number | number[],
    callback?: Callback
  ): void;
  reset(): void;
  set_config(config: Partial<Config>): void;
  set_group(
    group_key: string,
    group_ids: string | string[] | number | number[],
    callback?: Callback
  ): void;
  start_batch_senders(): void;
  time_event(event_name: string): void;
  track(
    event_name: string,
    properties?: Dict,
    optionsOrCallback?: RequestOptions | Callback,
    callback?: Callback
  ): void;
  track_forms(
    query: Query,
    event_name: string,
    properties?: Dict | (() => void)
  ): void;
  track_links(
    query: Query,
    event_name: string,
    properties?: Dict | (() => void)
  ): void;
  track_pageview(
    properties?: Dict,
    options?: { event_name?: string | undefined }
  ): void;
  track_with_groups(
    event_name: string,
    properties: Dict,
    groups: Dict,
    callback?: Callback
  ): void;
  unregister(property: string, options?: Partial<RegisterOptions>): void;
  people: People;
  start_batch_senders(): void;
  start_session_recording(): void;
  stop_session_recording(): void;
  get_session_recording_properties(): { $mp_replay_id?: string } | {};
}

/** @hidden */
export interface OverridedMixpanel extends Mixpanel {
  init(token: string, config: Partial<Config>, name: string): Mixpanel;
  init(token: string, config?: Partial<Config>): undefined;
}

export function add_group(
  group_key: string,
  group_id: string,
  callback?: Callback
): void;
export function alias(alias: string, original?: string): void;
export function clear_opt_in_out_tracking(
  options?: Partial<ClearOptOutInOutOptions>
): void;
export function disable(events?: string[]): void;
export function get_config(prop_name?: string): any;
export function get_distinct_id(): any;
export function get_group(group_key: string, group_id: string): Group;
export function get_property(property_name: string): any;
export function has_opted_in_tracking(
  options?: Partial<HasOptedInOutOptions>
): boolean;
export function has_opted_out_tracking(
  options?: Partial<HasOptedInOutOptions>
): boolean;
export function identify(unique_id?: string): any;
export function init(
  token: string,
  config: Partial<Config>,
  name: string
): Mixpanel;
export function init(token: string, config?: Partial<Config>): undefined;
export function opt_in_tracking(options?: Partial<InTrackingOptions>): void;
export function opt_out_tracking(options?: Partial<OutTrackingOptions>): void;
export function object_to_tracking(options?: Partial<OutTrackingOptions>): void;
export function push(item: PushItem): void;
export function register(
  props: Dict,
  days_or_options?: number | Partial<RegisterOptions>
): void;
export function register_once(
  props: Dict,
  default_value?: any,
  days_or_options?: number | Partial<RegisterOptions>
): void;
export function remove_group(
  group_key: string,
  group_ids: string | string[] | number | number[],
  callback?: Callback
): void;
export function reset(): void;
export function set_config(config: Partial<Config>): void;
export function set_group(
  group_key: string,
  group_ids: string | string[] | number | number[],
  callback?: Callback
): void;
export function time_event(event_name: string): void;
export function track(
  event_name: string,
  properties?: Dict,
  optionsOrCallback?: RequestOptions | Callback,
  callback?: Callback
): void;
export function track_forms(
  query: Query,
  event_name: string,
  properties?: Dict | (() => void)
): void;
export function track_links(
  query: Query,
  event_name: string,
  properties?: Dict | (() => void)
): void;
export function track_with_groups(
  event_name: string,
  properties: Dict,
  groups: Dict,
  callback?: Callback
): void;
export function unregister(
  property: string,
  options?: Partial<RegisterOptions>
): void;
export const people: People;
export function get_session_recording_properties():
  | { $mp_replay_id?: string }
  | {};

// Network Recording Plugin Types
export type InitiatorType =
  | 'audio'
  | 'beacon'
  | 'body'
  | 'css'
  | 'early-hint'
  | 'embed'
  | 'fetch'
  | 'frame'
  | 'iframe'
  | 'icon'
  | 'image'
  | 'img'
  | 'input'
  | 'link'
  | 'navigation'
  | 'object'
  | 'ping'
  | 'script'
  | 'track'
  | 'video'
  | 'xmlhttprequest';

export interface NetworkRequest {
  url: string;
  method?: string;
  initiatorType: InitiatorType;
  status?: number;
  startTime: number;
  endTime: number;
  timeOrigin: number;
  requestHeaders?: Record<string, string>;
  requestBody?: string;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
}

export interface NetworkRecordOptions {
  initiatorTypes?: InitiatorType[];
  ignoreRequestUrls?: string[];
  ignoreRequestFn?: (data: NetworkRequest) => boolean;
  recordHeaders?: { request: string[]; response: string[] };
  recordBodyUrls?: { request: string[]; response: string[] };
  recordInitialRequests?: boolean;
}

export interface NetworkData {
  requests: NetworkRequest[];
  isInitial?: boolean;
}

declare const mixpanel: OverridedMixpanel;
export default mixpanel;
