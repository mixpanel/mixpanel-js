/* eslint camelcase: "off" */

import { _, console_with_prefix, safewrapClass } from '../utils'; // eslint-disable-line camelcase
import { window } from '../utils/window';

var logger = console_with_prefix('visual-experiments');

// The supported mutation types: setAttribute, setText, setStyle, setClasses,
// setAttributes, hide. The backend validates persisted variants to this same set,
// so anything outside it never reaches replay; the extension drives the same
// dispatch during authoring. Unknown types are logged and skipped. Text edits go
// through setText (textContent), never innerHTML, so no markup is ever parsed.
// Every type is refused on BLOCKED_ELEMENTS, only style changes reach
// EMBED_ELEMENTS, and attribute writes are limited to the allowlist in
// isAllowedAttribute, on first apply and on re-apply alike.

// The engine needs a queryable DOM plus MutationObserver, requestAnimationFrame,
// and WeakSet. If any is missing the engine no-ops instead of partially applying.
var minApisSupported = function() {
    return !!(window && window['document'] &&
        typeof window['document'].querySelectorAll === 'function' &&
        typeof window['MutationObserver'] === 'function' &&
        typeof window['requestAnimationFrame'] === 'function' &&
        typeof WeakSet !== 'undefined');
};

var query = function(selector) {
    try {
        return window['document'].querySelectorAll(selector);
    } catch (err) {
        logger.error('Invalid selector: ' + selector, err);
        return [];
    }
};

var schedule = function(fn) {
    window['requestAnimationFrame'](fn);
};

// A mutation only reaches the elements its selector matches when its turn
// comes, and a later mutation in the same set can make an earlier selector
// match (e.g. a class it adds). Each apply therefore runs another pass while
// the previous one reached an element for the first time or wrote a class or
// attribute, up to this cap. The DOM does not change between passes other than
// through those writes, so passes converge; the cap guards anyway.
var MAX_APPLY_PASSES = 3;

// No mutation of any type may touch these elements. Changing their text or
// attributes can make the browser run or fetch script (a script block whose
// type, text or src changes is prepared again), replace stylesheets, change the
// base URL that relative URLs and form submissions resolve against, or load
// another document. The head holds these elements, so it is blocked too.
var BLOCKED_ELEMENTS = [
    'script', 'style', 'link', 'base', 'meta', 'head',
    'frame', 'frameset', 'template'
];

// A text write removes every child of its target. On the root element that
// would remove the head and the blocked elements in it.
var TEXT_BLOCKED_ELEMENTS = ['html'];

// Embedded documents can be restyled or hidden, but their attributes (src,
// srcdoc, data) and content stay as the page wrote them.
var EMBED_ELEMENTS = ['iframe', 'object', 'embed'];
var EMBED_MUTATION_TYPES = ['setStyle', 'hide'];

var isAllowedTarget = function(el, type) {
    var tag = tagName(el);
    if (_.include(EMBED_ELEMENTS, tag)) {
        return _.include(EMBED_MUTATION_TYPES, type);
    }
    if (type === 'setText' && _.include(TEXT_BLOCKED_ELEMENTS, tag)) {
        return false;
    }
    return !_.include(BLOCKED_ELEMENTS, tag);
};

var tagName = function(el) {
    return ('' + (el.localName || el.nodeName || '')).toLowerCase();
};

// setAttribute and setAttributes may only write the attributes listed here.
// Everything else (event handlers, form actions, input types, id, name, ...)
// is refused, so an attribute with side effects stays blocked until it is
// added on purpose.
var GLOBAL_ATTRIBUTES = ['title', 'lang', 'dir', 'role', 'class', 'style'];
var GLOBAL_ATTRIBUTE_PREFIXES = ['aria-', 'data-'];
var MEDIA_FLAGS = ['autoplay', 'muted', 'loop', 'controls', 'preload'];
var ELEMENT_ATTRIBUTES = {
    'a': ['href', 'target', 'rel', 'hreflang'],
    'area': ['href', 'target', 'rel', 'hreflang', 'alt'],
    'img': ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding'],
    'source': ['src', 'srcset', 'sizes', 'media', 'width', 'height'],
    'video': ['src', 'poster', 'width', 'height', 'playsinline'].concat(MEDIA_FLAGS),
    'audio': ['src'].concat(MEDIA_FLAGS),
    'input': ['placeholder'],
    'textarea': ['placeholder']
};

