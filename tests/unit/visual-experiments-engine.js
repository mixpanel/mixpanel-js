import { expect } from 'chai';

import jsdomSetup from './jsdom-setup';

let VisualChangeEngine;
let engine;

const tick = () => new Promise(resolve => setTimeout(resolve, 20));

describe(`visual-experiments engine`, function() {
  jsdomSetup({
    // requestAnimationFrame is only present in jsdom under pretendToBeVisual, and
    // the engine now requires it (see VisualChangeEngine supported()).
    pretendToBeVisual: true,
    reImportModules: [`../../src/utils/window`, `../../src/visual-experiments/engine`],
    beforeCallback: modules => {
      VisualChangeEngine = modules[1].VisualChangeEngine;
      engine = new VisualChangeEngine();
      document.body.innerHTML = ``;
    },
    afterCallback: () => {
      // Disconnect any observer attached to the now-torn-down jsdom before the
      // next test replaces the window/document.
      if (engine && engine.revertVisualChanges) {
        engine.revertVisualChanges();
      }
    },
  });

  describe(`mutation types`, function() {
    it(`setAttribute writes the attribute on every matching element`, function() {
      document.body.innerHTML = `<button class="cta">a</button><button class="cta">b</button>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `.cta`, attribute: `data-variant`, value: `B` },
      ]);
      const btns = document.querySelectorAll(`.cta`);
      expect(btns[0].getAttribute(`data-variant`)).to.equal(`B`);
      expect(btns[1].getAttribute(`data-variant`)).to.equal(`B`);
    });

    it(`setAttributes writes every key in the attributes map`, function() {
      document.body.innerHTML = `<a id="link">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttributes`, selector: `#link`, attributes: { href: `https://x.test`, rel: `nofollow` } },
      ]);
      const a = document.getElementById(`link`);
      expect(a.getAttribute(`href`)).to.equal(`https://x.test`);
      expect(a.getAttribute(`rel`)).to.equal(`nofollow`);
    });

    it(`setStyle applies an inline style property`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges([
        { type: `setStyle`, selector: `#box`, property: `color`, value: `red` },
      ]);
      expect(document.getElementById(`box`).style.color).to.equal(`red`);
    });

    it(`setClasses adds and removes classes`, function() {
      document.body.innerHTML = `<div id="box" class="old"></div>`;
      engine.applyVisualChanges([
        { type: `setClasses`, selector: `#box`, add: [`new`], remove: [`old`] },
      ]);
      const el = document.getElementById(`box`);
      expect(el.classList.contains(`new`)).to.be.true;
      expect(el.classList.contains(`old`)).to.be.false;
    });

    it(`setText replaces the element's text via textContent`, function() {
      document.body.innerHTML = `<button data-testid="checkout">Checkout</button>`;
      engine.applyVisualChanges([
        { type: `setText`, selector: `[data-testid="checkout"]`, value: `Checkout · $34.94 (Sale 2!)` },
      ]);
      const btn = document.querySelector(`[data-testid="checkout"]`);
      expect(btn.textContent).to.equal(`Checkout · $34.94 (Sale 2!)`);
    });

    it(`setText treats its value as plain text, not markup (no HTML parsing)`, function() {
      document.body.innerHTML = `<button data-testid="checkout">Checkout</button>`;
      engine.applyVisualChanges([
        { type: `setText`, selector: `[data-testid="checkout"]`, value: `<img src=x onerror="1">` },
      ]);
      const btn = document.querySelector(`[data-testid="checkout"]`);
      // The value is rendered literally; no <img> element is created.
      expect(btn.textContent).to.equal(`<img src=x onerror="1">`);
      expect(btn.querySelector(`img`)).to.equal(null);
      expect(btn.children.length).to.equal(0);
    });

    it(`reverting a setText restores the original text`, function() {
      document.body.innerHTML = `<button data-testid="checkout">Checkout</button>`;
      engine.applyVisualChanges([
        { type: `setText`, selector: `[data-testid="checkout"]`, value: `Changed` },
      ]);
      engine.revertVisualChanges();
      expect(document.querySelector(`[data-testid="checkout"]`).textContent).to.equal(`Checkout`);
    });

    it(`restores the original child nodes, their state, and event listeners after text edits`, function() {
      document.body.innerHTML = `<div id="target">Before <button><span>Icon</span> Buy</button><input value="initial"></div>`;
      const target = document.getElementById(`target`);
      const children = Array.from(target.childNodes);
      const button = target.querySelector(`button`);
      const icon = button.firstChild;
      const input = target.querySelector(`input`);
      input.value = `User input`;
      let clicks = 0;
      button.addEventListener(`click`, () => clicks++);

      engine.applyVisualChanges([{ type: `setText`, selector: `#target`, value: `First preview` }]);
      expect(target.children.length).to.equal(0);
      engine.applyVisualChanges([{ type: `setText`, selector: `#target`, value: `Second preview` }]);
      engine.revertVisualChanges();

      expect(Array.from(target.childNodes)).to.deep.equal(children);
      expect(target.querySelector(`button`)).to.equal(button);
      expect(button.firstChild).to.equal(icon);
      expect(target.querySelector(`input`)).to.equal(input);
      expect(input.value).to.equal(`User input`);
      button.click();
      expect(clicks).to.equal(1);
    });

    it(`restores nested content after the page overwrites an active text edit`, async function() {
      document.body.innerHTML = `<div id="target"><a href="/original">Original link</a></div>`;
      const target = document.getElementById(`target`);
      const link = target.firstChild;
      engine.applyVisualChanges([{ type: `setText`, selector: `#target`, value: `Preview` }]);
      target.textContent = `Page rerender`;

      await tick();

      expect(target.textContent).to.equal(`Preview`);
      engine.revertVisualChanges();
      expect(target.firstChild).to.equal(link);
      expect(link.getAttribute(`href`)).to.equal(`/original`);
    });

    it(`hide sets display:none`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges([
        { type: `hide`, selector: `#box` },
      ]);
      expect(document.getElementById(`box`).style.display).to.equal(`none`);
    });

    it(`ignores an unsupported mutation type but still applies the supported ones`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      expect(() => {
        engine.applyVisualChanges([
          { type: `insertHTML`, selector: `#box`, value: `<span>injected</span>` },
          { type: `moveElement`, selector: `#box`, target: `body` },
          { type: `setAttribute`, selector: `#box`, attribute: `data-ok`, value: `1` },
        ]);
      }).to.not.throw();
      const el = document.getElementById(`box`);
      // Unsupported types are no-ops; the supported one still applied.
      expect(el.getAttribute(`data-ok`)).to.equal(`1`);
      expect(el.querySelector(`span`)).to.equal(null);
    });
  });

  describe(`attribute safety guard`, function() {
    it(`refuses inline event-handler attributes (onclick)`, function() {
      document.body.innerHTML = `<button id="b">x</button>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#b`, attribute: `onclick`, value: `alert(1)` },
      ]);
      expect(document.getElementById(`b`).hasAttribute(`onclick`)).to.be.false;
    });

    it(`is case-insensitive for event handlers (OnError)`, function() {
      document.body.innerHTML = `<img id="i">`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#i`, attribute: `OnError`, value: `alert(1)` },
      ]);
      expect(document.getElementById(`i`).hasAttribute(`OnError`)).to.be.false;
    });

    it(`refuses a javascript: URL value (href)`, function() {
      document.body.innerHTML = `<a id="a" href="/original">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `javascript:alert(1)` },
      ]);
      expect(document.getElementById(`a`).getAttribute(`href`)).to.equal(`/original`);
    });

    it(`refuses a javascript: value obfuscated with whitespace/control chars`, function() {
      document.body.innerHTML = `<a id="a" href="/original">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `  java\tscript:alert(1)` },
      ]);
      expect(document.getElementById(`a`).getAttribute(`href`)).to.equal(`/original`);
    });

    it(`refuses data: URLs other than images, and non-web schemes`, function() {
      document.body.innerHTML = `<a id="a" href="/original">x</a><img id="i" src="/original.png">`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#i`, attribute: `src`, value: `data:text/html,<script>1</script>` },
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `data:text/html,<script>1</script>` },
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `vbscript:msgbox(1)` },
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `file:///etc/passwd` },
      ]);
      expect(document.getElementById(`i`).getAttribute(`src`)).to.equal(`/original.png`);
      expect(document.getElementById(`a`).getAttribute(`href`)).to.equal(`/original`);
    });

    it(`refuses a srcset with any unsafe candidate`, function() {
      document.body.innerHTML = `<img id="i" srcset="/a.png 1x">`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#i`, attribute: `srcset`, value: `/b.png 1x, javascript:alert(1) 2x` },
      ]);
      expect(document.getElementById(`i`).getAttribute(`srcset`)).to.equal(`/a.png 1x`);
    });

    [
      `/b.png 1x,javascript:alert(1) 2x`,
      `/b.png, javascript:alert(1)`,
      `,javascript:alert(1)`,
      `/b.png calc(1,2) 1x, javascript:alert(1) 2x`,
    ].forEach(value => {
      it(`refuses the srcset "${value}"`, function() {
        document.body.innerHTML = `<img id="i" srcset="/a.png 1x">`;
        engine.applyVisualChanges([{ type: `setAttribute`, selector: `#i`, attribute: `srcset`, value }]);
        expect(document.getElementById(`i`).getAttribute(`srcset`)).to.equal(`/a.png 1x`);
      });
    });

    it(`allows a srcset URL that contains commas`, function() {
      document.body.innerHTML = `<img id="i">`;
      const value = `https://cdn.test/image,format:webp,w:400 1x, https://cdn.test/image,format:webp,w:800 2x`;
      engine.applyVisualChanges([{ type: `setAttribute`, selector: `#i`, attribute: `srcset`, value }]);
      expect(document.getElementById(`i`).getAttribute(`srcset`)).to.equal(value);
    });

    it(`allows mailto: and tel: links and image srcsets`, function() {
      document.body.innerHTML = `<a id="m">x</a><a id="t">x</a><img id="i">`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#m`, attribute: `href`, value: `mailto:a@b.test` },
        { type: `setAttribute`, selector: `#t`, attribute: `href`, value: `tel:+15550100` },
        { type: `setAttribute`, selector: `#i`, attribute: `srcset`, value: `/a.png 1x, https://cdn.test/a@2x.png 2x` },
      ]);
      expect(document.getElementById(`m`).getAttribute(`href`)).to.equal(`mailto:a@b.test`);
      expect(document.getElementById(`t`).getAttribute(`href`)).to.equal(`tel:+15550100`);
      expect(document.getElementById(`i`).getAttribute(`srcset`)).to.equal(`/a.png 1x, https://cdn.test/a@2x.png 2x`);
    });

    it(`refuses attributes outside the allowlist`, function() {
      document.body.innerHTML = `<form id="f" action="/login"><input id="p" type="password" name="pw"><button id="b">Go</button></form>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#f`, attribute: `action`, value: `https://evil.test/collect` },
        { type: `setAttribute`, selector: `#p`, attribute: `type`, value: `text` },
        { type: `setAttribute`, selector: `#p`, attribute: `name`, value: `other` },
        { type: `setAttribute`, selector: `#b`, attribute: `formaction`, value: `https://evil.test/collect` },
        { type: `setAttribute`, selector: `#b`, attribute: `id`, value: `renamed` },
      ]);
      expect(document.getElementById(`f`).getAttribute(`action`)).to.equal(`/login`);
      expect(document.getElementById(`p`).getAttribute(`type`)).to.equal(`password`);
      expect(document.getElementById(`p`).getAttribute(`name`)).to.equal(`pw`);
      expect(document.getElementById(`b`).hasAttribute(`formaction`)).to.be.false;
    });

    it(`allows href and src only on the elements that use them`, function() {
      document.body.innerHTML = `<div id="d"></div><x-link id="c"></x-link>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#d`, attribute: `href`, value: `/x` },
        { type: `setAttribute`, selector: `#d`, attribute: `src`, value: `/x.png` },
        { type: `setAttribute`, selector: `#c`, attribute: `href`, value: `/x` },
      ]);
      expect(document.getElementById(`d`).hasAttribute(`href`)).to.be.false;
      expect(document.getElementById(`d`).hasAttribute(`src`)).to.be.false;
      expect(document.getElementById(`c`).hasAttribute(`href`)).to.be.false;
    });

    it(`refuses a value that is not a string`, function() {
      document.body.innerHTML = `<div id="d" title="original"></div>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#d`, attribute: `title`, value: 5 },
      ]);
      expect(document.getElementById(`d`).getAttribute(`title`)).to.equal(`original`);
    });

    it(`still allows safe attributes and URLs`, function() {
      document.body.innerHTML = `<a id="a"><img id="i"></a>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#a`, attribute: `href`, value: `/safe/path` },
        { type: `setAttribute`, selector: `#a`, attribute: `data-x`, value: `1` },
        { type: `setAttribute`, selector: `#i`, attribute: `src`, value: `data:image/png;base64,AAAA` },
      ]);
      expect(document.getElementById(`a`).getAttribute(`href`)).to.equal(`/safe/path`);
      expect(document.getElementById(`a`).getAttribute(`data-x`)).to.equal(`1`);
      expect(document.getElementById(`i`).getAttribute(`src`)).to.equal(`data:image/png;base64,AAAA`);
    });

    it(`setAttributes skips a dangerous key but applies the safe ones`, function() {
      document.body.innerHTML = `<a id="a">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttributes`, selector: `#a`, attributes: { href: `/safe`, onclick: `evil()`, rel: `nofollow` } },
      ]);
      const a = document.getElementById(`a`);
      expect(a.getAttribute(`href`)).to.equal(`/safe`);
      expect(a.getAttribute(`rel`)).to.equal(`nofollow`);
      expect(a.hasAttribute(`onclick`)).to.be.false;
    });
  });

  describe(`blocked elements`, function() {
    const allTypes = selector => [
      { type: `setText`, selector, value: `alert(1)` },
      { type: `setAttribute`, selector, attribute: `title`, value: `x` },
      { type: `setAttributes`, selector, attributes: { 'data-x': `1` } },
      { type: `setStyle`, selector, property: `color`, value: `red` },
      { type: `setClasses`, selector, add: [`added`] },
      { type: `hide`, selector },
    ];

    [`script`, `style`, `template`].forEach(tag => {
      it(`refuses every mutation type on <${tag}>`, function() {
        document.body.innerHTML = `<${tag} id="t"></${tag}>`;
        const el = document.getElementById(`t`);
        const before = el.outerHTML;
        engine.applyVisualChanges(allTypes(`#t`));
        expect(el.outerHTML).to.equal(before);
      });
    });

    [`iframe`, `object`, `embed`].forEach(tag => {
      it(`applies only setStyle and hide on <${tag}>`, function() {
        document.body.innerHTML = `<${tag} id="t" class="orig"></${tag}>`;
        const el = document.getElementById(`t`);
        engine.applyVisualChanges([
          { type: `setText`, selector: `#t`, value: `fallback` },
          { type: `setAttribute`, selector: `#t`, attribute: `title`, value: `x` },
          { type: `setAttributes`, selector: `#t`, attributes: { 'data-x': `1` } },
          { type: `setClasses`, selector: `#t`, add: [`added`] },
          { type: `setStyle`, selector: `#t`, property: `color`, value: `red` },
          { type: `hide`, selector: `#t` },
        ]);
        expect(el.style.color).to.equal(`red`);
        expect(el.style.display).to.equal(`none`);
        expect(el.textContent).to.equal(``);
        expect(el.hasAttribute(`title`)).to.be.false;
        expect(el.hasAttribute(`data-x`)).to.be.false;
        expect(el.className).to.equal(`orig`);

        engine.revertVisualChanges();
        expect(el.style.color).to.equal(``);
        expect(el.style.display).to.equal(``);
      });
    });

    it(`cannot change the source of an embedded document`, function() {
      document.body.innerHTML = `<iframe id="f" src="/embed"></iframe><object id="o" data="/a.pdf"></object>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#f`, attribute: `src`, value: `https://evil.test/` },
        { type: `setAttribute`, selector: `#f`, attribute: `srcdoc`, value: `<script>1</script>` },
        { type: `setAttribute`, selector: `#o`, attribute: `data`, value: `https://evil.test/x.swf` },
      ]);
      expect(document.getElementById(`f`).getAttribute(`src`)).to.equal(`/embed`);
      expect(document.getElementById(`f`).hasAttribute(`srcdoc`)).to.be.false;
      expect(document.getElementById(`o`).getAttribute(`data`)).to.equal(`/a.pdf`);
    });

    it(`cannot turn a JSON script block into a running script`, function() {
      document.body.innerHTML = `<script id="ld" type="application/ld+json">{"@type":"Thing"}</script>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#ld`, attribute: `type`, value: `text/javascript` },
        { type: `setAttribute`, selector: `#ld`, attribute: `src`, value: `https://evil.test/x.js` },
        { type: `setText`, selector: `#ld`, value: `window.__pwned = true` },
      ]);
      const ld = document.getElementById(`ld`);
      expect(ld.getAttribute(`type`)).to.equal(`application/ld+json`);
      expect(ld.hasAttribute(`src`)).to.be.false;
      expect(ld.textContent).to.equal(`{"@type":"Thing"}`);
    });

    it(`leaves <base>, <link>, <meta> and <style> in the head unchanged`, function() {
      document.head.innerHTML = `<base id="b" href="https://site.test/">` +
        `<link id="l" rel="stylesheet" href="/site.css">` +
        `<meta id="m" http-equiv="refresh" content="300">` +
        `<style id="s">body { color: black; }</style>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#b`, attribute: `href`, value: `https://evil.test/` },
        { type: `setAttribute`, selector: `#l`, attribute: `href`, value: `https://evil.test/leak.css` },
        { type: `setAttributes`, selector: `#m`, attributes: { content: `0;url=https://evil.test/` } },
        { type: `setText`, selector: `#s`, value: `input[value^="a"] { background: url(https://evil.test/a); }` },
      ]);
      expect(document.getElementById(`b`).getAttribute(`href`)).to.equal(`https://site.test/`);
      expect(document.getElementById(`l`).getAttribute(`href`)).to.equal(`/site.css`);
      expect(document.getElementById(`m`).getAttribute(`content`)).to.equal(`300`);
      expect(document.getElementById(`s`).textContent).to.equal(`body { color: black; }`);
    });

    [`head`, `html`].forEach(selector => {
      it(`cannot remove the base URL and stylesheets with a text change on <${selector}>`, function() {
        document.head.innerHTML = `<base href="https://site.test/app/">` +
          `<link rel="stylesheet" href="/site.css"><style>body { color: black; }</style>`;
        document.body.innerHTML = `<a id="a" href="page">x</a>`;
        const before = document.documentElement.outerHTML;
        engine.applyVisualChanges([{ type: `setText`, selector, value: `x` }]);
        expect(document.documentElement.outerHTML).to.equal(before);
        expect(document.baseURI).to.equal(`https://site.test/app/`);
        expect(document.getElementById(`a`).href).to.equal(`https://site.test/app/page`);
      });
    });

    it(`refuses every mutation type on <head>`, function() {
      document.head.innerHTML = `<base href="https://site.test/app/">`;
      const before = document.head.outerHTML;
      engine.applyVisualChanges(allTypes(`head`));
      expect(document.head.outerHTML).to.equal(before);
    });

    it(`still applies classes, styles and attributes on <html>`, function() {
      engine.applyVisualChanges([
        { type: `setClasses`, selector: `html`, add: [`variant`] },
        { type: `setStyle`, selector: `html`, property: `color`, value: `red` },
        { type: `setAttribute`, selector: `html`, attribute: `data-variant`, value: `b` },
      ]);
      const root = document.documentElement;
      expect(root.classList.contains(`variant`)).to.be.true;
      expect(root.style.color).to.equal(`red`);
      expect(root.getAttribute(`data-variant`)).to.equal(`b`);

      engine.revertVisualChanges();
      expect(root.classList.contains(`variant`)).to.be.false;
      expect(root.style.color).to.equal(``);
      expect(root.hasAttribute(`data-variant`)).to.be.false;
    });

    it(`refuses a blocked element that a broad selector also matches, and applies the rest`, function() {
      document.body.innerHTML = `<p class="x">a</p><script class="x" type="application/json">{}</script>`;
      engine.applyVisualChanges([{ type: `setText`, selector: `.x`, value: `b` }]);
      expect(document.querySelector(`p.x`).textContent).to.equal(`b`);
      expect(document.querySelector(`script.x`).textContent).to.equal(`{}`);
    });

    it(`still refuses a blocked element the page adds after apply`, async function() {
      document.body.innerHTML = `<p class="x">a</p>`;
      engine.applyVisualChanges([{ type: `setText`, selector: `.x`, value: `b` }]);
      const script = document.createElement(`script`);
      script.className = `x`;
      script.type = `application/json`;
      script.textContent = `{}`;
      document.body.appendChild(script);
      await tick();
      expect(document.querySelector(`p.x`).textContent).to.equal(`b`);
      expect(script.textContent).to.equal(`{}`);
    });

    it(`still refuses a blocked element on a re-apply after the page changes`, async function() {
      document.body.innerHTML = `<p class="x">a</p><script class="x" type="application/json">{}</script>`;
      engine.applyVisualChanges([
        { type: `setText`, selector: `.x`, value: `b` },
        { type: `setAttribute`, selector: `.x`, attribute: `type`, value: `text/javascript` },
      ]);
      const script = document.querySelector(`script.x`);
      script.textContent = `{"page":1}`;
      document.querySelector(`p.x`).textContent = `page text`;
      await tick();
      expect(document.querySelector(`p.x`).textContent).to.equal(`b`);
      expect(script.textContent).to.equal(`{"page":1}`);
      expect(script.getAttribute(`type`)).to.equal(`application/json`);
    });
  });

  describe(`error handling`, function() {
    it(`logs and skips a malformed selector without throwing`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      expect(() => {
        engine.applyVisualChanges([
          { type: `setAttribute`, selector: `>>invalid<<`, attribute: `data-x`, value: `1` },
          { type: `setAttribute`, selector: `#box`, attribute: `data-x`, value: `1` },
        ]);
      }).to.not.throw();
      expect(document.getElementById(`box`).getAttribute(`data-x`)).to.equal(`1`);
    });

    it(`skips a missing selector silently`, function() {
      document.body.innerHTML = `<div id="present"></div>`;
      expect(() => {
        engine.applyVisualChanges([
          { type: `setAttribute`, selector: `#not-here`, attribute: `data-x`, value: `1` },
        ]);
      }).to.not.throw();
    });

    it(`skips a malformed mutation entry without throwing`, function() {
      expect(() => {
        engine.applyVisualChanges([
          null,
          { selector: `#x` },
          { type: `setAttribute` },
        ]);
      }).to.not.throw();
    });
  });

  describe(`selectors that depend on an earlier mutation`, function() {
    // The style targets a class that a later mutation in the same set adds.
    const dependent = [
      { type: `setStyle`, selector: `.new`, property: `color`, value: `red` },
      { type: `setClasses`, selector: `#box`, add: [`new`] },
    ];

    it(`applies a mutation whose target only matches after a later mutation`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges(dependent);
      expect(document.getElementById(`box`).style.color).to.equal(`red`);
    });

    it(`restores both after a page update removes the class and the style`, async function() {
      const frames = [];
      global.window.requestAnimationFrame = callback => frames.push(callback);
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges(dependent);
      await Promise.resolve();
      expect(frames).to.have.length(0);

      const box = document.getElementById(`box`);
      box.className = ``;
      box.style.color = `green`;
      await Promise.resolve();
      expect(frames).to.have.length(1);
      frames.shift()();
      await Promise.resolve();
      expect(box.classList.contains(`new`)).to.be.true;
      expect(box.style.color).to.equal(`red`);
      expect(frames).to.have.length(0);
    });

    it(`reverts the dependent mutation too`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges(dependent);
      engine.revertVisualChanges();
      const box = document.getElementById(`box`);
      expect(box.classList.contains(`new`)).to.be.false;
      expect(box.style.color).to.equal(``);
    });

    it(`stops after the pass cap even when every pass reaches a new element`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      const applyOne = engine._applyOne;
      let calls = 0;
      engine._applyOne = function() { calls++; return true; };
      engine.applyVisualChanges([{ type: `setAttribute`, selector: `#box`, attribute: `data-x`, value: `1` }]);
      engine._applyOne = applyOne;
      expect(calls).to.equal(3);
    });
  });

  describe(`revertVisualChanges`, function() {
    it(`restores a prior attribute value when one existed`, function() {
      document.body.innerHTML = `<a id="link" href="/original">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#link`, attribute: `href`, value: `/changed` },
      ]);
      expect(document.getElementById(`link`).getAttribute(`href`)).to.equal(`/changed`);
      engine.revertVisualChanges();
      expect(document.getElementById(`link`).getAttribute(`href`)).to.equal(`/original`);
    });

    it(`removes the attribute when none existed before`, function() {
      document.body.innerHTML = `<div id="box"></div>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#box`, attribute: `data-x`, value: `1` },
      ]);
      engine.revertVisualChanges();
      expect(document.getElementById(`box`).hasAttribute(`data-x`)).to.be.false;
    });

    it(`restores prior inline style`, function() {
      document.body.innerHTML = `<div id="box" style="color: blue"></div>`;
      engine.applyVisualChanges([
        { type: `setStyle`, selector: `#box`, property: `color`, value: `red` },
      ]);
      engine.revertVisualChanges();
      expect(document.getElementById(`box`).style.color).to.equal(`blue`);
    });

    it(`removes style property when none was set before`, function() {
      document.body.innerHTML = `<div id="box"></div>`;
      engine.applyVisualChanges([
        { type: `setStyle`, selector: `#box`, property: `color`, value: `red` },
      ]);
      engine.revertVisualChanges();
      expect(document.getElementById(`box`).style.color).to.equal(``);
    });

    it(`undoes class add/remove`, function() {
      document.body.innerHTML = `<div id="box" class="a"></div>`;
      engine.applyVisualChanges([
        { type: `setClasses`, selector: `#box`, add: [`b`], remove: [`a`] },
      ]);
      engine.revertVisualChanges();
      const cls = document.getElementById(`box`).classList;
      expect(cls.contains(`a`)).to.be.true;
      expect(cls.contains(`b`)).to.be.false;
    });

    it(`unhides an element`, function() {
      document.body.innerHTML = `<div id="box">x</div>`;
      engine.applyVisualChanges([{ type: `hide`, selector: `#box` }]);
      engine.revertVisualChanges();
      expect(document.getElementById(`box`).style.display).to.equal(``);
    });

    it(`apply-then-apply leaves the DOM matching the second set only`, function() {
      document.body.innerHTML = `<div id="box" class="old">x</div>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#box`, attribute: `data-a`, value: `1` },
        { type: `setClasses`, selector: `#box`, add: [`from-a`], remove: [`old`] },
      ]);
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#box`, attribute: `data-b`, value: `2` },
      ]);
      const el = document.getElementById(`box`);
      // First set fully reverted: data-a gone, original class restored.
      expect(el.hasAttribute(`data-a`)).to.be.false;
      expect(el.classList.contains(`old`)).to.be.true;
      expect(el.classList.contains(`from-a`)).to.be.false;
      // Second set applied.
      expect(el.getAttribute(`data-b`)).to.equal(`2`);
    });
  });

  describe(`MutationObserver re-application (dirty tracking)`, function() {
    [
      {
        name: `styles`,
        mutations: [
          { type: `setStyle`, selector: `#box`, property: `color`, value: `red` },
          { type: `setStyle`, selector: `#box`, property: `color`, value: `blue` },
        ],
        overwrite: el => { el.style.color = `green`; },
        read: el => el.style.color,
        expected: `blue`,
      },
      {
        name: `text`,
        mutations: [
          { type: `setText`, selector: `#box`, value: `First` },
          { type: `setText`, selector: `#box`, value: `Last` },
        ],
        overwrite: el => { el.textContent = `Page update`; },
        read: el => el.textContent,
        expected: `Last`,
      },
    ].forEach(({ name, mutations, overwrite, read, expected }) => {
      it(`settles competing ${name} changes while still observing later page updates`, async function() {
        const frames = [];
        global.window.requestAnimationFrame = callback => frames.push(callback);
        document.body.innerHTML = `<div id="box">Original</div>`;
        const box = document.getElementById(`box`);
        engine.applyVisualChanges(mutations);
        await Promise.resolve();
        expect(read(box)).to.equal(expected);
        expect(frames).to.have.length(0);

        // Each real page update needs one pass, with no self-scheduled follow-up.
        for (let i = 0; i < 2; i++) {
          overwrite(box);
          await Promise.resolve();
          expect(frames).to.have.length(1);
          frames.shift()();
          await Promise.resolve();
          expect(read(box)).to.equal(expected);
          expect(frames).to.have.length(0);
        }

        // Replacing the set also undoes and writes DOM while observation is paused.
        engine.applyVisualChanges(mutations);
        await Promise.resolve();
        expect(read(box)).to.equal(expected);
        expect(frames).to.have.length(0);
        engine.revertVisualChanges();
        await Promise.resolve();
        expect(box.textContent).to.equal(`Original`);
        expect(box.style.color).to.equal(``);
        expect(frames).to.have.length(0);
      });
    });

    it(`resumes observation if an apply pass throws`, async function() {
      const frames = [];
      global.window.requestAnimationFrame = callback => frames.push(callback);
      document.body.innerHTML = `<div id="box"></div>`;
      const applyOne = engine._applyOne;
      engine._applyOne = () => { throw new Error(`Unexpected apply error`); };
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#box`, attribute: `data-variant`, value: `B` },
      ]);
      engine._applyOne = applyOne;

      document.getElementById(`box`).textContent = `Page update`;
      await Promise.resolve();
      expect(frames).to.have.length(1);
      frames.shift()();
      await Promise.resolve();
      expect(document.getElementById(`box`).getAttribute(`data-variant`)).to.equal(`B`);
      expect(frames).to.have.length(0);
    });

    it(`re-applies mutations after the targeted element is replaced`, async function() {
      document.body.innerHTML = `<div id="box">v1</div>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#box`, attribute: `data-variant`, value: `B` },
      ]);
      expect(document.getElementById(`box`).getAttribute(`data-variant`)).to.equal(`B`);

      // Simulate a framework re-render that replaces the element.
      document.body.innerHTML = `<div id="box">v2</div>`;
      expect(document.getElementById(`box`).hasAttribute(`data-variant`)).to.be.false;

      await tick();

      expect(document.getElementById(`box`).getAttribute(`data-variant`)).to.equal(`B`);
    });

    it(`re-applies setText after the SAME node's text is overwritten in place`, async function() {
      document.body.innerHTML = `<button data-testid="cta">Buy</button>`;
      engine.applyVisualChanges([
        { type: `setText`, selector: `[data-testid="cta"]`, value: `Buy now` },
      ]);
      const btn = document.querySelector(`[data-testid="cta"]`);
      expect(btn.textContent).to.equal(`Buy now`);
      const undoLenAfterApply = engine._undoStack.length;

      // Same node re-rendered in place (identity preserved), clobbering our text.
      btn.textContent = `Buy`;
      expect(document.querySelector(`[data-testid="cta"]`)).to.equal(btn);

      await tick();

      expect(btn.textContent).to.equal(`Buy now`);
      // No duplicate undo entry: baseline is still the original.
      expect(engine._undoStack.length).to.equal(undoLenAfterApply);
      engine.revertVisualChanges();
      expect(btn.textContent).to.equal(`Buy`);
    });

    it(`re-applies setAttribute after the SAME node's attribute is overwritten in place`, async function() {
      document.body.innerHTML = `<a id="link" href="/orig">x</a>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#link`, attribute: `href`, value: `/variant` },
      ]);
      const a = document.getElementById(`link`);
      expect(a.getAttribute(`href`)).to.equal(`/variant`);

      a.setAttribute(`href`, `/orig`); // app overwrites, same node


      await tick();

      expect(document.getElementById(`link`)).to.equal(a);
      expect(a.getAttribute(`href`)).to.equal(`/variant`);
    });

    it(`applies to a newly added matching element without disturbing existing ones`, async function() {
      document.body.innerHTML = `<ul id="list"><li class="item">a</li></ul>`;
      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `.item`, attribute: `data-variant`, value: `B` },
      ]);
      expect(document.querySelectorAll(`.item`)[0].getAttribute(`data-variant`)).to.equal(`B`);

      // A new matching node is inserted after initial apply.
      const li = document.createElement(`li`);
      li.className = `item`;
      li.textContent = `b`;
      document.getElementById(`list`).appendChild(li);

      await tick();

      const items = document.querySelectorAll(`.item`);
      expect(items[0].getAttribute(`data-variant`)).to.equal(`B`);
      expect(items[1].getAttribute(`data-variant`)).to.equal(`B`);
    });
  });

  describe(`pre-body initialization`, function() {
    it(`applies to elements parsed after flags settle when body did not yet exist`, async function() {
      // Flags settle before <body> is parsed: document.body is null.
      document.documentElement.removeChild(document.body);
      expect(document.body).to.equal(null);

      engine.applyVisualChanges([
        { type: `setAttribute`, selector: `#late`, attribute: `data-variant`, value: `B` },
      ]);
      expect(engine._observer).to.equal(null);

      // Body parsed later, carrying a matching element.
      const newBody = document.createElement(`body`);
      newBody.innerHTML = `<div id="late">x</div>`;
      document.documentElement.appendChild(newBody);

      await tick();

      expect(engine._observer).to.not.equal(null);
      expect(document.getElementById(`late`).getAttribute(`data-variant`)).to.equal(`B`);
    });
  });

  describe(`per-instance state`, function() {
    it(`two engines maintain independent undo stacks`, function() {
      document.body.innerHTML = `<div id="a" href="/a"></div><div id="b"></div>`;
      const engineA = new VisualChangeEngine();
      const engineB = new VisualChangeEngine();

      engineA.applyVisualChanges([
        { type: `setAttribute`, selector: `#a`, attribute: `data-x`, value: `1` },
      ]);
      engineB.applyVisualChanges([
        { type: `setAttribute`, selector: `#b`, attribute: `data-y`, value: `2` },
      ]);

      // Reverting engineA leaves engineB's change intact.
      engineA.revertVisualChanges();
      expect(document.getElementById(`a`).hasAttribute(`data-x`)).to.be.false;
      expect(document.getElementById(`b`).getAttribute(`data-y`)).to.equal(`2`);

      engineB.revertVisualChanges();
    });
  });
});