var LINK_SCHEMES = ['http', 'https', 'mailto', 'tel'];
var MEDIA_SCHEMES = ['http', 'https'];
var URL_SCHEME = /^([a-z][a-z0-9+.-]*):/i;

// A relative URL has no scheme and passes. Control chars and whitespace are
// removed before the test because browsers ignore them within a scheme
// (e.g. "java\tscript:"). Media attributes also accept data:image/ URLs.
var isAllowedUrl = function(value, isMedia) {
    var compact = value.replace(/[\u0000- ]+/g, '');
    var match = URL_SCHEME.exec(compact);
    if (!match) {
        return true;
    }
    var scheme = match[1].toLowerCase();
    if (isMedia && scheme === 'data') {
        return /^data:image\//i.test(compact);
    }
    return _.include(isMedia ? MEDIA_SCHEMES : LINK_SCHEMES, scheme);
};

var SRCSET_SPACE = /[\t\n\f\r ]/;

// Reads candidates the way the HTML srcset parser does. A URL runs to the next
// whitespace, so a comma inside a URL does not split it. A candidate ends at a
// comma that trails the URL or follows its descriptors.
var isAllowedSrcset = function(value) {
    var pos = 0;
    while (pos < value.length) {
        while (pos < value.length && (value.charAt(pos) === ',' || SRCSET_SPACE.test(value.charAt(pos)))) {
            pos++;
        }
        var start = pos;
        while (pos < value.length && !SRCSET_SPACE.test(value.charAt(pos))) {
            pos++;
        }
        var token = value.slice(start, pos);
        var url = token.replace(/,+$/, '');
        if (url && !isAllowedUrl(url, true)) {
            return false;
        }
        if (url !== token) {
            continue;
        }
        var inParens = false;
        while (pos < value.length) {
            var c = value.charAt(pos++);
            if (c === '(') {
                inParens = true;
            } else if (c === ')') {
                inParens = false;
            } else if (c === ',' && !inParens) {
                break;
            }
        }
    }
    return true;
};

var isAllowedAttribute = function(el, name, value) {
    if (!name || typeof value !== 'string') {
        return false;
    }
    var lower = ('' + name).toLowerCase();
    var tag = tagName(el);
    var allowed = _.include(GLOBAL_ATTRIBUTES, lower) ||
        (Object.prototype.hasOwnProperty.call(ELEMENT_ATTRIBUTES, tag) && _.include(ELEMENT_ATTRIBUTES[tag], lower));
    for (var i = 0; !allowed && i < GLOBAL_ATTRIBUTE_PREFIXES.length; i++) {
        allowed = lower.indexOf(GLOBAL_ATTRIBUTE_PREFIXES[i]) === 0;
    }
    if (!allowed) {
        return false;
    }
    if (lower === 'href') {
        return isAllowedUrl(value, false);
    }
    if (lower === 'src' || lower === 'poster') {
        return isAllowedUrl(value, true);
    }
    if (lower === 'srcset') {
        return isAllowedSrcset(value);
    }
    return true;
};

// Per-mutation "already applied" tracker. A WeakSet lets re-rendered nodes (new
// object identities) be detected as dirty without leaking removed nodes.
var makeTracker = function() {
    return new WeakSet();
};

/**
 * VisualChangeEngine applies typed visual-change mutations to the live DOM,
 * keeps an undo stack so a set can be reverted, and re-applies changes when the
 * page re-renders via a MutationObserver. State is per-instance so two Mixpanel
 * instances on one page do not share an undo stack.
 * @constructor
 */
var VisualChangeEngine = function() {
    this._undoStack = [];
    this._currentMutations = [];
    // Parallel to _currentMutations: a WeakSet of elements already mutated for
    // each mutation, so re-application only touches new/re-rendered nodes.
    this._appliedSets = [];
    this._observer = null;
    this._reapplyScheduled = false;
    // True while a body-not-yet-parsed observer-start retry is queued (at most one).
    this._observerStartPending = false;
};

// Each undo entry records the element it restores, so entries for elements the
// page has since removed can be dropped without reverting the live ones.
VisualChangeEngine.prototype._pushUndo = function(el, undo) {
    this._undoStack.push({ el: el, undo: undo });
};

var isAttached = function(el) {
    if (typeof el.isConnected === 'boolean') {
        return el.isConnected;
    }
    return window['document'].documentElement.contains(el);
};

// Restore and drop undo entries for detached elements. Their closures hold the
// old nodes (and, for setText, their original children), so on a page that
// keeps replacing matched elements they would otherwise accumulate until the
// next full apply or revert. A detached element can still come back: another
// entry's setText undo re-attaches the children it saved, and the page may
// re-insert a node it removed. Running the undo before dropping it means such a
// node returns in its original state, and forgetting it in the applied sets
// means a re-inserted node is applied (and its undo recorded) afresh.
VisualChangeEngine.prototype._pruneDetachedUndo = function() {
    var kept = [];
    for (var i = this._undoStack.length - 1; i >= 0; i--) {
        var entry = this._undoStack[i];
        if (isAttached(entry.el)) {
            kept.push(entry);
            continue;
        }
        try {
            entry.undo();
        } catch (err) {
            logger.error('Revert failed', err);
        }
        for (var j = 0; j < this._appliedSets.length; j++) {
            this._appliedSets[j]['delete'](entry.el);
        }
    }
    this._undoStack = kept.reverse();
};

// firstApply=false is a re-apply onto a node whose value a re-render clobbered:
// re-write only when diverged and never record undo (the baseline was captured
// on first apply). Returns true when a class or attribute was written, since
// those writes can change what other selectors in the set match.
VisualChangeEngine.prototype._applyOneToElement = function(mutation, el, firstApply) {
    var type = mutation['type'];
    if (!isAllowedTarget(el, type)) {
        if (firstApply) {
            logger.warn('Ignoring ' + type + ' mutation on a <' + tagName(el) + '> element');
        }
        return false;
    }
    if (type === 'setAttribute') {
        var attr = mutation['attribute'];
        if (!isAllowedAttribute(el, attr, mutation['value'])) {
            if (firstApply) {
                logger.warn('Ignoring disallowed attribute mutation: ' + attr);
            }
            return false;
        }
        if (!firstApply) {
            if (el.getAttribute(attr) === mutation['value']) {
                return false;
            }
            el.setAttribute(attr, mutation['value']);
            return true;
        }
        var hadAttr = el.hasAttribute(attr);
        var prev = hadAttr ? el.getAttribute(attr) : null;
        el.setAttribute(attr, mutation['value']);
        this._pushUndo(el, function() {
            if (hadAttr) {
                el.setAttribute(attr, prev);
            } else {
                el.removeAttribute(attr);
            }
        });
        return true;
    } else if (type === 'setText') {
        // Replaces the element's text via textContent, not innerHTML: the value is
        // treated as plain text and no markup is parsed. Script and style text is
        // never reached, because those elements are refused above.
        if (!firstApply) {
            if (el.textContent !== mutation['value']) {
                el.textContent = mutation['value'];
            }
            return;
        }
        // Retain the actual nodes so undo restores nested elements, their state,
        // and event listeners rather than recreating flattened text or markup.
        var prevChildren = [];
        for (var child = el.firstChild; child; child = child.nextSibling) {
            prevChildren.push(child);
        }
        el.textContent = mutation['value'];
        // A saved child the page has since moved elsewhere in the live document
        // stays where the page put it, both on revert and when pruning a
        // detached element.
        this._pushUndo(el, function() {
            el.textContent = '';
            for (var i = 0; i < prevChildren.length; i++) {
                if (isAttached(prevChildren[i])) {
                    continue;
                }
                el.appendChild(prevChildren[i]);
            }
        });
    } else if (type === 'setAttributes') {
        var attrs = mutation['attributes'] || {};
        var wroteAttr = false;
        _.each(attrs, function(value, attrKey) {
            if (this._applyOneToElement({
                'type': 'setAttribute',
                'attribute': attrKey,
                'value': value,
                'selector': mutation['selector']
            }, el, firstApply)) {
                wroteAttr = true;
            }
        }, this);
        return wroteAttr;
    } else if (type === 'setStyle') {
        var prop = mutation['property'];
        if (!firstApply) {
            if (el.style.getPropertyValue(prop) !== mutation['value']) {
                el.style.setProperty(prop, mutation['value']);
            }
            return;
        }
        var prevValue = el.style.getPropertyValue(prop);
        var prevPriority = el.style.getPropertyPriority(prop);
        el.style.setProperty(prop, mutation['value']);
        this._pushUndo(el, function() {
            if (prevValue) {
                el.style.setProperty(prop, prevValue, prevPriority);
            } else {
                el.style.removeProperty(prop);
            }
        });
    } else if (type === 'setClasses') {
        var toAdd = mutation['add'] || [];
        var toRemove = mutation['remove'] || [];
        var added = [];
        var removed = [];
        for (var a = 0; a < toAdd.length; a++) {
            if (!el.classList.contains(toAdd[a])) {
                el.classList.add(toAdd[a]);
                added.push(toAdd[a]);
            }
        }
        for (var r = 0; r < toRemove.length; r++) {
            if (el.classList.contains(toRemove[r])) {
                el.classList.remove(toRemove[r]);
                removed.push(toRemove[r]);
            }
        }
        // add/remove above is idempotent (contains-guarded); only record undo once.
        if (firstApply) {
            this._pushUndo(el, function() {
                for (var i = 0; i < added.length; i++) {
                    el.classList.remove(added[i]);
                }
                for (var j = 0; j < removed.length; j++) {
                    el.classList.add(removed[j]);
                }
            });
        }
        return added.length > 0 || removed.length > 0;
    } else if (type === 'hide') {
        this._applyOneToElement({
            'type': 'setStyle',
            'property': 'display',
            'value': 'none',
            'selector': mutation['selector']
        }, el, firstApply);
    } else {
        logger.warn('Ignoring unsupported mutation type: ' + type);
    }
    return false;
};

// Apply the mutation at the given index to every matched element. New nodes are
// applied for the first time (captured on the undo stack); already-tracked nodes
// are re-applied idempotently so an in-place re-render can't lose the variant.
// Returns whether another pass may now match more (see MAX_APPLY_PASSES).
VisualChangeEngine.prototype._applyOne = function(index) {
    var mutation = this._currentMutations[index];
    if (!mutation || !mutation['type'] || !mutation['selector']) {
        logger.warn('Skipping malformed mutation', mutation);
        return false;
    }
    var applied = this._appliedSets[index];
    var els = query(mutation['selector']);
    if (!els || !els.length) {
        return false;
    }
    var passAgain = false;
    for (var i = 0; i < els.length; i++) {
        var el = els[i];
        var firstApply = !applied.has(el);
        if (firstApply) {
            applied.add(el);
            passAgain = true;
        }
        try {
            if (this._applyOneToElement(mutation, el, firstApply)) {
                passAgain = true;
            }
        } catch (err) {
            logger.error('Mutation failed for selector ' + mutation['selector'], err);
        }
    }
    return passAgain;
};

VisualChangeEngine.prototype._applyAll = function() {
    for (var pass = 0; pass < MAX_APPLY_PASSES; pass++) {
        var passAgain = false;
        for (var i = 0; i < this._currentMutations.length; i++) {
            if (this._applyOne(i)) {
                passAgain = true;
            }
        }
        if (!passAgain) {
            return;
        }
    }
};

VisualChangeEngine.prototype._startObserverIfNeeded = function() {
    if (!this._currentMutations.length) {
        return;
    }
    // Flags can settle before <body> exists. Retry on the next frame until it
    // appears, then attach and re-apply; one retry at a time, dropped if reverted.
    if (!window['document'].body) {
        if (this._observerStartPending) {
            return;
        }
        this._observerStartPending = true;
        var pendingSelf = this;
        schedule(function() {
            pendingSelf._observerStartPending = false;
            if (!pendingSelf._currentMutations.length) {
                return;
            }
            pendingSelf._startObserverIfNeeded();
            if (pendingSelf._observer) {
                pendingSelf._reapplyDirty();
            }
        });
        return;
    }
    if (!this._observer) {
        var self = this;
        this._observer = new window['MutationObserver'](function() {
            if (self._reapplyScheduled || !self._currentMutations.length) {
                return;
            }
            self._reapplyScheduled = true;
            schedule(function() {
                self._reapplyScheduled = false;
                self._reapplyDirty();
            });
        });
    }
    // attributes/characterData (not just childList) so an in-place overwrite of a
    // matched node triggers a re-apply. Reconnect after each engine write pass.
    this._observer.observe(window['document'].body, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true
    });
};

VisualChangeEngine.prototype._pauseObserver = function() {
    if (this._observer) {
        // Observer notifications arrive asynchronously, so a synchronous
        // "currently mutating" flag cannot filter our writes. Disconnect before
        // writing instead. Pending records can be discarded because apply and
        // reapply query the current DOM for every mutation.
        this._observer.disconnect();
    }
};

VisualChangeEngine.prototype._stopObserverIfIdle = function() {
    if (this._observer && !this._currentMutations.length) {
        this._observer.disconnect();
        this._observer = null;
    }
};

// Re-apply the current set to only the elements that are newly dirty (added or
// re-rendered). No full revert/reapply cycle.
VisualChangeEngine.prototype._reapplyDirty = function() {
    if (!this._currentMutations.length) {
        return;
    }
    this._pauseObserver();
    try {
        this._pruneDetachedUndo();
        this._applyAll();
    } finally {
        this._startObserverIfNeeded();
    }
};

/**
 * Apply an array of typed visual-change mutations to the live DOM. Replaces any
 * prior set: reverts the previous undo stack first, then applies the new list.
 * Safe to call repeatedly; bad selectors are logged and skipped, never thrown.
 * @param {Array<Object>} mutations
 */
VisualChangeEngine.prototype.applyVisualChanges = function(mutations) {
    if (!minApisSupported() || !mutations || !mutations.length) {
        return;
    }
    this._pauseObserver();
    try {
        if (this._undoStack.length) {
            this._revertInternal();
        }
        this._currentMutations = mutations.slice();
        this._appliedSets = [];
        for (var i = 0; i < this._currentMutations.length; i++) {
            this._appliedSets.push(makeTracker());
        }
        this._applyAll();
    } finally {
        this._startObserverIfNeeded();
    }
};

VisualChangeEngine.prototype._revertInternal = function() {
    while (this._undoStack.length) {
        var entry = this._undoStack.pop();
        try {
            entry.undo();
        } catch (err) {
            logger.error('Revert failed', err);
        }
    }
    this._appliedSets = [];
};

/**
 * Undo the last-applied set of visual changes. Idempotent.
 */
VisualChangeEngine.prototype.revertVisualChanges = function() {
    if (!minApisSupported()) {
        return;
    }
    this._pauseObserver();
    try {
        this._revertInternal();
        this._currentMutations = [];
    } finally {
        this._stopObserverIfIdle();
        this._startObserverIfNeeded();
    }
};

safewrapClass(VisualChangeEngine);

export { VisualChangeEngine };
